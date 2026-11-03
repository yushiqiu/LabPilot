const { test } = require("node:test");
const assert = require("node:assert/strict");
const versions = require("../dist/experiment-versions");
const data = require("../dist/experiment-data");
const engine = require("../dist/discovery-engine");

test("migration adds an initial version without changing results or experiment types", () => {
  const project = { idea: "测试假设", runs: [{ id: "r1", group: "ablation", accuracy: 91 }], categories: [{ id: "ablation", name: "消融" }] };
  const list = versions.migrate(project);
  assert.equal(project.runs[0].version_id, list[0].id);
  assert.equal(project.runs[0].accuracy, 91); assert.equal(project.runs[0].group, "ablation");
  assert.equal(list[0].goal, "测试假设");
  versions.migrate(project); assert.equal(project.versions.length, 1);
});
test("version paths preserve branches and resolve repeated imports to the same version", () => {
  const list = [{ id: "v1", name: "V1", parent: "" }];
  const v2 = versions.resolve("V1/V2-A", list);
  const v3 = versions.resolve("V1/V2-A/V3", list);
  versions.resolve("V1/V2-B", list);
  assert.equal(versions.resolve("V1/V2-A", list), v2);
  assert.equal(list.length, 4); assert.equal(versions.path(v3, list), "V1 / V2-A / V3");
  assert.equal(versions.contains(v2, v3, list), true);
  assert.equal(versions.ordered(list).find(v => v.id === v3).depth, 2);
});
test("merging re-used run IDs preserves previous version results", () => {
  const first = { id: "r1", version_id: "v1", accuracy: 90 };
  const second = { id: "r1", version_id: "v2", accuracy: 92 };
  const result = data.merge([first], [second]);
  assert.equal(result.runs.length, 2);
  const updated = data.merge(result.runs, [{ ...second, accuracy: 94 }]);
  assert.equal(updated.runs.length, 2); assert.equal(updated.runs[0].accuracy, 90); assert.equal(updated.runs[1].accuracy, 94);
  const a = { model: "M", experiment: "E", group: "main", lr: "0.1", batch: "32", seed: "42" };
  assert.equal(data.merge([{ ...a, version_id: "v1" }], [{ ...a, version_id: "v2" }]).runs.length, 2);
});
test("discovery matches the baseline in the correct version and labels cross-version evidence", () => {
  const common = { model: "M", experiment: "E", seed: "42", lr: "0.1", batch: "32", config_id: "cfg", split: "s1", hardware: "NPU", dataset: "D" };
  const a = { ...common, id: "base", version_id: "v1", accuracy: 90 };
  const b = { ...common, id: "base", version_id: "v2", accuracy: 95 };
  const c = { ...common, id: "abl", version_id: "v2", baseline_id: "base", accuracy: 93 };
  assert.equal(engine.analyze([a, b, c]).findings.length, 0);
  const cross = engine.analyze([a, b, { ...c, baseline_version_id: "v1" }]).findings.find(f => f.kind === "ablation");
  assert.equal(cross.values.gain, 3); assert.match(cross.limits.join(), /不同验证版本/);
  assert.notEqual(engine.ref(a), engine.ref(b));
});
test("stability never aggregates seeds from different idea versions", () => {
  const records = [88, 90, 94].map((accuracy, i) => ({ id: "same", model: "M", version_id: `v${i}`, seed: String(i), accuracy }));
  assert.equal(engine.analyze(records).counts.stability, 0);
});
test("same model name may reveal efficiency improvements across versions", () => {
  const a = { id: "same", model: "M", experiment: "E", version_id: "v1", accuracy: 90, params: 20 };
  const b = { ...a, version_id: "v2", accuracy: 90, params: 10 };
  const finding = engine.analyze([a, b]).findings.find(f => f.kind === "efficiency");
  assert.equal(finding.values.saving, 50); assert.match(finding.limits.join(), /不同验证版本/);
});
