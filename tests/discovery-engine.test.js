const { test } = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../dist/discovery-engine");
const { buildPrompt } = require("../server");
const base = { id: "base", experiment: "完整模型", model: "Full", dataset: "D", split: "v1", config_id: "train-v1", lr: "0.001", batch: "32", seed: "42", hardware: "NPU", accuracy: 90, loss: .4, params: 20 };
const ablation = { ...base, id: "abl", experiment: "去除模块", model: "NoGate", baseline_id: "base", variant: "去除门控", accuracy: 92, loss: .2, params: 15 };

test("ablation is tied to an explicit baseline and excludes known confounders", () => {
  const found = engine.analyze([base, ablation]).findings.find(f => f.kind === "ablation");
  assert.equal(found.values.gain, 2); assert.deepEqual(found.refs, ["id:base", "id:abl"]);
  assert.match(found.title, /移除/); assert.ok(found.limits.length);
  assert.equal(engine.analyze([base, { ...ablation, baseline_id: "" }]).counts.ablation, 0);
  assert.equal(engine.analyze([base, { ...ablation, split: "v2" }]).counts.ablation, 0);
  assert.equal(engine.analyze([base, { ...ablation, seed: "43" }]).counts.ablation, 0);
  assert.match(engine.analyze([base, { ...ablation, baseline_id: "missing" }]).warnings.join(), /有效基线/);
});
test("missing metadata is exposed rather than asserted as controlled evidence", () => {
  const run = { ...ablation }; delete run.config_id;
  const finding = engine.analyze([base, run]).findings.find(f => f.kind === "ablation");
  assert.match(finding.limits.join(), /config_id/);
  assert.equal(finding.status, "待核验");
});
test("efficiency tolerance respects lower-is-better loss and excludes zero or missing costs", () => {
  const lite = { ...base, id: "lite", model: "Lite", params: 8, accuracy: 89.8, loss: .405 };
  assert.equal(engine.analyze([base, lite]).findings.filter(f => f.kind === "efficiency").length, 1);
  assert.equal(engine.analyze([base, { ...lite, accuracy: 88 }]).findings.filter(f => f.kind === "efficiency").length, 0);
  assert.equal(engine.analyze([base, { ...lite, params: 0 }]).findings.filter(f => f.kind === "efficiency").length, 0);
  assert.equal(engine.analyze([base, lite], {}, { metric: "loss" }).findings.filter(f => f.kind === "efficiency").length, 1);
  const lossAbl = engine.analyze([base, ablation], {}, { metric: "loss" }).findings.find(f => f.kind === "ablation");
  assert.ok(Math.abs(lossAbl.values.gain - .2) < 1e-8);
});
test("stability uses sample SD, distinct seeds and exact configurations", () => {
  const records = [88, 90, 92].map((accuracy, i) => ({ ...base, id: String(i), seed: String(i), accuracy }));
  const f = engine.analyze(records).findings.find(f => f.kind === "stability");
  assert.equal(f.values.mean, 90); assert.equal(f.values.sd, 2); assert.equal(f.values.n, 3);
  assert.equal(engine.analyze(records.slice(0, 2)).counts.stability, 0);
  assert.equal(engine.analyze(records.map(r => ({ ...r, seed: "42" }))).counts.stability, 0);
  assert.equal(engine.analyze(records.map((r, i) => ({ ...r, config_id: String(i) }))).counts.stability, 0);
  assert.equal(engine.analyze(records.map(r => ({ ...r, accuracy: 0 }))).findings.length, 0);
});
test("duplicate IDs and null metrics cannot silently enter a calculation", () => {
  assert.equal(engine.analyze([base, { ...ablation, id: "base" }]).findings.length, 0);
  assert.equal(engine.analyze([{ ...base, accuracy: null }, ablation]).counts.ablation, 0);
  assert.match(engine.analyze(Array(2001).fill(base)).warnings[0], /2,000/);
});
test("Agent context is recomputed from original records and rejects invented findings", () => {
  const finding = engine.analyze([base, ablation]).findings.find(f => f.kind === "ablation");
  const payload = { agentMode: "discovery", runs: [base, ablation], discoveryId: finding.id };
  const prompt = buildPrompt(payload);
  assert.match(prompt, /改善 2/); assert.match(prompt, /竞争解释/); assert.match(prompt, /不是统计检验/);
  assert.throws(() => buildPrompt({ ...payload, discoveryId: "invented" }), /无法.*重算/);
});
