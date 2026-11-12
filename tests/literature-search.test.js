const test = require("node:test");
const assert = require("node:assert/strict");
const { searchQueries, conferencePreferred, arxivPreferred, englishTopicQuery, abstractText, mapWork, searchLiterature } = require("../literature-search");
const LiteraturePreferences = require("../dist/literature-preferences");

test("project venue preferences prioritize verified sources and keep a labeled fallback", async () => {
  const calls = [];
  const fakeFetch = async url => {
    calls.push(url.searchParams.get("filter"));
    const preferred = url.searchParams.get("filter")?.startsWith("primary_location.source.id:");
    return { ok:true, json:async () => ({ results:preferred ? [{ id:"https://openalex.org/W10",display_name:"Vision fusion",type:"conference-paper",primary_location:{source:{id:"https://openalex.org/S4210176548",display_name:"IEEE Computer Society Conference on Computer Vision and Pattern Recognition/Proceedings",type:"conference"}} }] : [{ id:"https://openalex.org/W20",display_name:"Fusion baseline",type:"article",primary_location:{source:{display_name:"Unselected Journal",type:"journal"}} }] }) };
  };
  const project = { title:"Remote sensing fusion",literatureField:"vision",literatureVenues:["CVPR","ICLR"] };
  const papers = await searchLiterature(project,fakeFetch);
  assert.match(calls[0],/S4210176548\|S4306419637/);
  assert.deepEqual(papers.map(paper => paper.id),["W10","W20"]);
  assert.equal(papers[0].venueMatch,"CVPR");
  assert.equal(papers[0].sourceTier,"preferred");
  assert.equal(papers[1].sourceTier,"expanded");
  const only = await searchLiterature(project,fakeFetch,"",{scope:"only"});
  assert.deepEqual(only.map(paper => paper.id),["W10"]);
  assert.deepEqual(LiteraturePreferences.normalize(project,{venues:[]}).venues,["CVPR","ICLR"]);
  assert.deepEqual(LiteraturePreferences.parseVenues("cvpr, Iclr, CVPR"),["CVPR","ICLR"]);
  assert.equal(LiteraturePreferences.matches("ICLR","International Cybersecurity Law Review"),false);
});

test("strict venue selection reports an empty matching set instead of inventing a publication", async () => {
  const fakeFetch = async () => ({ok:true,json:async () => ({results:[{id:"https://openalex.org/W20",display_name:"Paper",type:"article",primary_location:{source:{display_name:"Other Journal"}}}]})});
  await assert.rejects(searchLiterature({title:"Remote sensing fusion",literatureVenues:["ICLR"]},fakeFetch,"",{scope:"only"}),/未检索到所选会议或期刊/);
});

test("strict venue search distinguishes an unavailable preferred source from no matching papers", async () => {
  const fakeFetch = async url => {
    if (url.searchParams.get("filter")?.startsWith("primary_location.source.id:")) throw new Error("rate limited");
    return {ok:true,json:async () => ({results:[{id:"https://openalex.org/W20",display_name:"Other Paper"}]})};
  };
  await assert.rejects(searchLiterature({title:"Remote sensing fusion",literatureVenues:["ICLR"]},fakeFetch,"",{scope:"only"}),/检索暂时失败/);
});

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
  assert.equal(calls.length, 5);
  assert.match(new URL(calls[0]).searchParams.get("filter"),/country_code:!CN/);
  assert.match(new URL(calls[1]).searchParams.get("filter"),/country_code:CN/);
  assert.equal(papers.length, 1);
  assert.equal(papers[0].url, "https://openalex.org/W123");
  assert.deepEqual(searchQueries({ title: "a", idea: "" }), []);
  await assert.rejects(searchLiterature({ title: "" }, fakeFetch), /填写论文标题/);
});

test("literature queries start together and keep the title result first", async () => {
  const started = [];
  const fakeFetch = async url => {
    started.push(url.searchParams.get("search"));
    const index = started.length;
    await new Promise(resolve => setTimeout(resolve, index === 1 ? 30 : 5));
    return {ok:true,json:async () => ({results:[{id:`https://openalex.org/W${index}`,display_name:"Paper"}]})};
  };
  const papers = await searchLiterature({title:"Title query",idea:"Idea query"},fakeFetch);
  assert.deepEqual(started,["Title query","Title query","Title query","Title query","Idea query"]);
  assert.deepEqual(papers.map(paper => paper.id),["W1","W2","W3","W4","W5"]);
  assert.deepEqual(papers.slice(0,3).map(paper => paper.searchGroup),["international","domestic","chinese"]);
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

test("published work exposes its arXiv copy separately from the formal DOI", () => {
  const paper = mapWork({
    id:"https://openalex.org/W123",display_name:"Multimodal Fusion",type:"article",
    doi:"https://doi.org/10.1234/fusion",
    primary_location:{source:{type:"journal",display_name:"Research Journal"}},
    locations:[{source:{id:"https://openalex.org/S4306400194"},landing_page_url:"http://arxiv.org/abs/2203.16952"}],
  });
  assert.equal(paper.url,"https://doi.org/10.1234/fusion");
  assert.equal(paper.arxivUrl,"https://arxiv.org/abs/2203.16952");
  assert.match(paper.meta,/期刊论文.*含 arXiv 版本/);
  assert.equal(mapWork({id:"https://openalex.org/W124",display_name:"Retracted",is_retracted:true}),null);
});

test("arXiv preference searches repository locations and puts readable preprints first", async () => {
  const urls = [];
  const fakeFetch = async url => {
    urls.push(url);
    const arxiv = url.searchParams.get("filter") === "locations.source.id:S4306400194";
    return {ok:true,json:async () => ({results:arxiv ? [{
      id:"https://openalex.org/W123",display_name:"Remote sensing fusion",type:"article",
      doi:"https://doi.org/10.1234/fusion",
      locations:[{source:{id:"https://openalex.org/S4306400194"},pdf_url:"https://arxiv.org/pdf/2203.16952.pdf"}],
    }] : [{id:"https://openalex.org/W456",display_name:"Journal fallback",type:"article"}]})};
  };
  assert.equal(arxivPreferred("优先 arXiv 上的预印本"),true);
  const papers = await searchLiterature({title:"遥感场景分类中的多模态融合"},fakeFetch,"优先 arXiv");
  assert.equal(urls[0].searchParams.get("filter"),"locations.source.id:S4306400194");
  assert.match(urls[0].searchParams.get("search"),/remote sensing/);
  assert.deepEqual(papers.map(paper => paper.id),["W123","W456"]);
  assert.equal(papers[0].url,"https://arxiv.org/abs/2203.16952");
  assert.equal(papers[0].doi,"https://doi.org/10.1234/fusion");
});
