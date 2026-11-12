"use strict";
const ARXIV_SOURCE_ID = "S4306400194";
const LiteraturePreferences = require("./dist/literature-preferences");

function searchQueries(project = {}) {
  const values = [project.title, project.idea].map(value => String(value || "").replace(/\s+/g, " ").trim());
  return [...new Set(values.filter(value => value.length >= 5).map(value => value.slice(0, 180)))].slice(0, 2);
}

function conferencePreferred(question = "") {
  return /国际会议|会议论文|会议|conference|proceedings|\b(?:CVPR|ICCV|ECCV|NeurIPS|ICLR|ICML|AAAI|ACL|EMNLP|IGARSS)\b/i.test(question);
}
function arxivPreferred(question = "") { return /arxiv|预印本|preprint/i.test(question); }

function arxivLink(location) {
  for (const raw of [location?.landing_page_url,location?.pdf_url]) {
    try {
      const url = new URL(raw);
      if (url.hostname.toLowerCase() === "arxiv.org" || url.hostname.toLowerCase() === "www.arxiv.org") {
        const match = url.pathname.match(/^\/(?:abs|pdf)\/([a-z0-9.\/-]+?)(?:\.pdf)?$/i);
        if (match) return `https://arxiv.org/abs/${match[1]}`;
      }
    } catch {}
    const doi = String(raw || "").match(/^https?:\/\/doi\.org\/10\.48550\/arxiv\.([a-z0-9.\/-]+)$/i);
    if (doi) return `https://arxiv.org/abs/${doi[1]}`;
  }
  return "";
}

function englishTopicQuery(project = {}) {
  const text = `${project.title || ""} ${project.idea || ""}`;
  const terms = [
    [/遥感|remote sensing/i,"remote sensing"],
    [/场景分类|scene classification/i,"scene classification"],
    [/多模态|multimodal/i,"multimodal"],
    [/视觉.{0,4}(?:语言|文本)|图文|vision[-\s]language/i,"vision language"],
    [/融合|fusion/i,"fusion"],
    [/目标检测|object detection/i,"object detection"],
    [/语义分割|semantic segmentation/i,"semantic segmentation"],
    [/语音识别|speech recognition/i,"speech recognition"],
    [/动作识别|action recognition/i,"action recognition"],
  ].filter(([pattern]) => pattern.test(text)).map(([,term]) => term);
  return terms.length >= 2 ? terms.slice(0,5).join(" ") : "";
}

function abstractText(index) {
  if (!index || typeof index !== "object") return "";
  const words = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) if (Number.isInteger(position) && position >= 0 && position < 500) words[position] = word;
  }
  return words.map(word => word || "").join(" ").trim().slice(0, 700);
}

function mapWork(work) {
  const id = String(work?.id || "").match(/^https:\/\/openalex\.org\/(W\d+)$/)?.[1];
  const title = String(work?.display_name || "").trim().slice(0, 240);
  if (!id || !title || work.is_retracted) return null;
  const doi = /^https:\/\/doi\.org\/10\.\d{4,9}\//i.test(work.doi || "") ? work.doi : "";
  const year = Number.isInteger(work.publication_year) ? work.publication_year : null;
  const authors = (work.authorships || []).slice(0, 3).map(item => item.author?.display_name).filter(Boolean).join("、");
  const type = String(work.type || "");
  const source = work.primary_location?.source || {};
  const venue = String(source.display_name || "").trim().slice(0,180);
  const sourceId = String(source.id || "").match(/^https:\/\/openalex\.org\/(S\d+)$/)?.[1] || "";
  const venueType = String(source.type || "");
  const isConference = type === "conference-paper" || venueType === "conference";
  const arxivUrl = (work.locations || []).filter(location => location.source?.id === `https://openalex.org/${ARXIV_SOURCE_ID}`).map(arxivLink).find(Boolean) || "";
  const category = isConference ? "会议论文" : type === "preprint" ? "预印本" : venueType === "journal" ? "期刊论文" : "来源待核对";
  return { id, title, url: doi || arxivUrl || work.id, doi, arxivUrl, year, type, venue, sourceId, venueType, isConference, language:String(work.language || ""),
    meta: [category, venue, arxivUrl ? "含 arXiv 版本" : "", authors, year].filter(Boolean).join(" · "), abstract: abstractText(work.abstract_inverted_index) };
}

