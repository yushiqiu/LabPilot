"use strict";
let editingMetricId = "";
function metricDefinitions(project = currentExperiment()) { return MetricSchema.definitions(project); }
function metricDefinition(id, project = currentExperiment()) { return MetricSchema.definition(project, id); }
function metricValue(run, id) { return MetricSchema.value(run, id); }
function metricChoices(definitions) { return definitions.map(d => `<option value="${d.id}">${escapeHtml(d.name)}${d.unit ? ` (${escapeHtml(d.unit)})` : ""} ${d.direction === 1 ? "↑" : "↓"}</option>`).join(""); }
function renderMetricControls() {
  const previous = els.metricSelect.value;
  els.metricSelect.innerHTML = metricChoices(metricDefinitions());
  els.metricSelect.value = metricDefinition(previous) ? previous : "accuracy";
}
function renderMetricDefinitions() {
  $("metricDefinitionsList").innerHTML = `<table class="metric-definition-table"><thead><tr><th>指标</th><th>单位</th><th>方向</th><th>用途</th><th></th></tr></thead><tbody>${metricDefinitions().map(d => `<tr><td>${escapeHtml(d.name)}</td><td>${escapeHtml(d.unit || "无")}</td><td>${d.direction === 1 ? "越大越好 ↑" : "越小越好 ↓"}</td><td>${d.role === "cost" ? "成本" : "性能"}</td><td>${d.id.startsWith("m_") ? `<button class="text-button" data-edit-metric="${d.id}">编辑</button>` : "内置"}</td></tr>`).join("")}</tbody></table>`;
}
$("manageMetrics").onclick = () => { renderMetricDefinitions(); $("metricsDialog").showModal(); };
$("closeMetricsDialog").onclick = () => $("metricsDialog").close();
$("metricDefinitionsList").onclick = event => {
  const id = event.target.dataset.editMetric; if (!id) return;
  const definition = metricDefinition(id); editingMetricId = id;
  $("metricDefinitionName").value = definition.name; $("metricDefinitionUnit").value = definition.unit;
  $("metricDefinitionDirection").value = String(definition.direction); $("metricDefinitionRole").value = definition.role;
};
$("cancelMetricEdit").onclick = () => { editingMetricId = ""; $("metricDefinitionForm").reset(); };
$("metricDefinitionRole").onchange = () => { if ($("metricDefinitionRole").value === "cost") $("metricDefinitionDirection").value = "-1"; };
$("metricDefinitionForm").onsubmit = event => {
  event.preventDefault();
  const definition = { ...(editingMetricId ? metricDefinition(editingMetricId) : {}), id: editingMetricId || `m_${crypto.randomUUID()}`, name: $("metricDefinitionName").value.trim(), unit: $("metricDefinitionUnit").value.trim(), direction: Number($("metricDefinitionDirection").value), role: $("metricDefinitionRole").value };
  try {
    const list = [...(currentExperiment().metricDefinitions || []).filter(d => d.id !== definition.id), definition];
    currentExperiment().metricDefinitions = MetricSchema.validate(list);
    saveActiveExperiment(); rerenderAll(); renderMetricDefinitions();
    $("metricDefinitionStatus").textContent = "指标已保存。单位标签不会换算历史数值；已保存线索会核验指标定义是否变化。";
    $("cancelMetricEdit").click();
  } catch (error) { $("metricDefinitionStatus").textContent = error.message; }
};
function importMetricRow(definition, column = "", enabled = false) {
  const headers = pendingImport.table.headers;
  return `<div class="custom-metric-row" data-metric-id="${definition.id}">
    <input type="checkbox" data-property="enabled" aria-label="启用此指标" ${enabled ? "checked" : ""} />
    <select data-property="column" aria-label="指标源列"><option value="">选择列</option>${headers.map(h => `<option value="${escapeHtml(h)}" ${h === column ? "selected" : ""}>${escapeHtml(h)}</option>`).join("")}</select>
    <input data-property="name" aria-label="指标名称" value="${escapeHtml(definition.name)}" placeholder="指标名称" maxlength="60" />
    <input data-property="unit" aria-label="指标单位" value="${escapeHtml(definition.unit)}" placeholder="单位（可空）" maxlength="24" />
    <select data-property="direction" aria-label="指标方向"><option value="1" ${definition.direction === 1 ? "selected" : ""}>越大越好 ↑</option><option value="-1" ${definition.direction === -1 ? "selected" : ""}>越小越好 ↓</option></select>
    <select data-property="role" aria-label="指标用途"><option value="performance" ${definition.role === "performance" ? "selected" : ""}>性能指标</option><option value="cost" ${definition.role === "cost" ? "selected" : ""}>成本指标</option></select>
    <label class="check-label"><input type="checkbox" data-property="fraction" /> 0–1 转 %</label>
  </div>`;
}
function prepareCustomMetricMapping(table, mapping) {
  const existing = currentExperiment().metricDefinitions || [], claimed = new Set(Object.values(mapping).filter(Boolean));
  const rows = existing.map(d => {
    const column = table.headers.find(h => !claimed.has(h) && ([d.name, d.id, ...(d.aliases || [])].some(alias => alias.toLowerCase() === h.toLowerCase()))) || "";
    if (column) claimed.add(column);
    return importMetricRow(d, column, !!column);
  });
  for (const header of table.headers.filter(h => !claimed.has(h))) {
    const values = table.rows.map(row => row[header]).filter(v => v !== null && v !== undefined && String(v).trim() !== "");
    if (!values.length || !values.every(v => Number.isFinite(Number(String(v).trim().replace(/%$/, ""))))) continue;
    const definition = { id: `m_${crypto.randomUUID()}`, name: header, unit: values.some(v => String(v).trim().endsWith("%")) ? "%" : "", direction: 1, role: "performance" };
    rows.push(importMetricRow(definition, header));
  }
  $("customMetricMapping").innerHTML = rows.join("") || '<p class="help-text no-custom-metrics">未发现额外数值列。可手动添加映射。</p>';
}
function importCustomMetrics() {
  return [...$("customMetricMapping").querySelectorAll(".custom-metric-row")].filter(row => row.querySelector('[data-property="enabled"]').checked).map(row => {
    const get = property => row.querySelector(`[data-property="${property}"]`);
    if (!get("column").value) throw new Error("启用的自定义指标需要选择源列。");
    if (get("fraction").checked && get("unit").value.trim() !== "%") throw new Error("0–1 转百分数只适用于单位为 % 的指标。");
    return { id: row.dataset.metricId, aliases: metricDefinition(row.dataset.metricId)?.aliases || [], name: get("name").value.trim(), unit: get("unit").value.trim(), direction: Number(get("direction").value), role: get("role").value, column: get("column").value, fraction: get("fraction").checked };
  });
}
$("customMetricMapping").onchange = event => {
  if (event.target.dataset.property === "role" && event.target.value === "cost") event.target.closest(".custom-metric-row").querySelector('[data-property="direction"]').value = "-1";
  updatePreview();
};
$("customMetricMapping").oninput = updatePreview;
$("addImportMetric").onclick = () => {
  if (!pendingImport?.table) return;
  $("customMetricMapping").querySelector(".no-custom-metrics")?.remove();
  $("customMetricMapping").insertAdjacentHTML("beforeend", importMetricRow({ id: `m_${crypto.randomUUID()}`, name: "", unit: "", direction: 1, role: "performance" }, "", true));
  updatePreview();
};
$("exportRuns").onclick = () => {
  const records = getVisibleRuns(), definitions = metricDefinitions();
  const base = Object.keys(ExperimentData.fields).filter(key => !MetricSchema.defaults.some(d => d.id === key));
  const extra = [...new Set(records.flatMap(r => Object.keys(r.extraFields || {})))].filter(key => !base.includes(key) && !definitions.some(d => d.name === key || d.id === key));
  const headers = [...base, ...definitions.map(d => d.name), ...extra];
  const quote = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const csv = '\uFEFF' + [headers, ...records.map(r => [...base.map(key => r[key] ?? ""), ...definitions.map(d => metricValue(r, d.id) ?? ""), ...extra.map(key => typeof r.extraFields?.[key] === "object" ? JSON.stringify(r.extraFields[key]) : r.extraFields?.[key] ?? "")])].map(row => row.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = `${getProject().experimentName || "实验"}-数据.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};
renderMetricControls();
