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
