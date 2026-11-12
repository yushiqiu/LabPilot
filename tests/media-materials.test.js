const { test } = require("node:test");
const assert = require("node:assert/strict");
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

test("experiment media upload, playback, metadata, deletion and account isolation", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),"labpilot-media-"));
  const port = await freePort();
  const child = spawn(process.execPath,["server.js"],{cwd:path.resolve(__dirname,".."),env:{...process.env,PORT:String(port),LABPILOT_DB_PATH:path.join(directory,"test.sqlite"),LABPILOT_MEDIA_DIR:path.join(directory,"media")},stdio:["ignore","pipe","pipe"]});
  const base = `http://127.0.0.1:${port}`;
  async function register(username) {
    const response = await fetch(`${base}/api/auth/register`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password:"password123",email:`${username}@example.com`,org:"Test"})});
    assert.equal(response.status,200);
    return response.headers.get("set-cookie").split(";")[0];
  }
  try {
    await new Promise((resolve,reject) => { child.stdout.once("data",resolve); child.once("error",reject); child.once("exit",code => reject(new Error(`Server exited ${code}`))); });
    const cookieA = await register("media_a"), cookieB = await register("media_b");
    const workspace = {experiments:[{id:"audio-exp",runs:[]},{id:"video-exp",runs:[]}],activeExperimentId:"audio-exp"};
    assert.equal((await fetch(`${base}/api/workspace`,{method:"PUT",headers:{Cookie:cookieA,"Content-Type":"application/json"},body:JSON.stringify({revision:0,workspace})})).status,200);
    const file = Buffer.from("RIFF0000WAVEfmt ");
    const upload = await fetch(`${base}/api/media?experimentId=audio-exp&name=sample.wav`,{method:"POST",headers:{Cookie:cookieA,"Content-Type":"audio/wav"},body:file});
    assert.equal(upload.status,201);
    const item = (await upload.json()).media;
    assert.equal(item.kind,"音频结果");
    const list = await (await fetch(`${base}/api/media?experimentId=audio-exp`,{headers:{Cookie:cookieA}})).json();
    assert.equal(list.media.length,1);
    assert.equal((await fetch(`${base}/api/media?experimentId=video-exp`,{headers:{Cookie:cookieA}})).status,200);
    const videoUpload = await fetch(`${base}/api/media?experimentId=video-exp&name=demo.mp4`,{method:"POST",headers:{Cookie:cookieA,"Content-Type":"video/mp4"},body:Buffer.from("video-sample")});
    assert.equal(videoUpload.status,201);
    const video = (await videoUpload.json()).media;
    assert.equal(video.kind,"视频结果");
    assert.equal((await (await fetch(`${base}/api/media?experimentId=audio-exp`,{headers:{Cookie:cookieA}})).json()).media.length,1);
    assert.equal((await fetch(`${base}/api/media/${item.id}`,{headers:{Cookie:cookieB}})).status,404);
    const playback = await fetch(`${base}/api/media/${item.id}`,{headers:{Cookie:cookieA,Range:"bytes=0-3"}});
    assert.equal(playback.status,206);
    assert.equal(await playback.text(),"RIFF");
    const downloaded = await fetch(`${base}/api/media/${item.id}?download=1`,{headers:{Cookie:cookieA}});
    assert.equal(downloaded.status,200);
    assert.match(downloaded.headers.get("content-disposition"),/attachment; filename\*=UTF-8''sample\.wav/);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),file);
    assert.equal((await fetch(`${base}/api/media/${item.id}?download=1`,{headers:{Cookie:cookieB}})).status,404);
    const updated = await fetch(`${base}/api/media/${item.id}`,{method:"PUT",headers:{Cookie:cookieA,"Content-Type":"application/json"},body:JSON.stringify({kind:"语音识别样例",runUid:"run-1",note:"测试片段"})});
    assert.equal((await updated.json()).media.kind,"语音识别样例");
    assert.equal((await fetch(`${base}/api/media/${item.id}`,{method:"DELETE",headers:{Cookie:cookieB}})).status,404);
    assert.equal((await fetch(`${base}/api/media/${item.id}`,{method:"DELETE",headers:{Cookie:cookieA}})).status,200);
    assert.equal((await fetch(`${base}/api/media/${item.id}`,{headers:{Cookie:cookieA}})).status,404);
    assert.equal((await fetch(`${base}/api/media?experimentId=video-exp`,{method:"DELETE",headers:{Cookie:cookieA}})).status,200);
    assert.equal((await fetch(`${base}/api/media/${video.id}`,{headers:{Cookie:cookieA}})).status,404);
  } finally {
    child.kill();
    await new Promise(resolve => child.once("exit",resolve));
    await fs.rm(directory,{recursive:true,force:true});
  }
});
