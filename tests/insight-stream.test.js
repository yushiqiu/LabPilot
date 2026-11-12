const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn } = require("node:child_process");

async function freePort() {
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0,"127.0.0.1",resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

test("insight route forwards model chunks and completion timing", async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),"labpilot-insight-"));
  let requestBody;
  const model = http.createServer((req,res) => {
    let raw = "";
    req.on("data",chunk => raw += chunk);
    req.on("end",() => {
      requestBody = JSON.parse(raw);
      res.writeHead(200,{"Content-Type":"text/event-stream"});
      res.write('data: {"choices":[{"delta":{"content":"第一段"},"finish_reason":null}]}\n\n');
      setTimeout(() => { res.write('data: {"choices":[{"delta":{"content":"第二段"},"finish_reason":"stop"}]}\n\n'); res.end('data: [DONE]\n\n'); },15);
    });
  });
  await new Promise(resolve => model.listen(0,"127.0.0.1",resolve));
  const appPort = await freePort();
  const child = spawn(process.execPath,["server.js"],{cwd:path.resolve(__dirname,".."),env:{...process.env,PORT:String(appPort),LABPILOT_DB_PATH:path.join(temp,"test.sqlite"),DASHSCOPE_API_KEY:"test-key",DASHSCOPE_BASE_URL:`http://127.0.0.1:${model.address().port}`},stdio:["ignore","pipe","pipe"]});
  try {
    await new Promise((resolve,reject) => { child.stdout.once("data",resolve); child.once("error",reject); child.once("exit",code => reject(new Error(`Server exited ${code}`))); });
    const base = `http://127.0.0.1:${appPort}`;
    const auth = await fetch(`${base}/api/auth/register`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"insight_test",password:"password123",email:"insight@example.com",org:"Test"})});
    assert.equal(auth.status,200);
    const cookie = auth.headers.get("set-cookie").split(";")[0];
    const response = await fetch(`${base}/api/insight`,{method:"POST",headers:{Cookie:cookie,Accept:"text/event-stream","Content-Type":"application/json"},body:JSON.stringify({agentMode:"review",project:{experimentName:"Demo"},runs:[]})});
    assert.equal(response.status,200);
    const text = await response.text();
    assert.match(text,/event: progress/);
    assert.match(text,/event: delta/);
    assert.match(text,/第一段/);
    assert.match(text,/第二段/);
    assert.match(text,/event: done/);
    assert.match(text,/"firstTokenMs":\d+/);
    assert.equal(requestBody.stream,true);
    assert.equal(requestBody.max_tokens,1800);
  } finally {
    child.kill(); await new Promise(resolve => child.once("exit",resolve));
    await new Promise(resolve => model.close(resolve));
    await fs.rm(temp,{recursive:true,force:true});
  }
});

test("follow-up remembers prior answers only for the same account, experiment and records", async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(),"labpilot-memory-"));
  const prompts = [];
  const model = http.createServer((req,res) => {
    let raw = "";
    req.on("data",chunk => raw += chunk);
    req.on("end",() => {
      prompts.push(JSON.parse(raw).messages[1].content);
      res.writeHead(200,{"Content-Type":"text/event-stream"});
      res.end('data: {"choices":[{"delta":{"content":"回答"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
  });
  await new Promise(resolve => model.listen(0,"127.0.0.1",resolve));
  const appPort = await freePort();
  const child = spawn(process.execPath,["server.js"],{cwd:path.resolve(__dirname,".."),env:{...process.env,PORT:String(appPort),LABPILOT_DB_PATH:path.join(temp,"test.sqlite"),DASHSCOPE_API_KEY:"test-key",DASHSCOPE_BASE_URL:`http://127.0.0.1:${model.address().port}`},stdio:["ignore","pipe","pipe"]});
  try {
    await new Promise((resolve,reject) => { child.stdout.once("data",resolve); child.once("error",reject); child.once("exit",code => reject(new Error(`Server exited ${code}`))); });
    const base = `http://127.0.0.1:${appPort}`;
    const register = async username => {
      const response = await fetch(`${base}/api/auth/register`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password:"password123",email:`${username}@example.com`,org:"Test"})});
      assert.equal(response.status,200);
      return response.headers.get("set-cookie").split(";")[0];
    };
    const cookie = await register("memory_one");
    const request = (auth,body) => fetch(`${base}/api/insight`,{method:"POST",headers:{Cookie:auth,Accept:"text/event-stream","Content-Type":"application/json"},body:JSON.stringify({experimentId:"exp-1",agentMode:"review",project:{experimentName:"Demo"},runs:[{id:"r1",accuracy:90}],...body})});
    const first = await request(cookie,{question:"初始问题"});
    const firstText = await first.text();
    const done = firstText.split("\n").find(line => line.startsWith("data: ") && line.includes('"analysis"'));
    const firstId = JSON.parse(done.slice(6)).analysis.id;
    const second = await request(cookie,{question:"那下一步呢？",parentAnalysisId:firstId});
    assert.equal(second.status,200);
    await second.text();
    assert.match(prompts[1],/初始问题/);
    assert.match(prompts[1],/回答/);
    assert.match(prompts[1],/那下一步呢/);
    assert.match(prompts[1],/不要重复之前的四段复盘/);
    assert.doesNotMatch(prompts[1],/输出四段：1\. 结论摘要/);
    const stale = await request(cookie,{question:"沿用旧结论",parentAnalysisId:firstId,runs:[{id:"r1",accuracy:92}]});
    assert.equal(stale.status,409);
    assert.match((await stale.json()).error,/记录已变化/);
    const changedProject = await request(cookie,{question:"沿用旧设定",parentAnalysisId:firstId,project:{experimentName:"Changed"}});
    assert.equal(changedProject.status,409);
    assert.match((await changedProject.json()).error,/实验资料/);
    const otherExperiment = await request(cookie,{experimentId:"exp-2",question:"跨实验追问",parentAnalysisId:firstId});
    assert.equal(otherExperiment.status,400);
    const other = await register("memory_two");
    const forbidden = await request(other,{question:"窃取历史",parentAnalysisId:firstId});
    assert.equal(forbidden.status,400);
    assert.equal(prompts.length,2);
  } finally {
    child.kill(); await new Promise(resolve => child.once("exit",resolve));
    await new Promise(resolve => model.close(resolve));
    await fs.rm(temp,{recursive:true,force:true});
  }
});
