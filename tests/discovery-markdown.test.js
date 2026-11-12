const test = require("node:test");
const assert = require("node:assert/strict");
const { render } = require("../dist/discovery-markdown");

test("discovery explanation renders headings, emphasis, lists and warnings", () => {
  const html = render("### 1. 数据现象\n- 完整模型 **91%**\n- 消融模型 `93%`\n\n> ⚠ 单次对照，需重复验证。\n---\n#### 解释 A");
  assert.match(html, /<h3>1\. 数据现象<\/h3>/);
  assert.match(html, /<ul><li>完整模型 <strong>91%<\/strong><\/li><li>消融模型 <code>93%<\/code><\/li><\/ul>/);
  assert.match(html, /<blockquote>⚠ 单次对照，需重复验证。<\/blockquote>/);
  assert.match(html, /<hr>/);
  assert.match(html, /<h4>解释 A<\/h4>/);
});

test("model text cannot inject HTML into discovery output", () => {
  const html = render('### <img src=x onerror="alert(1)">\n- **<script>bad()</script>**');
  assert.doesNotMatch(html, /<img|<script>/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /<strong>&lt;script&gt;bad\(\)&lt;\/script&gt;<\/strong>/);
});

test("paper DOI links open safely and trailing punctuation stays outside", () => {
  const html = render("参考论文：https://doi.org/10.11834/jig.260206。<script>alert(1)</script>");
  assert.match(html, /<a href="https:\/\/doi\.org\/10\.11834\/jig\.260206" target="_blank" rel="noopener noreferrer">https:\/\/doi\.org\/10\.11834\/jig\.260206<\/a>。/);
  assert.doesNotMatch(html, /<script>/);
});

test("report preview renders evidence tables as readable HTML", () => {
  const html = render("# 报告\n\n| 主张 | 状态 |\n| --- | --- |\n| 性能提升 | 待核验 |",);
  assert.match(html, /<table>/);
  assert.match(html, /<th>主张<\/th>/);
  assert.match(html, /<td>待核验<\/td>/);
  assert.doesNotMatch(html, /<td>---<\/td>/);
});
