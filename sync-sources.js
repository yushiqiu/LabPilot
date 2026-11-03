const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execute = promisify(execFile);
const LIMIT = 5 * 1024 * 1024;

async function loadSources(root) {
  const config = path.resolve(root, process.env.LABPILOT_SOURCES_FILE || "sync-sources.json");
  let sources;
  try { sources = JSON.parse(await fs.readFile(config, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return []; throw new Error("同步源配置无法读取，请检查 JSON 格式。"); }
  if (!Array.isArray(sources) || sources.some(s => !s || !/^[\w-]+$/.test(s.id) || !["local", "ssh"].includes(s.type) || typeof s.path !== "string") || new Set(sources.map(s => s.id)).size !== sources.length) {
    throw new Error("同步源配置需要唯一 id、type（local/ssh）和文件 path。");
  }
  return sources;
}
async function readSource(root, id) {
  const source = (await loadSources(root)).find(s => s.id === id);
  if (!source) throw new Error("未找到已配置的同步源。");
  if (!/\.(xlsx|xls|csv|tsv|json)$/i.test(source.path)) throw new Error("同步文件仅支持 Excel、CSV、TSV、JSON。");
  let content;
  if (source.type === "local") {
    const file = path.resolve(root, source.path);
    const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size > LIMIT) throw new Error("同步文件需为普通文件，且不超过 5 MB。");
    content = await fs.readFile(file);
  } else {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._@-]*$/.test(source.host || "")) throw new Error("SSH host 请填写 ~/.ssh/config 中的别名或 user@hostname。");
    if (!source.path.startsWith("/") || /[\r\n\0]/.test(source.path)) throw new Error("SSH 文件需使用远端绝对路径。");
    const quotedPath = "'" + source.path.replace(/'/g, "'\\''") + "'";
    try {
      const result = await execute("ssh", ["-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10", "-T", "--", source.host, `head -c ${LIMIT + 1} -- ${quotedPath}`], {
        timeout: 20000, maxBuffer: LIMIT + 1024, encoding: "buffer", windowsHide: true,
      });
      content = result.stdout;
    } catch (error) {
      const detail = String(error.stderr || error.message).trim().slice(0, 400);
      throw new Error(`SSH 读取失败：${detail}。请先在运行 Node 的电脑上确认密钥登录和主机指纹。`);
    }
  }
  if (content.length > LIMIT) throw new Error("同步文件超过 5 MB。");
  const excel = /\.(xlsx|xls)$/i.test(source.path);
  return { content: content.toString(excel ? "base64" : "utf8"), encoding: excel ? "base64" : "utf8", filename: source.path.split(/[\\/]/).pop(), digest: crypto.createHash("sha256").update(content).digest("hex") };
}
module.exports = { loadSources, readSource };
