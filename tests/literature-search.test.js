const test = require("node:test");
const assert = require("node:assert/strict");
const { searchQueries, conferencePreferred, englishTopicQuery, abstractText, mapWork, searchLiterature } = require("../literature-search");

test("OpenAlex work mapping keeps verifiable IDs, DOI and abstract", () => {
  const paper = mapWork({ id: "https://openalex.org/W123", display_name: "A Study", doi: "https://doi.org/10.1234/study", publication_year: 2024, abstract_inverted_index: { Fusion: [0], improves: [1], accuracy: [2] } });
  assert.equal(paper.id, "W123");
  assert.equal(paper.url, "https://doi.org/10.1234/study");
  assert.equal(paper.abstract, "Fusion improves accuracy");
  assert.equal(paper.isConference,false);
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

test("conference preference queries verified conference sources before journal fallback", async () => {
  const urls = [];
  const fakeFetch = async url => {
    urls.push(url);
    const conference = ["primary_location.source.type:conference","type:conference-paper"].includes(url.searchParams.get("filter"));
    return {ok:true,json:async () => ({results:conference ? [
      {id:"https://openalex.org/W10",display_name:"Fusion at IGARSS",type:"conference-paper",primary_location:{source:{type:"conference",display_name:"IEEE International Geoscience and Remote Sensing Symposium"}}},
    ] : [{id:"https://openalex.org/W20",display_name:"Fusion Journal Study",type:"article",primary_location:{source:{type:"journal",display_name:"Journal of Imaging"}}}]})};
  };
  const project = {title:"遥感场景分类中的多模态融合",idea:"图文融合用于遥感图像"};
  assert.equal(conferencePreferred("优先国际会议"),true);
  assert.match(englishTopicQuery(project),/remote sensing/);
  const papers = await searchLiterature(project,fakeFetch,"优先国际会议");
  assert.equal(urls.length,4);
  assert.equal(urls[0].searchParams.get("filter"),"primary_location.source.type:conference");
  assert.equal(urls[1].searchParams.get("filter"),"type:conference-paper");
  assert.match(urls[0].searchParams.get("search"),/remote sensing/);
  assert.deepEqual(papers.map(paper => paper.id),["W10","W20"]);
  assert.equal(papers[0].isConference,true);
  assert.match(papers[0].meta,/会议论文.*IEEE International/);
  assert.equal(papers[1].isConference,false);
});
