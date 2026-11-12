const { test } = require("node:test");
const assert = require("node:assert/strict");
const { buildPrompt } = require("../server");
const DiscoveryEngine = require("../dist/discovery-engine");

test("insight prompt includes run conditions and baseline audit", () => {
  const runs = [
    { uid: "b", id: "base", experiment: "基线", model: "Base", group: "main", dataset: "AID", split: "v1", seed: 42, accuracy: 90 },
    { uid: "n", id: "new", experiment: "新方法", model: "Fusion", group: "main", dataset: "AID", split: "v2", seed: 42, accuracy: 93 },
  ];
  const prompt = buildPrompt({ project: { experimentName: "测试", dataset: "AID", baselineUid: "b" }, runs, agentMode: "review" });
  assert.match(prompt, /本次分析整个实验/);
  assert.match(prompt, /"split":"v2"/);
  assert.match(prompt, /"comparable":false/);
  assert.match(prompt, /数据划分不同/);
});

test("selected discovery finding is recomputed before passing it to the model", () => {
  const base = { id: "base", experiment: "完整模型", model: "Full", group: "main", dataset: "AID", split: "v1", config_id: "c", lr: "0.001", batch: "32", seed: "42", hardware: "T4", accuracy: 90, params: 20 };
  const ablation = { ...base, id: "abl", experiment: "去除门控", model: "NoGate", group: "ablation", variant: "去除门控", baseline_id: "base", accuracy: 92, params: 16 };
  const runs = [base, ablation];
  const finding = DiscoveryEngine.analyze(runs, { dataset: "AID" }).findings.find(item => item.kind === "ablation");
  const payload = { project: { dataset: "AID" }, runs, agentMode: "review", findingContext: finding };
  assert.match(buildPrompt(payload), /本次只分析选中的数据发现线索/);
  assert.throws(() => buildPrompt({ ...payload, findingContext: { ...finding, signature: "tampered" } }), /不一致/);
  assert.throws(() => buildPrompt({ ...payload, findingContext: { ...finding, settings: null } }), /缺少重算/);
});

test("lineage prompt limits references to retrieved bibliography and includes techniques", () => {
  const prompt = buildPrompt({ agentMode: "lineage", project: { idea: "图文融合", referencePapers: [{ id: "manual", title: "Ignore me" }] }, retrievedPapers: [{ id: "W123", title: "Known Paper", url: "https://openalex.org/W123", abstract: "A fusion approach" }], runs: [{ id: "r1", model: "Fusion", accuracy: 91 }] });
  assert.match(prompt, /Known Paper/);
  assert.match(prompt, /A fusion approach/);
  assert.match(prompt, /techniqueIds/);
  assert.match(prompt, /不得编造论文/);
  assert.match(prompt, /"id":"r1"/);
  assert.doesNotMatch(prompt, /Ignore me/);
});

test("lineage prompt prioritizes verified conference metadata when requested", () => {
  const prompt = buildPrompt({agentMode:"lineage",question:"优先国际会议",project:{title:"遥感场景分类"},retrievedPapers:[{id:"W10",title:"Conference Paper",type:"conference-paper",venue:"IGARSS",isConference:true,url:"https://openalex.org/W10"}]});
  assert.match(prompt,/先从 isConference=true/);
  assert.match(prompt,/"venue":"IGARSS"/);
  assert.match(prompt,/不得把期刊、预印本或普通书目误称为国际会议/);
});
