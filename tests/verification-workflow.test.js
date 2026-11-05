const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluate } = require("../dist/verification-workflow");

const common = { version_id: "new", dataset: "AID", split: "split-1", config_id: "cfg-1", lr: "0.001", batch: "32", hardware: "T4" };
const source = [
  { ...common, version_id: "old", id: "base-old", model: "Full", variant: "完整", seed: "42", accuracy: 90 },
  { ...common, version_id: "old", id: "variant-old", model: "NoGate", variant: "去除门控", seed: "42", accuracy: 92 },
];
const entry = { finding: { kind: "ablation", metric: "accuracy", metricDefinition: { id: "accuracy", name: "Accuracy", unit: "%", direction: 1, role: "performance" }, evidence: source, settings: { threshold: .5 } }, verification: { versionId: "new" } };
const pairs = gains => gains.flatMap((gain, index) => [
  { ...common, id: `base-${index}`, model: "Full", variant: "完整", seed: String(101 + index), accuracy: 90 },
  { ...common, id: `candidate-${index}`, model: "NoGate", variant: "去除门控", seed: String(101 + index), accuracy: 90 + gain },
]);

test("new records close the loop only with three comparable seed pairs", () => {
  assert.equal(evaluate(entry, [], {}).state, "empty");
  assert.equal(evaluate(entry, pairs([1, 1]), {}).state, "insufficient");
  const review = evaluate(entry, pairs([1, 1.2, .8]), {});
  assert.equal(review.state, "supported");
  assert.equal(review.refs.length, 6);
  assert.equal(evaluate(entry, pairs([-.5, -.3, -.4]), {}).state, "not-supported");
});

test("conflicting setup and duplicate seeds cannot validate a finding", () => {
  const conflicted = pairs([1, 1, 1]);
  conflicted[3].split = "other";
  assert.equal(evaluate(entry, conflicted, {}).state, "insufficient");
  const duplicate = pairs([1, 1, 1]);
  duplicate[4].seed = duplicate[0].seed;
  duplicate[5].seed = duplicate[1].seed;
  assert.equal(evaluate(entry, duplicate, {}).state, "insufficient");
});

test("stability recheck compares the new seed spread", () => {
  const stability = { finding: { kind: "stability", metric: "accuracy", metricDefinition: entry.finding.metricDefinition, evidence: [source[0]], values: { sd: 2 } }, verification: { versionId: "new" } };
  const runs = [90, 90.2, 90.1].map((accuracy, i) => ({ ...common, id: `new-${i}`, model: "Full", variant: "完整", seed: String(201 + i), accuracy }));
  assert.equal(evaluate(stability, runs, {}).state, "supported");
  assert.equal(evaluate(stability, runs.map((run, i) => ({ ...run, accuracy: [85, 90, 95][i] })), {}).state, "not-supported");
});

test("a changed original record suspends the verdict", () => {
  const tracked = structuredClone(entry);
  tracked.verification.sourceRefs = source.map(run => `version:${JSON.stringify([run.version_id, run.id])}`);
  tracked.verification.sourceSignature = JSON.stringify(source);
  const next = [...source, ...pairs([1, 1, 1])];
  assert.equal(evaluate(tracked, next, {}).state, "supported");
  next[0] = { ...next[0], accuracy: 89 };
  assert.equal(evaluate(tracked, next, {}).state, "source-changed");
});
