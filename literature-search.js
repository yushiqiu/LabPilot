"use strict";

function searchQueries(project = {}) {
  const values = [project.title, project.idea].map(value => String(value || "").replace(/\s+/g, " ").trim());
  return [...new Set(values.filter(value => value.length >= 5).map(value => value.slice(0, 180)))].slice(0, 2);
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
  return { id, title, url: doi || work.id, doi, year, meta: [authors, year].filter(Boolean).join(" · "), abstract: abstractText(work.abstract_inverted_index) };
}

async function searchLiterature(project, fetchImpl = fetch) {
  const queries = searchQueries(project);
  if (!queries.length) throw new Error("请先填写论文标题或研究 Idea，再检索参考文献。");
  const found = new Map();
  const results = await Promise.allSettled(queries.map(async query => {
    const url = new URL("https://api.openalex.org/works");
    url.searchParams.set("search", query);
    url.searchParams.set("per_page", "6");
    url.searchParams.set("filter", "type:article|preprint");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetchImpl(url, { signal: controller.signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`OpenAlex HTTP ${response.status}`);
      return (await response.json()).results || [];
    } finally { clearTimeout(timeout); }
  }));
  if (results.every(result => result.status === "rejected")) throw new Error(`论文检索失败：${results[0].reason.message}。请稍后重试。`);
  for (const result of results) if (result.status === "fulfilled") {
    for (const work of result.value) { const paper = mapWork(work); if (paper && !found.has(paper.id)) found.set(paper.id, paper); }
  }
  if (!found.size) throw new Error("未检索到相关论文。请完善英文标题或研究 Idea 后重试。");
  return [...found.values()].slice(0, 8);
}

module.exports = { searchQueries, abstractText, mapWork, searchLiterature };
