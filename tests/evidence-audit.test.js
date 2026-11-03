const { test } = require("node:test");
const assert = require("node:assert/strict");
const { audit } = require("../dist/evidence-audit");

const baseline = { uid: "b", id: "base", version_id: "v1", experiment: "基线", model: "Base", group: "main", dataset: "AID", split: "v1", seed: "42", batch: "1", hardware: "T4", accuracy: 90, params: 20, flops: 8, latency: 12 };
const proposed = { ...baseline, uid: "p", id: "proposed", experiment: "方案", model: "Fusion", accuracy: 93, params: 12, flops: 5, latency: 8 };
const ablation = { ...proposed, uid: "a", id: "abl", experiment: "去除文本", group: "ablation", variant: "去除文本先验", baseline_id: "proposed", accuracy: 91 };

test("audit only supports a claim when its explicit comparison is controlled", () => {
  const result = audit({ dataset: "AID", baselineUid: "b" }, [baseline, proposed, ablation]);
  assert.equal(result.claims[0].strength, "中");
  assert.equal(result.claims[1].strength, "中");
  assert.deepEqual(result.claims[1].refs, ["abl", "proposed"]);
  assert.equal(result.claims[3].strength, "中");
  assert.equal(result.claims[4].strength, "弱");
  const uncontrolled = audit({ dataset: "AID", baselineUid: "b" }, [baseline, { ...proposed, split: "v2", hardware: "A100" }, { ...ablation, baseline_id: "", split: "v2" }]);
  assert.equal(uncontrolled.claims[0].strength, "弱");
  assert.equal(uncontrolled.claims[1].strength, "弱");
  assert.equal(uncontrolled.claims[3].strength, "弱");
});

test("model names and robustness group alone cannot establish contributions", () => {
  const result = audit({ baselineUid: "b", dataset: "AID" }, [baseline, proposed, { ...proposed, uid: "r", id: "r", group: "robustness", experiment: "稳定性实验" }]);
  assert.equal(result.claims[1].strength, "弱");
  assert.equal(result.claims[2].strength, "弱");
  assert.equal(result.claims[4].strength, "弱");
});
