"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { promisify } = require("node:util");
const { DatabaseSync } = require("node:sqlite");

const scrypt = promisify(crypto.scrypt);
const SESSION_AGE = 7 * 24 * 60 * 60 * 1000;

function createStore(filename = path.join(__dirname, "data", "labpilot.sqlite")) {
  if (filename !== ":memory:") fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, email TEXT NOT NULL, org TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS workspaces (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, revision INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS analyses (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, experiment_id TEXT NOT NULL, created_at TEXT NOT NULL, source TEXT NOT NULL, mode TEXT NOT NULL, scope TEXT NOT NULL, question TEXT NOT NULL, model TEXT NOT NULL, record_refs TEXT NOT NULL, image_refs TEXT NOT NULL, record_digest TEXT NOT NULL, answer TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT '待核验');
    CREATE INDEX IF NOT EXISTS analyses_user_project ON analyses(user_id, experiment_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, experiment_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, kind TEXT NOT NULL, run_uid TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS media_user_project ON media(user_id, experiment_id, created_at DESC);
  `);
  if (!db.prepare("PRAGMA table_info(analyses)").all().some(column => column.name === "lineage_json")) db.exec("ALTER TABLE analyses ADD COLUMN lineage_json TEXT NOT NULL DEFAULT ''");
  if (!db.prepare("PRAGMA table_info(analyses)").all().some(column => column.name === "parent_id")) db.exec("ALTER TABLE analyses ADD COLUMN parent_id TEXT NOT NULL DEFAULT ''");
  if (!db.prepare("PRAGMA table_info(analyses)").all().some(column => column.name === "context_digest")) db.exec("ALTER TABLE analyses ADD COLUMN context_digest TEXT NOT NULL DEFAULT ''");
  const publicUser = user => user ? ({ id: user.id, username: user.username, email: user.email, org: user.org }) : null;
  async function hashPassword(password, salt) { return (await scrypt(password, salt, 64)).toString("hex"); }
  function tokenHash(token) { return crypto.createHash("sha256").update(token).digest("hex"); }
  function createSession(userId) {
    const token = crypto.randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").run(tokenHash(token), userId, Date.now() + SESSION_AGE);
    return token;
  }
  async function register({ username, password, email, org }) {
    username = String(username || "").trim(); email = String(email || "").trim(); org = String(org || "").trim();
    if (username.length < 3 || username.length > 40 || /[\x00-\x1f]/.test(username)) throw Object.assign(new Error("用户名需为 3–40 个字符。"), { status: 400 });
    if (typeof password !== "string" || password.length < 8 || password.length > 128) throw Object.assign(new Error("密码需为 8–128 个字符。"), { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw Object.assign(new Error("请填写有效邮箱。"), { status: 400 });
    if (!org || org.length > 80) throw Object.assign(new Error("请填写所属团队。"), { status: 400 });
    if (db.prepare("SELECT id FROM users WHERE username=?").get(username)) throw Object.assign(new Error("用户名已存在，请直接登录。"), { status: 409 });
    const id = crypto.randomUUID(), salt = crypto.randomBytes(16).toString("hex");
    const hash = await hashPassword(password, salt);
    try { db.prepare("INSERT INTO users(id,username,email,org,salt,password_hash,created_at) VALUES(?,?,?,?,?,?,?)").run(id, username, email, org, salt, hash, new Date().toISOString()); }
    catch (error) { if (error.code?.startsWith("ERR_SQLITE_CONSTRAINT")) throw Object.assign(new Error("用户名已存在，请直接登录。"), { status: 409 }); throw error; }
    return { user: publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(id)), token: createSession(id) };
  }
  async function login({ username, password }) {
    const user = db.prepare("SELECT * FROM users WHERE username=?").get(String(username || "").trim());
    const calculated = await hashPassword(String(password || ""), user?.salt || "00000000000000000000000000000000");
    const expected = Buffer.from(user?.password_hash || "0".repeat(128), "hex");
    if (!user || !crypto.timingSafeEqual(Buffer.from(calculated, "hex"), expected)) throw Object.assign(new Error("用户名或密码错误。"), { status: 401 });
    return { user: publicUser(user), token: createSession(user.id) };
  }
  function userForToken(token) {
    if (!token) return null;
    const row = db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").get(tokenHash(token), Date.now());
    return publicUser(row);
  }
  function logout(token) { if (token) db.prepare("DELETE FROM sessions WHERE token_hash=?").run(tokenHash(token)); }
  function getWorkspace(userId) {
    const row = db.prepare("SELECT revision,body,updated_at FROM workspaces WHERE user_id=?").get(userId);
    return row ? { revision: row.revision, workspace: JSON.parse(row.body), updatedAt: row.updated_at } : { revision: 0, workspace: null, updatedAt: null };
  }
  function saveWorkspace(userId, revision, workspace) {
    if (!workspace || !Array.isArray(workspace.experiments) || !workspace.experiments.every(item => typeof item.id === "string" && Array.isArray(item.runs))) throw Object.assign(new Error("实验数据格式无效。"), { status: 400 });
    const body = JSON.stringify(workspace);
    if (body.length > 8_000_000) throw Object.assign(new Error("实验空间已超过 8 MB，请减少图片或导出归档。"), { status: 413 });
    const current = getWorkspace(userId);
    if (Number(revision) !== current.revision) throw Object.assign(new Error("实验空间已在其他页面更新，请刷新后再编辑。"), { status: 409 });
    const next = current.revision + 1, now = new Date().toISOString();
    db.prepare("INSERT INTO workspaces(user_id,revision,body,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,body=excluded.body,updated_at=excluded.updated_at").run(userId, next, body, now);
    return { revision: next, updatedAt: now };
  }
  function updateProfile(userId, { username, email, org }) {
    const existing = db.prepare("SELECT * FROM users WHERE id=?").get(userId);
    if (!existing) throw Object.assign(new Error("账号不存在。"), { status: 404 });
    username = String(username || "").trim(); email = String(email || "").trim(); org = String(org || "").trim();
    if (username.length < 3 || username.length > 40 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !org || org.length > 80) throw Object.assign(new Error("请检查用户名、邮箱和团队信息。"), { status: 400 });
    try { db.prepare("UPDATE users SET username=?,email=?,org=? WHERE id=?").run(username,email,org,userId); }
    catch (error) { if (error.code?.startsWith("ERR_SQLITE_CONSTRAINT")) throw Object.assign(new Error("用户名已存在。"), { status: 409 }); throw error; }
    return publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(userId));
  }
  function addAnalysis(userId, item) {
    const id = crypto.randomUUID(), now = new Date().toISOString();
    const row = { id, experimentId: String(item.experimentId || ""), createdAt: now, source: String(item.source || "qwen"), mode: String(item.mode || "review"), scope: String(item.scope || "project"), question: String(item.question || ""), model: String(item.model || ""), recordRefs: item.recordRefs || [], imageRefs: item.imageRefs || [], recordDigest: String(item.recordDigest || ""), contextDigest:String(item.contextDigest || ""), answer: String(item.answer || ""), lineage: item.lineage || null, parentId: String(item.parentId || ""), note: "", status: "待核验" };
    if (!row.experimentId || !row.answer || row.answer.length > 200_000) throw Object.assign(new Error("分析结果无效。"), { status: 400 });
    db.prepare("INSERT INTO analyses(id,user_id,experiment_id,created_at,source,mode,scope,question,model,record_refs,image_refs,record_digest,answer,note,status,lineage_json,parent_id,context_digest) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,userId,row.experimentId,now,row.source,row.mode,row.scope,row.question,row.model,JSON.stringify(row.recordRefs),JSON.stringify(row.imageRefs),row.recordDigest,row.answer,row.note,row.status,JSON.stringify(row.lineage),row.parentId,row.contextDigest);
    return row;
  }
  function listAnalyses(userId, experimentId) {
    return db.prepare("SELECT * FROM analyses WHERE user_id=? AND experiment_id=? ORDER BY created_at DESC LIMIT 100").all(userId,experimentId).map(row => ({ id:row.id, experimentId:row.experiment_id, createdAt:row.created_at, source:row.source, mode:row.mode, scope:row.scope, question:row.question, model:row.model, recordRefs:JSON.parse(row.record_refs), imageRefs:JSON.parse(row.image_refs), recordDigest:row.record_digest, contextDigest:row.context_digest || "", answer:row.answer, lineage:row.lineage_json ? JSON.parse(row.lineage_json) : null, parentId:row.parent_id || "", note:row.note, status:row.status }));
  }
  function analysisMemory(userId, experimentId, parentId, mode, scope, recordDigest, contextDigest) {
    if (!parentId) return [];
    const rows = [], seen = new Set();
    let cursor = String(parentId);
    while (cursor && rows.length < 30 && !seen.has(cursor)) {
      seen.add(cursor);
      const row = db.prepare("SELECT id,experiment_id,mode,scope,record_digest,context_digest,question,answer,lineage_json,parent_id,source FROM analyses WHERE id=? AND user_id=?").get(cursor,userId);
      if (!row || row.experiment_id !== experimentId || row.mode !== mode || row.scope !== scope || row.source !== "qwen") throw Object.assign(new Error("这条分析不属于当前实验或研究视角，请开始新话题。"), {status:400});
      if (row.record_digest !== recordDigest) throw Object.assign(new Error("实验记录已变化，请开始新话题并重新核验结论。"), {status:409});
      if (row.context_digest && row.context_digest !== contextDigest) throw Object.assign(new Error("实验资料或线索范围已变化，请开始新话题并重新分析。"), {status:409});
      rows.push({id:row.id,question:row.question.slice(0,600),answer:row.answer.slice(0,2600),lineage:row.lineage_json ? JSON.parse(row.lineage_json) : null});
      cursor = row.parent_id;
    }
    const selected = rows.length > 4 ? [...rows.slice(0,3),rows.at(-1)] : rows;
    return selected.reverse();
  }
  function updateAnalysis(userId,id,{ note,status }) {
    const existing = db.prepare("SELECT id FROM analyses WHERE user_id=? AND id=?").get(userId,id);
    if (!existing) throw Object.assign(new Error("分析记录不存在。"), { status: 404 });
    status = ["待核验","采纳","搁置"].includes(status) ? status : "待核验";
    db.prepare("UPDATE analyses SET note=?,status=? WHERE user_id=? AND id=?").run(String(note || "").slice(0,2000),status,userId,id);
    return { id, note:String(note || "").slice(0,2000), status };
  }
  function listMedia(userId, experimentId) {
    return db.prepare("SELECT id,experiment_id AS experimentId,name,mime,size,kind,run_uid AS runUid,note,created_at AS createdAt FROM media WHERE user_id=? AND experiment_id=? ORDER BY created_at DESC").all(userId, experimentId);
  }
  function getMedia(userId, id) {
    return db.prepare("SELECT id,experiment_id AS experimentId,name,mime,size,kind,run_uid AS runUid,note,created_at AS createdAt FROM media WHERE user_id=? AND id=?").get(userId, id);
  }
  function addMedia(userId, item) {
    if (listMedia(userId, item.experimentId).length >= 30) throw Object.assign(new Error("每个实验最多保存 30 个音视频材料。"), { status: 400 });
    const row = { id: crypto.randomUUID(), experimentId: item.experimentId, name: item.name.slice(0, 160), mime: item.mime, size: item.size, kind: item.kind || "其他材料", runUid: "", note: "", createdAt: new Date().toISOString() };
    db.prepare("INSERT INTO media(id,user_id,experiment_id,name,mime,size,kind,run_uid,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)").run(row.id,userId,row.experimentId,row.name,row.mime,row.size,row.kind,row.runUid,row.note,row.createdAt);
    return row;
  }
  function updateMedia(userId, id, item) {
    if (!getMedia(userId, id)) throw Object.assign(new Error("材料不存在。"), { status: 404 });
    const kind = String(item.kind || "其他材料").trim().slice(0, 40);
    const runUid = String(item.runUid || "").slice(0, 100);
    const note = String(item.note || "").slice(0, 200);
    db.prepare("UPDATE media SET kind=?,run_uid=?,note=? WHERE user_id=? AND id=?").run(kind,runUid,note,userId,id);
    return getMedia(userId,id);
  }
  function deleteMedia(userId, id) {
    const row = getMedia(userId,id);
    if (row) db.prepare("DELETE FROM media WHERE user_id=? AND id=?").run(userId,id);
    return row;
  }
  function deleteExperimentMedia(userId, experimentId) {
    const rows = listMedia(userId,experimentId);
    db.prepare("DELETE FROM media WHERE user_id=? AND experiment_id=?").run(userId,experimentId);
    return rows;
  }
  return { db, register, login, userForToken, logout, getWorkspace, saveWorkspace, updateProfile, addAnalysis, listAnalyses, analysisMemory, updateAnalysis, listMedia, getMedia, addMedia, updateMedia, deleteMedia, deleteExperimentMedia };
}
module.exports = { createStore };
