"use strict";

let discoveryResult = null;
let discoveryScope = [];
let discoverySelection = "";
let discoveryTab = "new";
let discoveryProjectId = "";
let verificationFindingId = "";
const discoveryAgentCache = new Map();
const discoveryLabels = { ablation: "消融反常", efficiency: "性能与效率", stability: "种子稳定性" };
const discoveryNumber = value => typeof value === "number" && Number.isFinite(value) ? Number(value.toFixed(3)) : "—";
function discoveryCacheKey(finding, experimentId = activeExperimentId) { return `${experimentId}:${finding.id}:${finding.signature}:${JSON.stringify([finding.metricDefinition, finding.costDefinition])}`; }
function discoveryNotebook() { return currentExperiment().researchNotebook ||= []; }
function discoverySettings() {
  return { metric: $("discoveryMetric").value, cost: $("discoveryCost").value,
    delta: Number($("discoveryDelta").value), tolerance: Number($("discoveryTolerance").value), variability: Number($("discoveryVariability").value) };
}
function discoveryState(finding) {
  if ([finding.metricDefinition, finding.costDefinition].filter(Boolean).some(d => { const current = metricDefinition(d.id); return !current || MetricSchema.snapshot(current) !== MetricSchema.snapshot(d); })) return "指标定义已变化 · 保存的证据快照";
  const matches = finding.refs.map(ref => runs.find(run => DiscoveryEngine.ref(run) === ref));
  if (matches.some(run => !run) || DiscoveryEngine.signature(matches) !== finding.signature || (finding.evidence.some(r => !r.dataset) && (getProject().dataset || "") !== finding.datasetDefault)) return "原始数据已变化 · 保存的证据快照";
  return "原始证据仍有效 · 探索性线索";
}
function discoveryItems() {
  const items = discoveryTab === "saved" ? discoveryNotebook().map(item => ({ ...item.finding, notebook: item })) : discoveryResult.findings;
  return items.filter(item => $("discoveryKind").value === "all" || item.kind === $("discoveryKind").value);
}
function selectedDiscovery() { return discoveryItems().find(item => item.id === discoverySelection); }
function renderDiscovery() {
  if (typeof DiscoveryEngine === "undefined") return;
  const switched = discoveryProjectId !== activeExperimentId;
  if (switched) {
    discoveryProjectId = activeExperimentId; discoverySelection = ""; discoveryTab = "new";
    $("discoverySearch").value = "";
  }
  const definitions = metricDefinitions(), previousMetric = $("discoveryMetric").value, previousCost = $("discoveryCost").value;
  $("discoveryMetric").innerHTML = metricChoices(definitions.filter(d => d.role === "performance"));
  $("discoveryCost").innerHTML = metricChoices(definitions.filter(d => d.role === "cost"));
  $("discoveryMetric").value = metricDefinition(previousMetric)?.role === "performance" ? previousMetric : "accuracy";
  $("discoveryCost").value = metricDefinition(previousCost)?.role === "cost" ? previousCost : "params";
  if (switched) { $("discoveryMetric").value = definitions.find(d => d.role === "performance" && runs.some(r => Number.isFinite(metricValue(r, d.id))))?.id || "accuracy"; setDiscoveryMetricDefaults(); }
  const version = switched ? "all" : $("discoveryVersion").value;
  $("discoveryVersion").innerHTML = versionOptions("全部版本（跨版本线索需核验）", "all");
  $("discoveryVersion").value = versionsFor().some(v => v.id === version) ? version : "all";
  const group = switched ? "all" : $("discoveryGroup").value;
  $("discoveryGroup").innerHTML = categoryOptions("全部类型", "all");
  $("discoveryGroup").value = categoriesFor().some(c => c.id === group) ? group : "all";
  const dataset = switched ? "" : $("discoveryDataset").value;
  const datasets = [...new Set(runs.map(r => r.dataset || getProject().dataset || "未填写"))];
  $("discoveryDataset").innerHTML = `<option value="">全部数据集</option>` + datasets.map(d => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  $("discoveryDataset").value = datasets.includes(dataset) ? dataset : "";
  const search = $("discoverySearch").value.trim().toLowerCase();
  discoveryScope = runs.filter(r => ($("discoveryVersion").value === "all" || r.version_id === $("discoveryVersion").value) && ($("discoveryGroup").value === "all" || groupIncludes($("discoveryGroup").value, r.group)) &&
    (!$("discoveryDataset").value || (r.dataset || getProject().dataset || "未填写") === $("discoveryDataset").value) &&
    `${r.experiment} ${r.model} ${r.variant || ""}`.toLowerCase().includes(search));
  let attached = 0;
  if ($("includeBaselines").checked) {
    const baseIds = new Set(discoveryScope.filter(r => r.baseline_id).map(r => JSON.stringify([r.baseline_version_id || r.version_id || "", r.baseline_id])));
    for (const r of runs) if (baseIds.has(JSON.stringify([r.version_id || "", r.id])) && !discoveryScope.includes(r)) { discoveryScope.push(r); attached++; }
  }
  const settings = discoverySettings();
  discoveryResult = DiscoveryEngine.analyze(discoveryScope, getProject(), settings);
  $("discoverySummary").textContent = `${discoveryScope.length} 条记录${attached ? `（含 ${attached} 条指定对照）` : ""} · ${discoveryResult.findings.length} 条探索性发现${currentExperiment().isDemo ? " · 模拟数据" : ""}`;
  const coverage = `已检查：${discoveryResult.counts.ablation} 组消融对照、${discoveryResult.counts.efficiency} 组成本比较、${discoveryResult.counts.stability} 个多种子分组。`;
  $("discoveryWarnings").textContent = [coverage, ...discoveryResult.warnings, "规则阈值用于筛选研究线索，未进行显著性检验；候选解释需要新实验验证。"].join(" ");
  $("showNewFindings").classList.toggle("active", discoveryTab === "new");
  $("showSavedFindings").classList.toggle("active", discoveryTab === "saved");
  $("showSavedFindings").textContent = `研究线索 (${discoveryNotebook().length})`;
  const items = discoveryItems();
  if (!items.some(item => item.id === discoverySelection)) discoverySelection = items[0]?.id || "";
  const gaps = !runs.length ? "当前还没有记录，请先导入表格。" : `${runs.length} 条记录中，${runs.filter(r => r.baseline_id).length} 条有对照 ID，${runs.filter(r => r.split).length} 条有数据划分，${runs.filter(r => Number.isFinite(r.params) || Number.isFinite(r.latency)).length} 条有成本指标。`;
  $("discoveryCards").innerHTML = items.slice(0, 50).map(item => {
    const stored = discoveryNotebook().find(note => note.finding.id === item.id);
    const verification = stored?.verification;
    const review = verification ? VerificationWorkflow.evaluate(stored, runs, getProject()) : null;
    return `<article class="discovery-card ${item.id === discoverySelection ? "selected" : ""}" data-finding="${escapeHtml(item.id)}" tabindex="0" aria-label="查看${escapeHtml(item.title)}的证据">
      <span class="discovery-kind">${discoveryLabels[item.kind]} · ${item.notebook ? escapeHtml(discoveryState(item)) : "探索性发现"}</span>
      <h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.observation)}</p>
      ${review ? `<span class="verification-status verification-${review.state}">${escapeHtml(review.label)}</span>` : ""}
      <div class="discovery-card-actions"><button class="text-button discovery-card-primary" data-discovery-action="plan" data-finding="${escapeHtml(item.id)}">${verification ? "查看验证任务" : "建立验证任务"}</button>
      <details class="discovery-card-more"><summary>更多</summary><div class="discovery-card-menu"><button type="button" data-discovery-action="save" data-finding="${escapeHtml(item.id)}">${stored ? "更新保存" : "保存线索"}</button>${verification ? `<button type="button" data-discovery-action="import-validation" data-finding="${escapeHtml(item.id)}">导入本轮结果</button>${currentExperiment().isDemo && review?.state === "empty" ? `<button type="button" data-discovery-action="demo-validation" data-finding="${escapeHtml(item.id)}">填入模拟验证结果</button>` : ""}` : ""}</div></details></div>
      ${item.notebook?.planned ? `<details class="discovery-plan"><summary>${verification ? escapeHtml(verification.name) : "验证计划"}</summary><p>${escapeHtml(verification?.steps || item.plan)}</p>${review ? `<p>${escapeHtml(review.detail)}</p><small>新证据：${review.refs.length ? escapeHtml(review.refs.join("、")) : "尚无"}</small>` : ""}</details>` : ""}
    </article>`;
  }).join("") || `<div class="panel discovery-empty"><h3>${discoveryTab === "saved" ? "尚未保存研究线索" : "当前范围未触发发现规则"}</h3><p>${discoveryTab === "saved" ? "在自动发现中保存现象，或加入验证计划。" : gaps + " 先补齐对照关系与配置，再重新分析。"}</p><button class="text-button" data-discovery-action="${runs.length ? "metadata" : "manage"}">${runs.length ? "补充实验设置" : "前往实验管理"}</button></div>`;
  if (items.length > 50) $("discoveryCards").insertAdjacentHTML("beforeend", '<p class="help-text">当前展示前 50 条，请按方向或范围继续筛选。</p>');
  renderDiscoveryEvidence();
}
function renderDiscoveryEvidence() {
  const finding = selectedDiscovery();
  const rows = finding ? finding.evidence : discoveryScope.slice(0, 8);
  $("discoveryEvidenceTitle").textContent = finding ? finding.title : "原始记录预览";
  $("discoveryEvidenceNote").textContent = finding ? `${finding.evidence.length} 条参与计算的记录 · ${discoveryState(finding)} · 点击记录 ID 查看完整配置` : "以下预览前 8 条。点击记录 ID 查看完整配置；补齐对照关系和配置有助于核验现象。";
  const metric = finding?.metric || $("discoveryMetric").value, cost = finding?.cost || $("discoveryCost").value;
  const definitions = [...metricDefinitions(), ...[finding?.metricDefinition, finding?.costDefinition].filter(d => d && !metricDefinition(d.id))]
    .map(d => [finding?.metricDefinition, finding?.costDefinition].find(s => s?.id === d.id) || d);
  const primary = definitions.find(d => d.id === metric), secondary = definitions.find(d => d.id === cost);
  const keyColumns = [primary?.id, secondary?.id !== primary?.id && rows.some(r => Number.isFinite(metricValue(r, cost))) ? secondary?.id : ""].filter(Boolean);
  const columns = ["id", ...keyColumns, "model", "experiment", "seed", "version_id"];
  const label = c => { const d = definitions.find(d => d.id === c); return d ? `${d.name}${d.unit ? ` (${d.unit})` : ""}` : c.startsWith("extra:") ? c.slice(6) : fieldNames[c] || c; };
  const cell = (r, c) => { const d = definitions.find(d => d.id === c); if (d) return MetricSchema.format(metricValue(r, c), d); if (c.startsWith("extra:")) { const extra = r.extraFields?.[c.slice(6)]; return typeof extra === "object" ? JSON.stringify(extra) : extra ?? "—"; } return c.endsWith("version_id") && r[c] ? versionPath(r[c]) : typeof r[c] === "number" ? discoveryNumber(r[c]) : r[c] || (c === "dataset" ? getProject().dataset : "—"); };
  const widths = columns.map((_, index) => index === 0 ? 168 : index <= keyColumns.length ? 116 : 150);
  const pin = index => index <= keyColumns.length ? ` class="discovery-pinned" style="--pin-left:${widths.slice(0,index).reduce((sum,width) => sum + width,0)}px;--pin-width:${widths[index]}px"` : "";
  $("discoveryEvidence").innerHTML = `<table class="discovery-evidence-table"><colgroup>${widths.map((width,index) => index <= keyColumns.length ? `<col style="width:${width}px">` : "<col>").join("")}</colgroup><thead><tr>${columns.map((c,index) => `<th${pin(index)} title="${escapeHtml(label(c))}">${escapeHtml(label(c))}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${columns.map((c,index) => `<td${pin(index)} title="${escapeHtml(cell(r,c))}">${c === "id" ? `<button type="button" class="run-detail-link" data-discovery-run="${escapeHtml(DiscoveryEngine.ref(r))}">${escapeHtml(cell(r,c))}</button>` : escapeHtml(cell(r,c))}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${columns.length}">暂无实验记录。可先导入表格，或查看独立的模拟示例。</td></tr>`}</tbody></table>`;
  if (!finding) $("discoveryExplanation").innerHTML = "";
  else {
    const cached = discoveryAgentCache.get(discoveryCacheKey(finding));
    $("discoveryExplanation").innerHTML = `
      <div class="discovery-review-grid">
        <section class="discovery-review-card">
          <span class="discovery-review-index">01 / 证据</span>
          <h3>证据边界</h3>
          <ul>${finding.limits.map(text => `<li>${escapeHtml(text)}</li>`).join("")}</ul>
        </section>
        <section class="discovery-review-card">
          <span class="discovery-review-index">02 / 假设</span>
          <h3>候选解释</h3>
          <p>${escapeHtml(finding.hypothesis)}</p>
        </section>
        <section class="discovery-review-card discovery-review-plan">
          <span class="discovery-review-index">03 / 验证</span>
          <h3>下一步实验</h3>
          <p>${escapeHtml(finding.plan)}</p>
        </section>
      </div>
      <section class="discovery-agent-section">
        <div class="discovery-agent-header">
          <div><span class="discovery-review-index">RESEARCH NOTE</span><h3>深入解读</h3></div>
          <div class="discovery-agent-actions"><button id="focusDiscovery" class="secondary-button">带证据进入实验洞察</button><button id="explainDiscovery" class="secondary-button">让 Agent 深入解读</button></div>
        </div>
        <p class="help-text">仅使用当前线索的证据记录与计算结果；解释不会更改原始数据。</p>
        <div id="discoveryAgentOutput" class="discovery-agent-output${cached ? " has-result" : ""}" role="status">${cached ? DiscoveryMarkdown.render(cached) : '<p class="discovery-agent-empty">点击按钮，获取对现象的不同解释与验证建议。</p>'}</div>
      </section>`;
    $("explainDiscovery").onclick = explainDiscovery;
    $("focusDiscovery").onclick = () => {
      window.insightFindingFocus = { experimentId: activeExperimentId, finding: structuredClone(finding), previousQuestion: window.insightFindingFocus?.previousQuestion ?? document.getElementById("agentQuestion").value };
      document.getElementById("agentQuestion").value = `请围绕「${finding.title}」分析现象、至少两种竞争解释和下一步验证实验。明确引用记录 ID，并说明哪些结论尚不能写入论文。`;
      if (typeof renderInsightFocus === "function") renderInsightFocus();
      switchView("insight");
    };
  }
  renderDiscoveryPlot(finding);
}
function renderDiscoveryPlot(finding) {
  const settings = finding || discoverySettings();
  const metric = settings.metric, cost = settings.cost;
  const definition = finding?.metricDefinition || metricDefinition(metric), costDefinition = finding?.costDefinition || metricDefinition(cost);
  const source = finding ? finding.evidence : discoveryScope;
  const points = source.filter(r => Number.isFinite(metricValue(r, metric)));
  const scatter = finding?.kind !== "stability" && points.some(r => Number.isFinite(metricValue(r, cost)) && metricValue(r, cost) > 0);
  const usable = (scatter ? points.filter(r => Number.isFinite(metricValue(r, cost)) && metricValue(r, cost) > 0) : points).slice(0, 100);
  $("discoveryPlotCaption").textContent = scatter ? `${costDefinition.name} 与 ${definition.name} · ${usable.length} 条证据点` : `${definition.name} 按记录展示 · ${usable.length} 条`;
  if (!usable.length) { $("discoveryPlot").innerHTML = '<p class="help-text">当前范围缺少有效指标，暂无法绘图。</p>'; return; }
  const ys = usable.map(r => metricValue(r, metric));
  const min = Math.min(...ys), max = Math.max(...ys), padding = Math.max((max - min) * .15, definition.unit === "%" ? .5 : .01);
  const low = min - padding, high = max + padding;
  const maxCost = Math.max(...usable.map(r => metricValue(r, cost) || 0), 1) * 1.1;
  const y = value => 220 - (value - low) / (high - low) * 170;
  let svg = '<svg viewBox="0 0 620 280" role="img" aria-label="参与计算的实验指标图"><path d="M60 30 V225 H595" fill="none" stroke="#a3a3a3" />';
  for (let i = 0; i <= 4; i++) { const value = low + (high - low) * i / 4; svg += `<path d="M60 ${y(value)} H595" stroke="#e9e5dd"/><text x="51" y="${y(value) + 4}" text-anchor="end">${discoveryNumber(value)}</text>`; }
  if (scatter) for (let i = 0; i <= 4; i++) { const x = 65 + i / 4 * 515; svg += `<text x="${x}" y="246" text-anchor="middle">${discoveryNumber(maxCost * i / 4)}</text>`; }
  usable.forEach((r, i) => {
    const x = scatter ? 65 + metricValue(r, cost) / maxCost * 515 : 80 + (usable.length > 1 ? i / (usable.length - 1) * 490 : 235);
    const label = finding?.kind === "stability" ? `seed ${r.seed}` : r.model;
    svg += `<circle cx="${x}" cy="${y(metricValue(r, metric))}" r="7" fill="${i % 2 ? "#b88746" : "#287f78"}"><title>${escapeHtml(`${r.id || r.experiment}: ${definition.name}=${MetricSchema.format(metricValue(r, metric), definition)}, ${costDefinition.name}=${MetricSchema.format(metricValue(r, cost), costDefinition)}`)}</title></circle><text x="${x}" y="${scatter ? y(metricValue(r, metric)) - 13 : 246}" text-anchor="middle">${escapeHtml(label.length > 18 ? label.slice(0, 18) + "…" : label)}</text>`;
  });
  svg += `<text x="62" y="19">${escapeHtml(definition.name)}${definition.unit ? ` (${escapeHtml(definition.unit)})` : ""} ${definition.direction === -1 ? "↓" : "↑"}</text><text x="595" y="273" text-anchor="end">${scatter ? `${escapeHtml(costDefinition.name)} ${escapeHtml(costDefinition.unit)} →` : "记录 →（纵轴按数据范围缩放）"}</text></svg>`;
  $("discoveryPlot").innerHTML = svg;
}
function saveDiscovery(finding) {
  const notebook = discoveryNotebook();
  let entry = notebook.find(item => item.finding.id === finding.id);
  if (!entry) { entry = { finding: structuredClone(finding), createdAt: new Date().toISOString(), planned: false, completed: false }; notebook.push(entry); }
  else if (discoveryTab === "new" && !entry.verification) { entry.finding = structuredClone(finding); entry.updatedAt = new Date().toISOString(); }
  persistWorkspace();
}
function openVerification(finding) {
  const existing = discoveryNotebook().find(note => note.finding.id === finding.id);
  if (existing?.verification) { discoveryTab = "saved"; renderDiscovery(); return; }
  verificationFindingId = finding.id;
  $("verificationSource").textContent = `${finding.title} · ${finding.evidence.length} 条原始证据 · ${finding.metricDefinition?.name || finding.metric}`;
  $("verificationName").value = `验证：${finding.title}`.slice(0, 60);
  $("verificationHypothesis").value = finding.hypothesis;
  $("verificationSteps").value = finding.plan;
  $("verificationStatus").textContent = "";
  $("verificationDialog").showModal();
}
$("closeVerification").onclick = () => $("verificationDialog").close();
$("verificationForm").onsubmit = event => {
  event.preventDefault();
  const finding = discoveryItems().find(item => item.id === verificationFindingId);
  const name = $("verificationName").value.trim(), hypothesis = $("verificationHypothesis").value.trim(), steps = $("verificationSteps").value.trim();
  if (!finding || !name || !hypothesis || !steps || name.includes("/")) { $("verificationStatus").textContent = "请填写名称、解释和实验设计；版本名称不能包含 /。"; return; }
  const versions = versionsFor();
  const sourceVersion = finding.evidence.at(-1)?.version_id || versions[0].id;
  const parent = versionPath(sourceVersion).split(" / ").length < 12 ? sourceVersion : "";
  if (versions.some(v => v.name === name && v.parent === parent)) { $("verificationStatus").textContent = "同一分支已有同名版本，请换一个名称。"; return; }
  const entry = discoveryNotebook().find(note => note.finding.id === finding.id) || { finding: structuredClone(finding), createdAt: new Date().toISOString(), planned: false };
  if (!discoveryNotebook().includes(entry)) discoveryNotebook().push(entry);
  const snapshot = { ...finding }; delete snapshot.notebook;
  entry.finding = structuredClone(snapshot);
  const id = `version-${crypto.randomUUID()}`;
  versions.push({ id, name, parent, goal: hypothesis, changes: steps, conclusion: "", status: "待验证" });
  entry.planned = true; entry.completed = false;
  entry.verification = { versionId: id, name, hypothesis, steps, createdAt: new Date().toISOString(), sourceRefs: [...finding.refs], sourceSignature: finding.signature };
  persistWorkspace();
  $("verificationDialog").close(); discoveryTab = "saved"; discoverySelection = finding.id; renderDiscovery();
};
$("discoveryCards").onclick = event => {
  const button = event.target.closest("[data-discovery-action]");
  if (!button) {
    if (event.target.closest("details,button,a")) return;
    const card = event.target.closest(".discovery-card[data-finding]");
    if (card) { discoverySelection = card.dataset.finding; renderDiscovery(); }
    return;
  }
  if (button.dataset.discoveryAction === "metadata") { openDiscoveryRecord(); return; }
  if (button.dataset.discoveryAction === "manage") { switchView("runs"); return; }
  const item = discoveryItems().find(f => f.id === button.dataset.finding); if (!item) return;
  discoverySelection = item.id;
  if (button.dataset.discoveryAction === "save") saveDiscovery(item);
  if (button.dataset.discoveryAction === "plan") { openVerification(item); return; }
  if (button.dataset.discoveryAction === "import-validation") {
    const version = discoveryNotebook().find(note => note.finding.id === item.id)?.verification?.versionId;
    if (version) { activeVersion = version; switchView("runs"); rerenderAll(); openImport(); }
    return;
  }
  if (button.dataset.discoveryAction === "demo-validation") { addDemoValidation(item); return; }
  renderDiscovery();
};
$("discoveryCards").onkeydown = event => {
  if (event.target?.matches(".discovery-card[data-finding]") && ["Enter", " "].includes(event.key)) {
    event.preventDefault();
    discoverySelection = event.target.dataset.finding;
    renderDiscovery();
    [...$("discoveryCards").querySelectorAll(".discovery-card")].find(card => card.dataset.finding === discoverySelection)?.focus();
  }
};
$("discoveryEvidence").onclick = event => {
  const button = event.target.closest("[data-discovery-run]");
  if (!button) return;
  const run = runs.find(item => DiscoveryEngine.ref(item) === button.dataset.discoveryRun);
  if (!run) { $("discoveryEvidenceNote").textContent = "原始记录已变化，请重新分析后查看详情。"; return; }
  if (!run.uid) { run.uid = crypto.randomUUID(); saveActiveExperiment(); }
  window.openRunDetail?.(run.uid);
};
function addDemoValidation(finding) {
  const entry = discoveryNotebook().find(note => note.finding.id === finding.id), versionId = entry?.verification?.versionId;
  if (!currentExperiment().isDemo || !versionId || runs.some(run => run.version_id === versionId)) return;
  const source = finding.evidence;
  if (finding.kind === "stability") {
    for (const [index, seed] of [101, 102, 103].entries()) runs.push({ ...structuredClone(source[0]), uid: crypto.randomUUID(), id: `verify-${index}-${crypto.randomUUID().slice(0, 6)}`, version_id: versionId, seed: String(seed), [finding.metric]: 91 + index * .05, note: "模拟验证结果，仅用于演示" });
  } else {
    for (const [index, seed] of [101, 102, 103].entries()) for (const [side, sourceRun] of source.entries()) runs.push({ ...structuredClone(sourceRun), uid: crypto.randomUUID(), id: `verify-${side}-${index}-${crypto.randomUUID().slice(0, 6)}`, version_id: versionId, baseline_id: "", baseline_version_id: "", seed: String(seed), [finding.metric]: Number(sourceRun[finding.metric] || 0) + index * .03, note: "模拟验证结果，仅用于演示" });
  }
  refreshRecords(); renderDiscovery();
}
async function explainDiscovery() {
  const finding = selectedDiscovery(); if (!finding) return;
  const experimentId = activeExperimentId;
  const button = $("explainDiscovery"), output = $("discoveryAgentOutput");
  const originalLabel = button.textContent;
  button.disabled = true; button.setAttribute("aria-busy", "true"); button.textContent = "正在解读…";
  output.textContent = "正在基于这组证据提出解释与验证建议，通常需要几十秒…";
  try {
    const response = await fetch("/api/insight", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      experimentId: activeExperimentId, project: { ...getProject(), dataset: finding.datasetDefault, metricDefinitions: [...(currentExperiment().metricDefinitions || []).filter(d => ![finding.metric, finding.cost].includes(d.id)), ...[finding.metricDefinition, finding.costDefinition].filter(d => d?.id.startsWith("m_"))] }, runs: finding.evidence, agentMode: "discovery", agentLabel: "实验发现解读 Agent",
      discoveryId: finding.id, discoverySettings: { metric: finding.metric, cost: finding.cost, delta: finding.settings.threshold, tolerance: finding.settings.tolerance, variability: finding.settings.variability },
    }) });
    const data = await response.json(); if (!response.ok) throw new Error(data.error || "Agent 解读失败。");
    if (typeof data.text !== "string" || !data.text.trim()) throw new Error("Agent 未返回有效文本。");
    discoveryAgentCache.set(discoveryCacheKey(finding, experimentId), data.text);
    if (activeExperimentId === experimentId && selectedDiscovery()?.signature === finding.signature) {
      output.classList.add("has-result");
      output.innerHTML = DiscoveryMarkdown.render(data.text);
    }
  } catch (error) { if (activeExperimentId === experimentId) output.textContent = `Agent 解读未完成：${error.message}。上方本地计算结果仍可查看。`; }
  finally { button.disabled = false; button.removeAttribute("aria-busy"); button.textContent = originalLabel; }
}
$("refreshDiscovery").onclick = renderDiscovery;
$("showNewFindings").onclick = () => { discoveryTab = "new"; renderDiscovery(); };
$("showSavedFindings").onclick = () => { discoveryTab = "saved"; renderDiscovery(); };
for (const id of ["discoveryGroup", "discoveryVersion", "discoveryDataset", "includeBaselines", "discoveryDelta", "discoveryTolerance", "discoveryVariability", "discoveryCost", "discoveryKind"]) $(id).onchange = renderDiscovery;
$("discoverySearch").oninput = renderDiscovery;
function setDiscoveryMetricDefaults() {
  const definition = metricDefinition($("discoveryMetric").value), percent = definition.unit === "%";
  $("discoveryDelta").value = percent ? .5 : .02; $("discoveryTolerance").value = percent ? .3 : .01; $("discoveryVariability").value = percent ? 1 : .05;
  for (const id of ["discoveryDelta", "discoveryTolerance", "discoveryVariability"]) $(id).step = percent ? .1 : .01;
  $("discoveryUnits").textContent = `${definition.name} ${definition.direction === 1 ? "越大越好" : "越小越好"}，阈值单位为${percent ? "百分点" : definition.unit || "指标原始单位"}；稳定性至少需要 3 个不同 seed。`;
}
$("discoveryMetric").onchange = () => { setDiscoveryMetricDefaults(); renderDiscovery(); };

