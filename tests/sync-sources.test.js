const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { readSource } = require("../sync-sources");

test("configured source API reads UTF-8 files and rejects unconfigured / cross-origin access", async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "labpilot-sync-"));
  const config = path.join(directory, "sources.json");
  const file = path.join(directory, "results.csv");
  const excelFile = path.join(directory, "results.xlsx");
  const excelBytes = Buffer.from([0x50, 0x4b, 0, 255, 128, 1]);
  await fs.writeFile(file, "model,accuracy\n测试,91\n");
  await fs.writeFile(excelFile, excelBytes);
  await fs.writeFile(config, JSON.stringify([
    { id: "test", name: "本机文件", type: "local", path: file },
    { id: "excel", name: "Excel 文件", type: "local", path: excelFile },
    { id: "bad-host", type: "ssh", host: "-oProxyCommand=bad", path: "/tmp/result.csv" },
    { id: "bad-path", type: "ssh", host: "lab", path: "relative.csv" },
  ]));
  const previousConfig = process.env.LABPILOT_SOURCES_FILE;
  process.env.LABPILOT_SOURCES_FILE = config;
  const child = spawn(process.execPath, ["server.js"], { cwd: path.resolve(__dirname, ".."), env: { ...process.env, PORT: "4183" }, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve); child.once("error", reject);
      child.once("exit", code => reject(new Error(`Server exited ${code}`)));
    });
    const url = "http://127.0.0.1:4183/api/sources";
    assert.equal((await fetch(url)).status, 401);
    const registered = await fetch("http://127.0.0.1:4183/api/auth/register", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:`sync_test_${Date.now()}`,password:"password123",email:"sync@example.com",org:"Test"})});
    assert.equal(registered.status, 200);
    const headers = { "X-LabPilot-Client": "workspace", Cookie:registered.headers.get("set-cookie").split(";")[0] };
    assert.equal((await fetch(url, { headers: { ...headers, Origin: "https://example.org" } })).status, 403);
    const listed = await (await fetch(url, { headers })).json();
    assert.equal(listed.sources[0].path, undefined);
    const result = await (await fetch(`${url}/read?id=test`, { headers })).json();
    assert.match(result.content, /测试/); assert.equal(result.digest.length, 64);
    const binary = await (await fetch(`${url}/read?id=excel`, { headers })).json();
    assert.equal(binary.encoding, "base64");
    assert.deepEqual(Buffer.from(binary.content, "base64"), excelBytes);
    assert.equal((await fetch(`${url}/read?id=unknown`, { headers })).status, 400);
    assert.equal((await fetch(url, { method: "POST", headers })).status, 405);
    await assert.rejects(readSource(process.cwd(), "bad-host"), /SSH host/);
    await assert.rejects(readSource(process.cwd(), "bad-path"), /绝对路径/);
  } finally {
    child.kill(); await new Promise(resolve => child.once("close", resolve));
    if (previousConfig === undefined) delete process.env.LABPILOT_SOURCES_FILE;
    else process.env.LABPILOT_SOURCES_FILE = previousConfig;
    // Remove only the fixture files created by this test.
    await fs.unlink(file); await fs.unlink(excelFile); await fs.unlink(config); await fs.rmdir(directory);
  }
});
