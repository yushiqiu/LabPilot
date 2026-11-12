"use strict";

const LiteraturePreferences = (() => {
  const presets = {
    vision: { label: "计算机视觉", venues: ["CVPR", "ICCV", "ECCV", "TPAMI", "IJCV"] },
    learning: { label: "机器学习", venues: ["ICLR", "ICML", "NeurIPS", "JMLR"] },
    remote: { label: "遥感", venues: ["IGARSS", "TGRS", "ISPRS Journal", "CVPR"] },
    nlp: { label: "自然语言处理", venues: ["ACL", "EMNLP", "NAACL", "TACL"] },
    custom: { label: "自定义", venues: [] },
  };
  const aliases = {
    CVPR: ["computer vision and pattern recognition"],
    ICCV: ["international conference on computer vision"],
    ECCV: ["european conference on computer vision"],
    ICLR: ["international conference on learning representations"],
    ICML: ["international conference on machine learning"],
    NeurIPS: ["neural information processing systems"],
    IGARSS: ["international geoscience and remote sensing symposium"],
    TPAMI: ["transactions on pattern analysis and machine intelligence"],
    IJCV: ["international journal of computer vision"],
    TGRS: ["transactions on geoscience and remote sensing"],
    JMLR: ["journal of machine learning research"],
    ACL: ["annual meeting of the association for computational linguistics", "conference - association for computational linguistics. meeting"],
    EMNLP: ["empirical methods in natural language processing"],
    NAACL: ["north american chapter of the association for computational linguistics"],
    TACL: ["transactions of the association for computational linguistics"],
    "ISPRS Journal": ["isprs journal of photogrammetry and remote sensing"],
  };
  const sourceIds = { CVPR: "S4210176548", ICCV: "S4363607764", ICLR: "S4306419637", ICML: "S4306419644", IGARSS: "S4363604196", IJCV: "S25538012", JMLR: "S118988714", TPAMI: "S199944782", ACL: "S4393915740", EMNLP: "S4363608991" };
  function infer(project = {}) {
    const text = `${project.title || ""} ${project.idea || ""}`;
    if (/遥感|remote sensing|geospatial/i.test(text)) return "remote";
    if (/自然语言|语言模型|language model|nlp/i.test(text)) return "nlp";
    if (/计算机视觉|图像|视觉|computer vision|image/i.test(text)) return "vision";
    return project.type === "Natural Language Processing" ? "nlp" : project.type === "Computer Vision" ? "vision" : "learning";
  }
  function parseVenues(input) {
    const values = Array.isArray(input) ? input : String(input || "").split(/[,，;；\n]+/);
    const known = [...new Set(Object.values(presets).flatMap(item => item.venues))];
    return [...new Set(values.map(value => {
      const label = String(value).trim().slice(0, 90);
      return known.find(item => item.toLowerCase() === label.toLowerCase()) || label;
    }).filter(Boolean))].slice(0, 8);
  }
  function normalize(project = {}, override = {}) {
    const field = Object.hasOwn(presets, project.literatureField) ? project.literatureField : infer(project);
    const base = project.literatureVenues === undefined ? presets[field].venues : parseVenues(project.literatureVenues);
    const temporary = parseVenues(override.venues);
    return { field, venues: temporary.length ? temporary : parseVenues(base), scope: override.scope === "only" ? "only" : "expand" };
  }
  function matches(venue, sourceName, sourceId = "") {
    const name = String(sourceName || "").toLowerCase();
    const label = String(venue || "").trim();
    if (!name && !sourceId) return false;
    if (sourceIds[label] && sourceId === sourceIds[label]) return true;
    if ((aliases[label] || []).some(alias => name.includes(alias))) return true;
    if (label.length < 3) return false;
    return new RegExp(`(^|[^a-z0-9])${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").toLowerCase()}([^a-z0-9]|$)`).test(name);
  }
  return { presets, aliases, sourceIds, infer, parseVenues, normalize, matches };
})();

if (typeof module !== "undefined") module.exports = LiteraturePreferences;
