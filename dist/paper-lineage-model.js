(function (root) {
  "use strict";
  function paperUrl(input) {
    const raw = String(input || "").trim();
    if (!raw) return "";
    const doi = raw.match(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,9}\/[\w.()/:;+-]+)$/i);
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
    const validPapers = new Set(project.referencePapers.map(paper => paper.id));
    for (const point of project.innovationPoints) {
      point.paperIds = [...new Set((Array.isArray(point.paperIds) ? point.paperIds : []).filter(id => validPapers.has(id)))];
    }
    return project;
  }
  function graph(project) {
    normalize(project);
    const nodes = [
      ...project.referencePapers.map(paper => ({ id: `paper:${paper.id}`, type: "paper", label: paper.title })),
      ...project.innovationPoints.map(point => ({ id: `point:${point.id}`, type: "point", label: point.title })),
    ];
    const edges = project.innovationPoints.flatMap(point => point.paperIds.map(id => ({ from: `paper:${id}`, to: `point:${point.id}` })));
    return { nodes, edges };
  }
  const api = { paperUrl, normalize, graph };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PaperLineageModel = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
