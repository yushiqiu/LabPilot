const { test } = require("node:test");
const assert = require("node:assert/strict");
const data = require("../dist/experiment-data");

test("CSV handles BOM, quoted commas, escaped quotes and embedded newlines", () => {
  const table = data.parse('\uFEFF实验名称,模型,准确率,备注\r\n消融,ResNet,93.5%,"包含,逗号和""引号""\n第二行"\r\n');
  const runs = data.normalize(table, data.autoMap(table.headers));
  assert.equal(runs[0].accuracy, 93.5);
  assert.equal(runs[0].note, '包含,逗号和"引号"\n第二行');
  assert.equal(runs[0].loss, null);
});
test("TSV and JSON normalize numbers without inventing missing metrics", () => {
  const table = data.parse("model\tacc\tf1\tloss\nA\t0.91\t0\t0", "results.tsv");
  const [run] = data.normalize(table, data.autoMap(table.headers), { fraction: true });
  assert.equal(run.accuracy, 91); assert.equal(run.f1, 0); assert.equal(run.loss, 0);
  const json = data.parse('{"runs":[{"name":"A","accuracy":92}]}', "results.json");
  assert.equal(data.normalize(json, data.autoMap(json.headers))[0].f1, null);
});
test("invalid, partial or ambiguous tables fail before any write", () => {
  for (const text of ['model,acc\nA,"93', 'model,model\nA,B', 'model,acc\nA,92,extra']) assert.throws(() => data.parse(text));
  const table = data.parse('model,acc\nA,not-a-number');
  assert.throws(() => data.normalize(table, data.autoMap(table.headers)), /有效数字/);
  assert.throws(() => data.normalize(data.parse('unrelated\nx'), {}), /映射/);
});
test("repeated synchronization updates IDs and does not duplicate composite keys", () => {
  const a = { id: "run-1", experiment: "A", accuracy: 90 };
  const result = data.merge([a], [{ ...a, accuracy: 95 }]);
  assert.equal(result.runs.length, 1); assert.equal(result.runs[0].accuracy, 95);
  const b = { experiment: "B", model: "Net", group: "main", lr: "0.1", batch: "32", seed: "42" };
  assert.equal(data.merge([b], [b, b]).runs.length, 1);
  assert.equal(data.merge([a], [b], true).runs.length, 1);
  assert.equal(data.merge([b], [{ ...b, seed: "43" }]).runs.length, 2);
});
