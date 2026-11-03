(function (root) {
  "use strict";
  const initialId = "version-initial";
  function versions(project) {
    if (!Array.isArray(project.versions) || !project.versions.length) project.versions = [{ id: initialId, name: "V1 初始验证", parent: "", goal: project.idea || "", changes: "", conclusion: "", status: "验证中" }];
    return project.versions;
  }
  function path(id, list) {
    const names = [], seen = new Set();
    while (id && !seen.has(id)) {
      seen.add(id); const item = list.find(v => v.id === id);
      if (!item) { names.unshift(id); break; }
      names.unshift(item.name); id = item.parent;
    }
    return names.join(" / ");
  }
  function contains(parent, child, list) {
    const seen = new Set();
    while (child && !seen.has(child)) {
      if (child === parent) return true;
      seen.add(child); child = list.find(v => v.id === child)?.parent;
    }
    return false;
  }
  function ordered(list, parent = "", depth = 0) {
    return list.filter(v => v.parent === parent).flatMap(v => [{ ...v, depth }, ...ordered(list, v.id, depth + 1)]);
  }
  function resolve(value, list, fallback = list[0].id) {
    if (!value) return fallback;
    if (list.some(v => v.id === value)) return value;
    const names = String(value).split(/\s*\/\s*/).filter(Boolean);
    if (names.length > 12) throw new Error("版本层级最多支持 12 级。");
    let parent = "";
    for (const name of names) {
      let item = list.find(v => v.name === name && v.parent === parent);
      if (!item) { item = { id: `version-${crypto.randomUUID()}`, name, parent, goal: "", changes: "", conclusion: "", status: "待验证" }; list.push(item); }
      parent = item.id;
    }
    return parent || fallback;
  }
  function migrate(project, records = project.runs || []) {
    const list = versions(project);
    records.forEach(run => { run.version_id = resolve(run.version_id, list); });
    records.forEach(run => { if (run.baseline_version_id) run.baseline_version_id = resolve(run.baseline_version_id, list); });
    return list;
  }
  const api = { versions, path, contains, ordered, resolve, migrate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExperimentVersions = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
