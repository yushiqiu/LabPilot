(function (root) {
  "use strict";
  function paperUrl(input) {
    const raw = String(input || "").trim();
    if (!raw) return "";
    const doi = raw.match(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/[\w.()/:;+-]+)$/i);
    if (doi) return `https://doi.org/${doi[1]}`;
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" && url.protocol !== "http:") return "";
      if (url.username || url.password) return "";
      return url.href;
    } catch { return ""; }
  }
  function normalize(project) {
    if (!Array.isArray(project.referencePapers)) project.referencePapers = [];
    if (!Array.isArray(project.innovationPoints)) project.innovationPoints = [];
    if (!Array.isArray(project.techniques)) project.techniques = [];
    const validPapers = new Set(project.referencePapers.map(paper => paper.id));
    const validTechniques = new Set(project.techniques.map(technique => technique.id));
    for (const point of project.innovationPoints) {
      point.paperIds = [...new Set((Array.isArray(point.paperIds) ? point.paperIds : []).filter(id => validPapers.has(id)))];
      point.techniqueIds = [...new Set((Array.isArray(point.techniqueIds) ? point.techniqueIds : []).filter(id => validTechniques.has(id)))];
    }
    return project;
  }
  function graph(project) {
    normalize(project);
    const nodes = [
      ...project.referencePapers.map(paper => ({ id: `paper:${paper.id}`, type: "paper", label: paper.title })),
      ...project.innovationPoints.map(point => ({ id: `point:${point.id}`, type: "point", label: point.title })),
      ...project.techniques.map(technique => ({ id: `technique:${technique.id}`, type: "technique", label: technique.name })),
    ];
    const edges = project.innovationPoints.flatMap(point => [
      ...point.paperIds.map(id => ({ from: `paper:${id}`, to: `point:${point.id}` })),
      ...point.techniqueIds.map(id => ({ from: `point:${point.id}`, to: `technique:${id}` })),
    ]);
    return { nodes, edges };
  }
  function parseAgentLineage(text, papers = [], runs = []) {
    const raw = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    let parsed;
    try { parsed = JSON.parse(raw); } catch { throw new Error("模型未返回可解析的论文关系，请重新运行溯源分析。"); }
    if (!parsed || !Array.isArray(parsed.points)) throw new Error("模型未返回创新点列表。");
    const allowed = new Map(papers.filter(paper => paper?.id && paper?.title).map(paper => [paper.id, paper]));
    const records = new Set(runs.map(run => String(run.id || run.uid || "")).filter(Boolean));
    const techniques = (Array.isArray(parsed.techniques) ? parsed.techniques : []).slice(0, 8).map((technique, index) => ({
      id: String(technique?.id || `t${index + 1}`).trim().slice(0, 40),
      name: String(technique?.name || "").trim().slice(0, 120),
      description: String(technique?.description || "").trim().slice(0, 600),
    })).filter(technique => technique.id && technique.name);
    const validTechniques = new Set(techniques.map(technique => technique.id));
    const points = parsed.points.slice(0, 6).map((point, index) => {
      const title = String(point?.title || "").trim().slice(0, 120);
      if (!title) return null;
      const paperIds = [...new Set((Array.isArray(point.sourcePaperIds) ? point.sourcePaperIds : []).filter(id => allowed.has(id)))].slice(0, 5);
      return { id: `agent-${index}`, title, description: String(point.description || "").trim().slice(0, 800),
        sourceReason: paperIds.length ? String(point.sourceReason || "").trim().slice(0, 600) : "未提供可核对的论文来源",
        validation: String(point.validation || "").trim().slice(0, 600),
        paperIds,
        techniqueIds: [...new Set((Array.isArray(point.techniqueIds) ? point.techniqueIds : []).filter(id => validTechniques.has(id)))].slice(0, 6),
        recordIds: [...new Set((Array.isArray(point.recordIds) ? point.recordIds : []).map(String).filter(id => records.has(id)))].slice(0, 12) };
    }).filter(Boolean);
    return { summary: String(parsed.summary || "").trim().slice(0, 1000), points,
      techniques: techniques.filter(technique => points.some(point => point.techniqueIds.includes(technique.id))),
      papers: [...new Set(points.flatMap(point => point.paperIds))].map(id => allowed.get(id)).map(paper => ({ id: paper.id, title: paper.title, url: paperUrl(paper.url), doi:paperUrl(paper.doi), arxivUrl:paperUrl(paper.arxivUrl), meta: paper.meta || "", abstract: paper.abstract || "", type:paper.type || "", venue:paper.venue || "", venueMatch:paper.venueMatch || "", sourceTier:paper.sourceTier || "", isConference:Boolean(paper.isConference) })) };
  }
  function lineageText(result) {
    return `1. 文献匹配摘要\n${result.summary || "以下关联基于检索书目、可用摘要与实验记录，需研究者核对原文。"}\n\n2. 参考文献 → 创新建议 → 相关技术\n${result.points.map((point, index) => `${index + 1}. ${point.title}：${point.description || "待补充说明"}\n参考论文：${point.paperIds.map(id => { const paper = result.papers.find(item => item.id === id); return paper ? `${paper.title}${paper.meta ? `（${paper.meta}）` : ""} ${paper.url}` : ""; }).filter(Boolean).join("；") || "待补充来源"}\n相关技术：${(point.techniqueIds || []).map(id => result.techniques?.find(item => item.id === id)).filter(Boolean).map(item => `${item.name}（${item.description || "待核对依据"}）`).join("；") || "待补充技术"}\n关联依据：${point.sourceReason || "待核对论文原文"}\n实验记录：${point.recordIds.join("、") || "尚无直接记录"}\n下一步验证：${point.validation || "待设计验证"}`).join("\n\n") || "当前没有可展示的创新建议。"}\n\n3. 核对提醒\n书目链接证明检索记录存在，技术归属和创新关联仍需打开原文核对。`;
  }
  const api = { paperUrl, normalize, graph, parseAgentLineage, lineageText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PaperLineageModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
