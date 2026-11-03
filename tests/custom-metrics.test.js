const { test } = require("node:test");
const assert = require("node:assert/strict");
const schema = require("../dist/metric-schema");
const data = require("../dist/experiment-data");
const engine = require("../dist/discovery-engine");
const { buildPrompt } = require("../server");
const iou = { id: "m_iou", name: "mIoU", unit: "%", direction: 1, role: "performance", column: "交并比" };
const rmse = { id: "m_rmse", name: "RMSE", unit: "", direction: -1, role: "performance", column: "误差" };
const memory = { id: "m_memory", name: "显存占用", unit: "MB", direction: -1, role: "cost", column: "显存" };
test("custom columns normalize without losing unknown text, zeros or precision", () => {
  const table = data.parse('id,model,交并比,误差,显存,checkpoint,epoch\na,M,0.812345,0,1024,/tmp/a.pt,20');
  const [run] = data.normalize(table, data.autoMap(table.headers), { customMetrics: [{ ...iou, fraction: true }, rmse, memory] });
  assert.ok(Math.abs(run.metrics.m_iou - 81.2345) < 1e-8); assert.equal(run.metrics.m_rmse, 0);
  assert.equal(run.extraFields.checkpoint, "/tmp/a.pt"); assert.equal(run.extraFields.epoch, "20");
  assert.equal(run.accuracy, null);
});
test("percent formatting and duplicate/unsafe mappings are validated", () => {
  const table = data.parse('model,交并比\nM,81.2345%');
  assert.equal(data.normalize(table, data.autoMap(table.headers), { customMetrics: [iou] })[0].metrics.m_iou, 81.2345);
  assert.throws(() => data.normalize(table, data.autoMap(table.headers), { customMetrics: [{ ...iou, unit: "" }] }), /百分号/);
  assert.throws(() => schema.validate([{ ...iou, name: "Accuracy" }]), /重复/);
  assert.throws(() => schema.validate([{ ...iou, id: "__proto__" }]), /标识/);
  assert.throws(() => schema.validate([{ ...memory, direction: 1 }]), /成本/);
  assert.throws(() => data.normalize(table, { model: "model", accuracy: "交并比" }, { customMetrics: [iou] }), /同时映射/);
});
test("partial imports preserve old custom measurements, selected empty cells clear deliberately", () => {
  const a = { id: "r", metrics: { m_iou: 81, m_rmse: .2 }, extraFields: { checkpoint: "a.pt" } };
  const b = { id: "r", metrics: { m_iou: null }, extraFields: { note2: "new" } };
  const result = data.merge([a], [b]).runs[0];
  assert.equal(result.metrics.m_iou, null); assert.equal(result.metrics.m_rmse, .2); assert.equal(result.extraFields.checkpoint, "a.pt");
  const promoted = data.merge([{ id: "r", extraFields: { AUC: ".9", checkpoint: "a.pt" } }], [{ id: "r", metrics: { m_auc: .95 }, extraFields: {} }], false, ["AUC"]).runs[0];
  assert.equal(promoted.extraFields.AUC, undefined); assert.equal(promoted.extraFields.checkpoint, "a.pt");
});
const project = { metricDefinitions: [iou, rmse, memory] };
const base = { id: "base", model: "M", experiment: "Base", seed: "42", dataset: "D", split: "s1", config_id: "cfg", lr: "0.1", batch: "32", hardware: "NPU", metrics: { m_iou: 80, m_rmse: .4, m_memory: 1000 } };
const ablation = { ...base, id: "abl", model: "Lite", baseline_id: "base", metrics: { m_iou: 82, m_rmse: .2, m_memory: 600 } };
test("all discovery rules use custom values, units and lower-is-better direction", () => {
  const result = engine.analyze([base, ablation], project, { metric: "m_rmse", cost: "m_memory" });
  assert.ok(Math.abs(result.findings.find(f => f.kind === "ablation").values.gain - .2) < 1e-9);
  assert.equal(result.findings.find(f => f.kind === "efficiency").values.saving, 40);
  const rows = [.1, .2, .3].map((value, i) => ({ ...base, id: String(i), seed: String(i), metrics: { m_rmse: value } }));
  const finding = engine.analyze(rows, project, { metric: "m_rmse" }).findings.find(f => f.kind === "stability");
  assert.ok(Math.abs(finding.values.sd - .1) < 1e-9);
  assert.equal(finding.metricDefinition.direction, -1);
});
test("findings for different metrics stay distinct and Agent rechecks their schemas", () => {
  const settings = { metric: "m_iou", cost: "m_memory" };
  const finding = engine.analyze([base, ablation], project, settings).findings.find(f => f.kind === "ablation");
  const other = engine.analyze([base, ablation], project, { ...settings, metric: "m_rmse" }).findings.find(f => f.kind === "ablation");
  assert.notEqual(finding.id, other.id);
  const prompt = buildPrompt({ project, runs: [base, ablation], agentMode: "discovery", discoverySettings: settings, discoveryId: finding.id });
  assert.match(prompt, /mIoU/); assert.match(prompt, /MB/); assert.match(prompt, /改善 2/);
});