async function searchLiterature(project, fetchImpl = fetch, question = "", override = {}) {
  const queries = searchQueries(project);
  if (!queries.length) throw new Error("请先填写论文标题或研究 Idea，再检索参考文献。");
  const preferConference = conferencePreferred(question);
  const preferArxiv = arxivPreferred(question);
  const hasPreference = project.literatureVenues !== undefined || project.literatureField !== undefined || override.venues !== undefined;
  const preference = hasPreference ? LiteraturePreferences.normalize(project, override) : null;
  if (preference?.scope === "only" && !preference.venues.length) throw new Error("请先在实验项目或本次分析设置中填写优先会议 / 期刊。");
  const jobs = queries.map(query => ({ query, filter:"type:article|preprint|conference-paper", perPage:6 }));
  if (!preferConference && !preferArxiv) {
    const topic = englishTopicQuery(project) || queries.find(query => /[a-z]{4}/i.test(query)) || queries[0];
    jobs.unshift(
      {query:topic,filter:"type:article|preprint|conference-paper,primary_location.source.country_code:!CN",perPage:8,group:"international"},
      {query:topic,filter:"type:article|preprint|conference-paper,primary_location.source.country_code:CN",perPage:6,group:"domestic"},
      {query:queries[0],filter:"type:article|preprint|conference-paper,language:zh",perPage:5,group:"chinese"},
    );
  }
  if (preferArxiv) jobs.unshift({ query:englishTopicQuery(project) || queries[0], filter:`locations.source.id:${ARXIV_SOURCE_ID}`, perPage:10 });
  if (preferConference) {
    const topic = englishTopicQuery(project) || queries[0];
    jobs.unshift(
      { query:topic, filter:"primary_location.source.type:conference", perPage:10 },
      { query:topic, filter:"type:conference-paper", perPage:8 },
    );
  }
  if (preference?.venues.length) {
    const ids = preference.venues.map(venue => LiteraturePreferences.sourceIds[venue]).filter(Boolean);
    if (ids.length) jobs.unshift({ query:englishTopicQuery(project) || queries[0], filter:`primary_location.source.id:${[...new Set(ids)].join("|")}`, perPage:16, group:"preferred" });
  }
  const found = new Map();
  const results = await Promise.allSettled(jobs.map(async ({query,filter,perPage}) => {
    const url = new URL("https://api.openalex.org/works");
    url.searchParams.set("search", query);
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("filter", filter);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetchImpl(url, { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`OpenAlex HTTP ${response.status}`);
      return (await response.json()).results || [];
    } finally { clearTimeout(timeout); }
  }));
  if (results.every(result => result.status === "rejected")) throw new Error(`论文检索失败：${results[0].reason.message}。请稍后重试。`);
  for (const [index,result] of results.entries()) if (result.status === "fulfilled") {
    for (const work of result.value) { const paper = mapWork(work); if (paper && !found.has(paper.id)) found.set(paper.id, {...paper,searchGroup:jobs[index].group || "general"}); }
  }
  if (!found.size) throw new Error("未检索到相关论文。请完善英文标题或研究 Idea 后重试。");
  const papers = [...found.values()].map(paper => {
    const venueMatch = preference?.venues.find(venue => LiteraturePreferences.matches(venue,paper.venue,paper.sourceId)) || "";
    return { ...paper, venueMatch, sourceTier:preference?.venues.length ? (venueMatch ? "preferred" : "expanded") : "" };
  });
  if (preference?.scope === "only") {
    const selected = papers.filter(paper => paper.venueMatch).sort((a,b) => preference.venues.indexOf(a.venueMatch) - preference.venues.indexOf(b.venueMatch));
    if (!selected.length && results.some((result,index) => jobs[index].group === "preferred" && result.status === "rejected")) throw new Error("指定会议或期刊的检索暂时失败，请稍后重试。");
    if (!selected.length) throw new Error("当前主题未检索到所选会议或期刊的论文；可切换为‘未命中时扩展来源’后重试。");
    return selected.slice(0,8);
  }
  if (preference?.venues.length) {
    const preferred = papers.filter(paper => paper.venueMatch).sort((a,b) => preference.venues.indexOf(a.venueMatch) - preference.venues.indexOf(b.venueMatch)).slice(0,5);
    const selected = new Set(preferred.map(paper => paper.id));
    return [...preferred,...papers.filter(paper => !selected.has(paper.id)).slice(0,8-preferred.length)];
  }
  if (preferConference && preferArxiv) {
    const conference = papers.filter(paper => paper.isConference).slice(0,4);
    const arxiv = papers.filter(paper => paper.arxivUrl && !conference.some(item => item.id === paper.id)).slice(0,3);
    return [...conference,...arxiv,...papers.filter(paper => !conference.some(item => item.id === paper.id) && !arxiv.some(item => item.id === paper.id)).slice(0,8-conference.length-arxiv.length)];
  }
  if (preferArxiv) {
    const arxiv = papers.filter(paper => paper.arxivUrl).slice(0,6).map(paper => ({...paper,url:paper.arxivUrl}));
    return [...arxiv,...papers.filter(paper => !paper.arxivUrl).slice(0,8-arxiv.length)];
  }
  if (!preferConference) {
    const international = papers.filter(paper => paper.searchGroup === "international").slice(0,5);
    const domestic = papers.filter(paper => ["domestic","chinese"].includes(paper.searchGroup)).slice(0,3);
    const selected = new Set([...international,...domestic].map(paper => paper.id));
    return [...international,...domestic,...papers.filter(paper => !selected.has(paper.id))].slice(0,8);
  }
  const conferences = papers.filter(paper => paper.isConference).slice(0,6);
  return [...conferences,...papers.filter(paper => !paper.isConference).slice(0,8-conferences.length)];
}

module.exports = { searchQueries, conferencePreferred, arxivPreferred, englishTopicQuery, abstractText, mapWork, searchLiterature };
