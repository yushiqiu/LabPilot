"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const net = require("node:net");

async function freePort() {
  const socket = net.createServer();
  await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

test("cloud proxy mode keeps sessions secure and disables server file sources", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "labpilot-deploy-"));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ["server.js"], {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "0.0.0.0",
      LABPILOT_DB_PATH: path.join(directory, "test.sqlite"),
      LABPILOT_HTTPS_PROXY: "1",
      LABPILOT_DISABLE_SOURCES: "1",
    },
    stdio: "ignore",
  });
  try {
    let healthy = false;
    for (let attempt = 0; attempt < 50; attempt++) {
      try { healthy = (await fetch(`${base}/api/health`)).ok; if (healthy) break; }
      catch { await new Promise(resolve => setTimeout(resolve, 20)); }
    }
    assert.equal(healthy, true);
    const origin = `https://127.0.0.1:${port}`;
    const auth = await fetch(`${base}/api/auth/register`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ username: "cloud_demo", email: "cloud@example.com", password: "TestPass123!", org: "Lab" }),
    });
    assert.equal(auth.status, 200);
    assert.match(auth.headers.get("set-cookie"), /; Secure(?:;|$)/);
    const cookie = auth.headers.get("set-cookie").split(";")[0];
    const sources = await fetch(`${base}/api/sources`, { headers: { Cookie: cookie, "X-LabPilot-Client": "workspace" } });
    assert.equal(sources.status, 404);
    const logout = await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { Origin: origin, Cookie: cookie } });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie"), /; Secure(?:;|$)/);
  } finally {
    child.kill();
    if (child.exitCode === null) await new Promise(resolve => child.once("exit", resolve));
    rmSync(directory, { recursive: true, force: true });
  }
});