const discoveryRecordFields = ["id", "version_id", "dataset", "split", "config_id", "baseline_id", "baseline_version_id", "variant", "lr", "batch", "seed", "hardware", "params", "latency", "flops", "code_ref", "data_ref", "eval_ref", "command", "log_url"];
function openDiscoveryRecord() {
  if (!runs.length) { $("discoveryWarnings").textContent = "当前实验没有记录，请先到实验管理导入表格，或点击查看示例。"; return; }
  $("discoveryRecordSelect").innerHTML = runs.map((r, i) => `<option value="${i}">${escapeHtml(versionPath(r.version_id))} · ${escapeHtml(r.experiment)} · ${escapeHtml(r.id || "未设置 ID")}</option>`).join("");
  fillDiscoveryRecord(); $("discoveryRecordDialog").showModal();
}
function fillDiscoveryRecord() {
  const run = runs[Number($("discoveryRecordSelect").value)];
  $("discoveryRecordFields").innerHTML = discoveryRecordFields.map(field => field.endsWith("version_id") ? `<label><span>${escapeHtml(fieldNames[field])}</span><select name="${field}">${versionOptions(field === "baseline_version_id" ? "与本记录同版本" : "选择验证版本")}</select></label>` : `<label><span>${escapeHtml(fieldNames[field] || field)}</span><input name="${field}" value="${escapeHtml(run[field] ?? (field === "dataset" ? getProject().dataset : ""))}" ${field === "id" ? "required" : ""} placeholder="${field === "config_id" ? "相同训练设置使用同一 ID，不含模型与 seed" : field === "baseline_id" ? "填写基线记录的 ID，并指定对照版本" : field === "variant" ? "例如：去除门控模块" : "未填写"}" /></label>`).join("");
  for (const field of ["version_id", "baseline_version_id"]) $("discoveryRecordFields").querySelector(`[name="${field}"]`).value = run[field] || "";
  $("discoveryRecordStatus").textContent = "配置 ID 用于标记训练设置；split 应明确训练/验证/测试划分版本。成本指标须使用统一单位。";
}
$("editDiscoveryRecord").onclick = openDiscoveryRecord;
$("closeDiscoveryRecord").onclick = () => $("discoveryRecordDialog").close();
$("discoveryRecordSelect").onchange = fillDiscoveryRecord;
$("discoveryRecordForm").onsubmit = event => {
  event.preventDefault();
  const index = Number($("discoveryRecordSelect").value), previous = runs[index];
  const values = Object.fromEntries(new FormData(event.target));
  for (const key of Object.keys(values)) values[key] = values[key].trim();
  if (!values.version_id || !values.id || runs.some((r, i) => i !== index && r.id === values.id && r.version_id === values.version_id)) { $("discoveryRecordStatus").textContent = "请选择版本，记录 ID 在同一版本中必须唯一。"; return; }
  if (values.baseline_id && !runs.some((r, i) => i !== index && r.id === values.baseline_id && r.version_id === (values.baseline_version_id || values.version_id))) { $("discoveryRecordStatus").textContent = "对照 ID 必须指向所选对照版本中的另一条记录。"; return; }
  for (const key of ["params", "latency", "flops"]) {
    if (values[key] !== "" && (!Number.isFinite(Number(values[key])) || Number(values[key]) < 0)) { $("discoveryRecordStatus").textContent = `${fieldNames[key]} 应为非负数字。`; return; }
    values[key] = values[key] === "" ? null : Number(values[key]);
  }
  runs[index] = { ...previous, ...values };
  if (previous.id && (values.id !== previous.id || values.version_id !== previous.version_id)) runs.forEach((r, i) => { if (i !== index && r.baseline_id === previous.id && (r.baseline_version_id || r.version_id) === previous.version_id) { r.baseline_id = values.id; r.baseline_version_id = values.version_id === r.version_id ? "" : values.version_id; } });
  refreshRecords(); $("discoveryRecordDialog").close();
};
$("discoveryDemo").onclick = () => {
  let demo = experiments.find(e => e.isDemo && e.id === "exp-discovery-demo");
  if (!demo) {
    const base = { dataset: "模拟分类数据集", split: "split-v1", config_id: "train-v1", lr: "0.001", batch: "32", hardware: "同一模拟设备", f1: null, loss: null, flops: null, note: "仅用于演示的模拟数据" };
    const demoRuns = [];
    for (const [i, seed] of [42, 43, 44].entries()) {
      demoRuns.push({ ...base, id: `full-${seed}`, experiment: "完整模型", model: "Fusion-Full", variant: "完整模型", group: "main", seed: String(seed), accuracy: [91, 90.8, 91.2][i], params: 20, latency: 15 });
      demoRuns.push({ ...base, id: `abl-${seed}`, baseline_id: `full-${seed}`, experiment: "移除门控", model: "Fusion-NoGate", variant: "去除门控模块", group: "ablation", seed: String(seed), accuracy: [93, 92.8, 93.2][i], params: 16, latency: 12 });
      demoRuns.push({ ...base, id: `lite-${seed}`, experiment: "轻量模型", model: "Fusion-Lite", variant: "轻量结构", group: "main", seed: String(seed), accuracy: [90.9, 90.7, 91.1][i], params: 8, latency: 7 });
      demoRuns.push({ ...base, id: `unstable-${seed}`, experiment: "波动方案", model: "Fusion-Unstable", variant: "高波动设置", group: "robustness", seed: String(seed), accuracy: [97, 89, 90][i], params: 22, latency: 17 });
    }
    const versions = [
      { id: "demo-v1", name: "V1 初始验证", parent: "", goal: "验证完整融合方案的表现与种子波动", changes: "建立完整模型与高波动对照", conclusion: "需要继续核验稳定性", status: "已有结果" },
      { id: "demo-v2-a", name: "V2-A 移除门控", parent: "demo-v1", goal: "门控是否在当前条件下引入冗余？", changes: "从 V1 出发去除门控模块", conclusion: "模拟结果提示提升，仍需独立重复", status: "已有结果" },
      { id: "demo-v2-b", name: "V2-B 轻量化", parent: "demo-v1", goal: "降低成本能否保留性能？", changes: "缩小融合网络规模", conclusion: "模拟数据展示性能与成本权衡", status: "已有结果" },
    ];
    demoRuns.forEach(r => { r.version_id = r.id.startsWith("abl-") ? "demo-v2-a" : r.id.startsWith("lite-") ? "demo-v2-b" : "demo-v1"; if (r.baseline_id) r.baseline_version_id = "demo-v1"; });
    demo = { id: "exp-discovery-demo", isDemo: true, versions, experimentName: "数据发现演示（模拟数据）", title: "", type: "Computer Vision", dataset: base.dataset, metrics: "Accuracy, Params, latency", owner: "Demo", idea: "模拟数据展示现象、证据与验证计划，不代表真实实验结果。", records: demoRuns.length, runs: demoRuns };
    saveActiveExperiment(); experiments.push(demo);
  }
  selectExperiment(demo.id); switchView("discovery");
};
renderDiscovery();
