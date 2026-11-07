const test = require("node:test");
const assert = require("node:assert/strict");
const { paperUrl, normalize, graph, parseAgentLineage, lineageText } = require("../dist/paper-lineage-model");

test("paper links accept web URLs and DOI but reject executable or credential URLs", () => {
  assert.equal(paperUrl("doi:10.1234/example.2"), "https://doi.org/10.1234/example.2");
  assert.equal(paperUrl("10.1234/example.2"), "https://doi.org/10.1234/example.2");
  assert.equal(paperUrl("https://arxiv.org/abs/2401.00001"), "https://arxiv.org/abs/2401.00001");
  assert.equal(paperUrl("javascript:alert(1)"), "");
  assert.equal(paperUrl("https://user:pass@example.com/paper"), "");
  assert.equal(paperUrl("file:///private/paper.pdf"), "");
});

test("one idea can trace to multiple papers and removed papers lose their edges", () => {
  const project = { referencePapers: [{ id: "p1", title: "Paper A" }, { id: "p2", title: "Paper B" }], innovationPoints: [{ id: "i1", title: "Fusion", paperIds: ["p1", "p2", "p1"] }] };
  assert.equal(graph(project).edges.length, 2);
  project.referencePapers = project.referencePapers.filter(paper => paper.id !== "p1");
  normalize(project);
  assert.deepEqual(project.innovationPoints[0].paperIds, ["p2"]);
  assert.deepEqual(graph(project).edges, [{ from: "paper:p2", to: "point:i1" }]);
});

test("older projects gain an empty reference chain without changing their idea text", () => {
  const project = { idea: "Existing idea" };
  normalize(project);
  assert.equal(project.idea, "Existing idea");
  assert.deepEqual(graph(project), { nodes: [], edges: [] });
});

test("agent lineage keeps only supplied paper and run IDs", () => {
  const raw = '```json\n{"summary":"可能的研究来源","points":[{"title":"门控融合","description":"待验证","sourcePaperIds":["p1","invented"],"sourceReason":"基于标题的可能关联","recordIds":["r1","fake"],"validation":"做消融"}]}\n```';
  const result = parseAgentLineage(raw, [{ id: "p1", title: "Known Paper", url: "https://example.org/paper" }], [{ id: "r1" }]);
  assert.deepEqual(result.points[0].paperIds, ["p1"]);
  assert.deepEqual(result.points[0].recordIds, ["r1"]);
  assert.equal(result.papers[0].title, "Known Paper");
  assert.equal(graph({ referencePapers: result.papers, innovationPoints: result.points }).edges.length, 1);
  assert.match(lineageText(result), /Known Paper/);
  assert.doesNotMatch(lineageText(result), /invented|fake/);
});

test("unlisted paper references become an explicit source gap", () => {
  const result = parseAgentLineage('{"points":[{"title":"新想法","sourcePaperIds":["hallucination"]}]}', [], []);
  assert.deepEqual(result.papers, []);
  assert.match(lineageText(result), /待补充来源/);
  assert.throws(() => parseAgentLineage("not JSON", [], []), /未返回可解析/);
});
