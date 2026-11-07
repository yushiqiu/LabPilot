const test = require("node:test");
const assert = require("node:assert/strict");
const { searchQueries, abstractText, mapWork, searchLiterature } = require("../literature-search");

test("OpenAlex work mapping keeps verifiable IDs, DOI and abstract", () => {
  const paper = mapWork({ id: "https://openalex.org/W123", display_name: "A Study", doi: "https://doi.org/10.1234/study", publication_year: 2024, abstract_inverted_index: { Fusion: [0], improves: [1], accuracy: [2] } });
  assert.equal(paper.id, "W123");
  assert.equal(paper.url, "https://doi.org/10.1234/study");
  assert.equal(paper.abstract, "Fusion improves accuracy");
  assert.equal(mapWork({ id: "bad", display_name: "Fake" }), null);
  assert.equal(abstractText(null), "");
});

test("literature search queries title and idea and deduplicates server records", async () => {
  const calls = [];
  const fakeFetch = async url => { calls.push(url.href); return { ok: true, json: async () => ({ results: [{ id: "https://openalex.org/W123", display_name: "A Study", doi: null }] }) }; };
  const papers = await searchLiterature({ title: "Remote sensing fusion", idea: "Gated cross-modal attention" }, fakeFetch);
  assert.equal(calls.length, 2);
  assert.equal(papers.length, 1);
  assert.equal(papers[0].url, "https://openalex.org/W123");
  assert.deepEqual(searchQueries({ title: "a", idea: "" }), []);
  await assert.rejects(searchLiterature({ title: "" }, fakeFetch), /填写论文标题/);
});
