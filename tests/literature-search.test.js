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

test("literature queries start together and keep the title result first", async () => {
  const started = [];
  const fakeFetch = async url => {
    started.push(url.searchParams.get("search"));
    await new Promise(resolve => setTimeout(resolve, started.length === 1 ? 30 : 5));
    return {ok:true,json:async () => ({results:[{id:`https://openalex.org/W${url.searchParams.get("search").includes("Title") ? 1 : 2}`,display_name:"Paper"}]})};
  };
  const papers = await searchLiterature({title:"Title query",idea:"Idea query"},fakeFetch);
  assert.deepEqual(started,["Title query","Idea query"]);
  assert.deepEqual(papers.map(paper => paper.id),["W1","W2"]);
});
