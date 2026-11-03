const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compare, review } = require("../dist/research-review");

const baseline = { uid: "base", group: "main", model: "Base", dataset: "AID", split: "v1", seed: 42, accuracy: 90.6 };
const candidate = { uid: "new", group: "main", model: "Fusion", dataset: "AID", split: "v1", seed: 42, accuracy: 93.8 };

test("comparison exposes a numeric difference only as confirmed comparison when conditions are recorded", () => {
  const valid = compare(candidate, baseline, { dataset: "AID" });
  assert.equal(valid.comparable, true);
  assert.ok(Math.abs(valid.delta - 3.2) < 1e-9);
  for (const [change, reason] of [
    [{ split: "v2" }, "数据划分不同"],
    [{ seed: 43 }, "随机种子不同"],
    [{ seed: "" }, "缺少随机种子信息"],
    [{ split: "" }, "缺少数据划分信息"],
  ]) {
    const result = compare({ ...candidate, ...change }, baseline, { dataset: "AID" });
    assert.equal(result.comparable, false);
    assert.ok(result.issues.includes(reason));
  }
});

test("review derives tasks from records and linked artifacts", () => {
  const project = { dataset: "AID", baselineUid: "base" };
  const runs = [baseline, candidate];
  const first = review(project, runs);
  assert.equal(first.best.uid, "new");
  assert.equal(first.comparison.comparable, true);
  assert.deepEqual(first.tasks.map(task => task.id), ["seeds", "cost", "provenance", "artifact"]);
  const linked = review(project, runs, [{ runUid: "new", kind: "训练曲线" }]);
  assert.equal(linked.tasks.some(task => task.id === "artifact"), false);
  const noBaseline = review({ dataset: "AID" }, runs);
  assert.equal(noBaseline.tasks.some(task => task.id === "baseline"), true);
  assert.equal(review({}, []).tasks[0].id, "records");
});

test("review includes replicated results and excludes ablations as best candidates", () => {
  const result = review({ baselineUid: "base", dataset: "AID" }, [baseline, candidate, { ...candidate, uid: "robust", group: "robustness", accuracy: 99 }]);
  assert.equal(result.best.uid, "robust");
  assert.equal(review({ baselineUid: "base" }, [baseline, candidate, { ...candidate, uid: "abl", group: "ablation", accuracy: 100 }]).best.uid, "new");
});
