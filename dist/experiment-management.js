"use strict";

let workspaceRevision = 0;
let workspaceReady = false;
let workspaceConflict = false;
let workspaceSaveQueue = Promise.resolve();
const syncJobs = new Map();
const $ = id => document.getElementById(id);
const fieldNames = { id: "记录 ID", experiment: "实验名称", group: "实验类型", model: "模型", lr: "LR", batch: "Batch", seed: "Seed", accuracy: "Accuracy", f1: "F1", loss: "Loss", params: "参数量", note: "备注" };
Object.assign(fieldNames, { dataset: "数据集", split: "数据划分", config_id: "训练配置 ID", baseline_id: "对照记录 ID", variant: "干预因素", hardware: "硬件", latency: "延迟（ms）", flops: "计算量（GFLOPs）" });
Object.assign(fieldNames, { version_id: "验证版本", baseline_version_id: "对照版本" });
Object.assign(fieldNames, { code_ref:"代码版本 / Commit", data_ref:"数据版本", eval_ref:"评估脚本", command:"运行命令", log_url:"日志链接" });
let pendingImport = null;
let importRequest = 0;
let storageWarning = "";

function defaultCategories() {
  return Object.entries(groupLabels).map(([id, name]) => ({ id, name, parent: "" }));
}
function currentExperiment() { return experiments.find(e => e.id === activeExperimentId); }
function categoriesFor(experiment = currentExperiment()) {
  if (!experiment.categories) experiment.categories = defaultCategories();
  return experiment.categories;
}
function typePath(id, categories = categoriesFor()) {
  const parts = [], seen = new Set();
  while (id && !seen.has(id)) {
    seen.add(id);
    const category = categories.find(c => c.id === id);
    if (!category) { parts.unshift(id); break; }
    parts.unshift(category.name); id = category.parent;
  }
  return parts.join(" / ");
}
function groupIncludes(parent, child, categories = categoriesFor()) {
  const seen = new Set();
  while (child && !seen.has(child)) {
    if (parent === child) return true;
    seen.add(child); child = categories.find(c => c.id === child)?.parent;
  }
  return false;
}
function orderedCategories(categories = categoriesFor(), parent = "", depth = 0) {
  return categories.filter(c => c.parent === parent).flatMap(c => [{ ...c, depth }, ...orderedCategories(categories, c.id, depth + 1)]);
}
function categoryOptions(firstLabel, firstValue = "", categories = categoriesFor()) {
  return `<option value="${firstValue}">${firstLabel}</option>` + orderedCategories(categories).map(c => `<option value="${c.id}">${escapeHtml(typePath(c.id, categories))}</option>`).join("");
}
function resolveGroup(value, categories) {
  if (categories.some(c => c.id === value)) return value;
  const names = String(value || "自定义").split(/\s*\/\s*/).filter(Boolean);
  if (names.length > 12) throw new Error("实验类型最多支持 12 级。");
  let parent = "";
  for (const name of names) {
    let category = categories.find(c => c.name === name && c.parent === parent);
    if (!category) { category = { id: `type-${crypto.randomUUID()}`, name, parent }; categories.push(category); }
    parent = category.id;
  }
  return parent || "custom";
}
function persistWorkspace() {
  if (!workspaceReady) return true;
  if (workspaceConflict) return false;
  const workspace = structuredClone({ experiments, activeExperimentId });
  workspaceSaveQueue = workspaceSaveQueue.then(async () => {
    const response = await fetch("/api/workspace", { method:"PUT", headers:{"Content-Type":"application/json"}, body:JSON.stringify({revision:workspaceRevision,workspace}) });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 409) workspaceConflict = true;
      throw new Error(data.error || "保存失败。");
    }
    workspaceRevision = data.revision;
    storageWarning = "";
  }).catch(error => { storageWarning = `保存失败：${error.message}`; $("managementStatus").textContent = storageWarning; });
  return true;
}
async function bootstrapWorkspace() {
  workspaceReady = false; workspaceConflict = false;
  if (typeof mediaProjectId !== "undefined") { mediaProjectId = ""; activeMedia = []; mediaLoadGeneration++; }
  const response = await fetch("/api/workspace");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "读取实验空间失败。");
  workspaceRevision = data.revision;
  if (data.workspace?.experiments?.length) {
    experiments = data.workspace.experiments;
    activeExperimentId = experiments.some(item => item.id === data.workspace.activeExperimentId) ? data.workspace.activeExperimentId : experiments[0].id;
  } else { experiments = [createEmptyExperiment()]; activeExperimentId = experiments[0].id; }
  runs = [...experiments.find(item => item.id === activeExperimentId).runs];
  activeGroup = "all"; setProject(experiments.find(item => item.id === activeExperimentId));
  workspaceReady = true;
  rerenderAll(); renderInsight(); generateReport();
}
function managementMessage(message) { $("managementStatus").textContent = storageWarning || message; }
function refreshRecords() {
  saveActiveExperiment(); rerenderAll(); renderInsight(); generateReport();
}
function renderManagement() {
  const experiment = currentExperiment();
  ExperimentVersions.migrate(experiment, runs);
  for (const run of runs) run.uid ||= crypto.randomUUID();
  if (typeof renderVersionManagement === "function") renderVersionManagement();
  const categories = categoriesFor(experiment);
  for (const run of runs) run.group = resolveGroup(run.group, categories);
  if (activeGroup !== "all" && !categories.some(c => c.id === activeGroup)) activeGroup = "all";
  const count = id => runs.filter(r => (typeof matchesActiveVersion !== "function" || matchesActiveVersion(r)) && (id === "all" || groupIncludes(id, r.group))).length;
  $("typeTree").innerHTML = [{ id: "all", name: "全部记录", depth: 0 }, ...orderedCategories()].map(c =>
    `<button class="type-row ${activeGroup === c.id ? "active" : ""}" data-type="${c.id}" style="padding-left:${12 + c.depth * 15}px" aria-current="${activeGroup === c.id ? "true" : "false"}"><span>${escapeHtml(c.name)}</span><small>${count(c.id)}</small></button>`).join("");
  for (const [id, label] of [["typeParent", "无（一级类型）"], ["moveType", "选择目标类型"]]) {
    const value = $(id).value;
    $(id).innerHTML = categoryOptions(label);
    if (categories.some(c => c.id === value)) $(id).value = value;
  }
  $("typeRows").innerHTML = orderedCategories().map(c =>
    `<div class="type-edit-row" data-type="${c.id}"><span class="type-parent-label">${escapeHtml(c.parent ? typePath(c.parent) + " /" : "一级类型")}</span><input class="type-rename" value="${escapeHtml(c.name)}" maxlength="60" aria-label="类型名称" /><button class="text-button" data-action="rename">保存名称</button><button class="text-button danger" data-action="delete" ${c.id === "custom" ? "disabled" : ""}>删除</button></div>`).join("");
  $("visibleRunCount").textContent = `${getVisibleRuns().length} / ${runs.length} 条`;
  $("selectAllRuns").checked = false;
  const job = syncJobs.get(activeExperimentId);
  if (job) {
    $("managementStatus").replaceChildren(document.createTextNode(`自动同步中 · ${job.sourceName} · 每 30 秒 `));
    const stop = document.createElement("button"); stop.className = "text-button"; stop.textContent = "停止同步";
    stop.onclick = () => { stopSync(activeExperimentId); managementMessage("已停止自动同步。"); };
    $("managementStatus").append(stop);
  } else if ($("managementStatus").querySelector("button")) {
    $("managementStatus").replaceChildren();
  }
  persistWorkspace();
}
function selectExperiment(id) {
  if (id === activeExperimentId) return;
  saveActiveExperiment();
  const experiment = experiments.find(e => e.id === id);
  if (!experiment) return;
  activeExperimentId = id; activeGroup = "all"; runs = [...experiment.runs];
  $("runSearch").value = "";
  managementMessage("");
  setProject(experiment); rerenderAll(); renderInsight(); generateReport();
}
$("experimentSearch").oninput = renderExperimentList;
$("runSearch").oninput = () => { renderTable(); $("visibleRunCount").textContent = `${getVisibleRuns().length} / ${runs.length} 条`; $("selectAllRuns").checked = false; drawBarChart(); };
$("typeTree").onclick = event => {
  const row = event.target.closest("[data-type]"); if (!row) return;
  activeGroup = row.dataset.type; rerenderAll();
};
$("toggleTypes").onclick = () => { $("typeEditor").open = !$("typeEditor").open; };
$("typeEditor").ontoggle = () => $("toggleTypes").setAttribute("aria-expanded", $("typeEditor").open);
$("addTypeForm").onsubmit = event => {
  event.preventDefault();
  const name = $("typeName").value.trim(), parent = $("typeParent").value;
  const categories = categoriesFor();
  if (!name || name.includes("/")) return managementMessage("类型名称不能为空或包含 /；请用上级类型建立层级。");
  if (categories.some(c => c.parent === parent && c.name === name)) return managementMessage("同一上级下已有这个类型。");
  if (parent && typePath(parent).split(" / ").length >= 12) return managementMessage("实验类型最多支持 12 级。");
  categories.push({ id: `type-${crypto.randomUUID()}`, name, parent });
  $("typeName").value = ""; refreshRecords(); managementMessage("已添加实验类型。");
};
$("typeRows").onclick = event => {
  const action = event.target.dataset.action, row = event.target.closest("[data-type]");
  if (!action || !row) return;
  const categories = categoriesFor(), category = categories.find(c => c.id === row.dataset.type);
  if (action === "rename") {
    const name = row.querySelector("input").value.trim();
    if (!name || name.includes("/") || categories.some(c => c.id !== category.id && c.parent === category.parent && c.name === name)) return managementMessage("请输入不含 / 且同级不重复的名称。");
    category.name = name; refreshRecords(); managementMessage("已更新类型名称。");
  } else {
    if (category.id === "custom") return;
    if (categories.some(c => c.parent === category.id) || runs.some(r => r.group === category.id)) return managementMessage("请先移走该类型下的记录，并删除子类型后再删除。");
    currentExperiment().categories = categories.filter(c => c.id !== category.id);
    refreshRecords(); managementMessage("已删除空类型。");
  }
};
function syncRunSelectionBar() {
  const boxes = [...document.querySelectorAll(".run-select")];
  const selected = boxes.filter(box => box.checked).length;
  $("recordSelectionBar").hidden = selected === 0;
  $("selectedRunCount").textContent = `已选 ${selected} 条${selected === 1 ? " · 再选 1 条可对比" : selected > 4 ? " · 对比最多 4 条" : ""}`;
  $("compareRuns").disabled = selected < 2 || selected > 4;
  $("compareRuns").title = selected < 2 ? "至少选择 2 条记录" : selected > 4 ? "最多对比 4 条记录" : "对比选中的记录";
  $("selectAllRuns").checked = boxes.length > 0 && selected === boxes.length;
  $("selectAllRuns").indeterminate = selected > 0 && selected < boxes.length;
  if (!selected) $("batchActions").open = false;
}
window.syncRunSelectionBar = syncRunSelectionBar;
$("selectAllRuns").onchange = event => { document.querySelectorAll(".run-select").forEach(box => { box.checked = event.target.checked; }); syncRunSelectionBar(); };
$("runsBody").addEventListener("change", event => { if (event.target.matches(".run-select")) syncRunSelectionBar(); });
$("clearRunSelection").onclick = () => {
  document.querySelectorAll(".run-select").forEach(box => { box.checked = false; });
  syncRunSelectionBar(); $("runSearch").focus();
};
$("recordsMore").addEventListener("click", event => { if (event.target.closest(".records-more-menu button")) $("recordsMore").open = false; });
document.addEventListener("pointerdown", event => {
  for (const id of ["recordsMore", "batchActions"]) {
    const menu = $(id);
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") { $("recordsMore").open = false; $("batchActions").open = false; }
});
$("moveRuns").onclick = () => {
  const group = $("moveType").value, selected = [...document.querySelectorAll(".run-select:checked")];
  if (!group || !selected.length) return managementMessage("请先勾选记录并选择目标类型。");
  selected.forEach(box => { runs[Number(box.dataset.index)].group = group; });
  refreshRecords(); managementMessage(`已将 ${selected.length} 条记录归入 ${typePath(group)}。`);
};

async function sourceRequest(url) {
  const response = await fetch(url, { headers: { "X-LabPilot-Client": "workspace" }, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "同步源请求失败。");
  return data;
}
async function refreshSources() {
  $("syncSourceStatus").textContent = "正在查找数据源…";
  try {
    const { sources } = await sourceRequest("/api/sources");
    const previous = $("syncSource").value;
    $("syncSource").innerHTML = `<option value="">${sources.length ? "选择同步源" : "暂无配置的同步源"}</option>` + sources.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} · ${s.type === "ssh" ? "SSH" : "本机文件"}</option>`).join("");
    if (sources.some(s => s.id === previous)) $("syncSource").value = previous;
    $("readSource").disabled = !sources.length;
    $("syncSourceStatus").textContent = sources.length ? `已连接 ${sources.length} 个数据源` : "暂无可用数据源；可以先上传本地表格。";
  } catch (error) {
    $("readSource").disabled = true;
    $("syncSourceStatus").textContent = `数据源列表读取失败：${error.message}`;
  }
}
function openImport() { if (!$("importDialog").open) $("importDialog").showModal(); refreshSources(); }
$("openImport").onclick = openImport;
$("closeImport").onclick = () => $("importDialog").close();
$("refreshSources").onclick = refreshSources;
function clearPreview() {
  pendingImport = null; $("importPreview").classList.add("hidden"); $("confirmImport").disabled = true;
  $("excelSheetControl").classList.add("hidden"); $("excelSheet").replaceChildren();
  $("importFileName").textContent = "或将文件拖到这里";
  $("importDropzone").classList.remove("has-file");
}
async function previewImportFile(file) {
  const request = ++importRequest;
  openImport(); clearPreview();
  $("importFileName").textContent = file.name;
  $("importDropzone").classList.add("has-file");
  $("importStatus").textContent = "正在读取表格…";
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error("文件超过 5 MB，请拆分后导入。");
    const content = ExcelImport.isExcel(file.name) ? await file.arrayBuffer() : await file.text();
    if (request !== importRequest) return;
    preparePreview({ content, filename: file.name });
  } catch (error) { if (request === importRequest) $("importStatus").textContent = error.message; }
}
$("tableFile").onchange = async event => { const file = event.target.files[0]; if (file) await previewImportFile(file); event.target.value = ""; };
const importDropzone = $("importDropzone");
for (const type of ["dragenter", "dragover"]) importDropzone.addEventListener(type, event => {
  event.preventDefault(); importDropzone.classList.add("is-dragging");
});
for (const type of ["dragleave", "drop"]) importDropzone.addEventListener(type, event => {
  event.preventDefault(); importDropzone.classList.remove("is-dragging");
});
importDropzone.addEventListener("drop", event => {
  const file = event.dataTransfer?.files?.[0];
  if (file) previewImportFile(file);
});
$("readSource").onclick = async () => {
  const id = $("syncSource").value;
  if (!id) { $("syncSourceStatus").textContent = "请先选择一个数据源。"; return; }
  const request = ++importRequest;
  const sourceName = $("syncSource").selectedOptions[0].textContent;
  clearPreview(); $("importStatus").textContent = "正在读取同步源…"; $("readSource").disabled = true;
  try {
    const data = await sourceRequest(`/api/sources/read?id=${encodeURIComponent(id)}`);
    if (request !== importRequest) return;
    preparePreview({ ...data, sourceId: id, sourceName });
  } catch (error) { if (request === importRequest) $("importStatus").textContent = error.message; }
  finally { $("readSource").disabled = false; }
};
function preparePreview(data) {
  if (ExcelImport.isExcel(data.filename)) {
    const workbook = ExcelImport.read(data.content, data.encoding || "array");
    pendingImport = { ...data, workbook, experimentId: activeExperimentId };
    $("excelSheet").innerHTML = workbook.SheetNames.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
    $("excelSheetControl").classList.remove("hidden");
    prepareSheetPreview();
    return;
  }
  prepareTablePreview(data, ExperimentData.parse(data.content, data.filename));
}
function prepareSheetPreview() {
  if (!pendingImport?.workbook) return;
  const data = pendingImport;
  const sheetName = $("excelSheet").value;
  try { prepareTablePreview({ ...data, sheetName }, ExcelImport.table(data.workbook, sheetName)); }
  catch (error) {
    pendingImport = { ...data, table: null, sheetName };
    $("importStatus").textContent = error.message;
    $("importPreview").classList.add("hidden"); $("confirmImport").disabled = true;
  }
}
$("excelSheet").onchange = prepareSheetPreview;
function prepareTablePreview(data, table) {
  pendingImport = { ...data, table, experimentId: data.experimentId || activeExperimentId };
  const mapping = ExperimentData.autoMap(table.headers);
  $("columnMapping").innerHTML = Object.keys(ExperimentData.fields).map(field =>
    `<label>${fieldNames[field]}<select data-field="${field}"><option value="">不导入此列</option>${table.headers.map(h => `<option value="${escapeHtml(h)}" ${mapping[field] === h ? "selected" : ""}>${escapeHtml(h)}</option>`).join("")}</select></label>`).join("");
  prepareCustomMetricMapping(table, mapping);
  $("importGroup").innerHTML = categoryOptions("按文件类型列（缺失归入自定义）");
  $("importVersion").innerHTML = typeof versionOptions === "function" ? versionOptions("按文件版本列（缺失归入初始版本）") : "";
  if (typeof activeVersion !== "undefined" && activeVersion !== "all") $("importVersion").value = activeVersion;
  $("enableAutoSync").checked = false; $("enableAutoSync").disabled = !data.sourceId;
  $("fractionMetrics").checked = false; $("importMode").value = "merge";
  $("importPreview").classList.remove("hidden"); updatePreview();
}
function importOptions() {
  return { group: $("importGroup").value, fraction: $("fractionMetrics").checked, version: $("importVersion").value, customMetrics: importCustomMetrics() };
}
function columnMapping() { return Object.fromEntries([...$("columnMapping").querySelectorAll("select")].map(s => [s.dataset.field, s.value])); }
function updatePreview() {
  if (!pendingImport) return;
  $("importMode").querySelector('[value="replace"]').textContent = $("importVersion").value ? "替换所选版本全部记录" : "替换当前 idea 全部版本记录";
  try {
    const normalized = ExperimentData.normalize(pendingImport.table, columnMapping(), importOptions());
    const custom = importOptions().customMetrics;
    MetricSchema.validate([...(currentExperiment().metricDefinitions || []).filter(d => !custom.some(c => c.id === d.id)), ...custom]);
    $("importTable").innerHTML = `<table><thead><tr>${["实验名称", "验证版本", "类型", "模型", "Accuracy", "F1", "Loss", ...custom.map(d => d.name)].map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${normalized.slice(0, 5).map(r => `<tr><td>${escapeHtml(r.experiment)}</td><td>${escapeHtml(r.version_id ? versionPath(r.version_id) : "初始版本")}</td><td>${escapeHtml(r.group)}</td><td>${escapeHtml(r.model)}</td><td>${formatMetricValue("accuracy", r.accuracy)}</td><td>${formatMetricValue("f1", r.f1)}</td><td>${formatMetricValue("loss", r.loss)}</td>${custom.map(d => `<td>${escapeHtml(MetricSchema.format(MetricSchema.value(r, d.id), d))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    $("importStatus").textContent = `${pendingImport.filename}${pendingImport.sheetName ? " / " + pendingImport.sheetName : ""} · ${normalized.length} 条记录，预览前 ${Math.min(5, normalized.length)} 条 · 目标：${currentExperiment().experimentName}`;
    $("confirmImport").disabled = false;
  } catch (error) { $("importStatus").textContent = error.message; $("confirmImport").disabled = true; $("importTable").replaceChildren(); }
}
$("columnMapping").onchange = updatePreview;
$("importGroup").onchange = updatePreview;
$("importVersion").onchange = updatePreview;
$("fractionMetrics").onchange = updatePreview;
function applyImport(experiment, table, mapping, options, replace) {
  const incoming = ExperimentData.normalize(table, mapping, options);
  const custom = options.customMetrics || [];
  const metricDefinitions = MetricSchema.validate([...(experiment.metricDefinitions || []).filter(d => !custom.some(c => c.id === d.id)), ...custom]);
  const categories = structuredClone(categoriesFor(experiment));
  const versions = structuredClone(ExperimentVersions.versions(experiment));
  incoming.forEach(r => { r.version_id = ExperimentVersions.resolve(r.version_id, versions); });
  incoming.forEach(r => { if (r.baseline_version_id) r.baseline_version_id = ExperimentVersions.resolve(r.baseline_version_id, versions); });
  incoming.forEach(r => { r.group = resolveGroup(r.group, categories); });
  const preserved = replace && options.version ? experiment.runs.filter(r => r.version_id !== options.version) : experiment.runs;
  const result = ExperimentData.merge(preserved, incoming, replace && !options.version, [...Object.values(mapping).filter(Boolean), ...custom.map(d => d.column).filter(Boolean)]);
  experiment.runs = result.runs; experiment.records = result.runs.length; experiment.categories = categories;
  experiment.versions = versions;
  experiment.metricDefinitions = metricDefinitions;
  if (activeExperimentId === experiment.id) {
    runs = [...result.runs]; refreshRecords();
  } else { persistWorkspace(); renderExperimentList(); }
  return result;
}
$("confirmImport").onclick = () => {
  if (!pendingImport?.table) return;
  if (pendingImport.experimentId !== activeExperimentId) { $("importStatus").textContent = "当前实验已切换，请重新读取文件后预览。"; return; }
  try {
    const mapping = columnMapping(), options = importOptions();
    const result = applyImport(currentExperiment(), pendingImport.table, mapping, options, $("importMode").value === "replace");
    stopSync(activeExperimentId);
    if (pendingImport.sourceId && $("enableAutoSync").checked) {
      const job = { ...pendingImport, mapping, options, busy: false };
      job.timer = setInterval(() => pollSource(job), 30000);
      syncJobs.set(activeExperimentId, job);
    }
    clearPreview();
    $("importStatus").textContent = "选择一种方式开始预览。";
    $("importDialog").close(); rerenderAll();
    if (!syncJobs.has(activeExperimentId)) managementMessage(`已导入：新增 ${result.added} 条，更新 ${result.updated} 条，共 ${runs.length} 条记录。`);
    pendingImport = null;
  } catch (error) { $("importStatus").textContent = error.message; }
};
function stopSync(id) {
  const job = syncJobs.get(id);
  if (job) clearInterval(job.timer);
  syncJobs.delete(id);
  if (id === activeExperimentId && $("managementStatus").querySelector("button")) $("managementStatus").replaceChildren();
}
async function pollSource(job) {
  if (job.busy) return;
  job.busy = true;
  try {
    const data = await sourceRequest(`/api/sources/read?id=${encodeURIComponent(job.sourceId)}`);
    if (syncJobs.get(job.experimentId) !== job || data.digest === job.digest) return;
    const table = ExcelImport.isExcel(data.filename)
      ? ExcelImport.table(ExcelImport.read(data.content, data.encoding || "array"), job.sheetName)
      : ExperimentData.parse(data.content, data.filename);
    if (Object.values(job.mapping).some(h => h && !table.headers.includes(h))) throw new Error("源文件表头发生变化，请重新读取并确认字段映射。");
    const experiment = experiments.find(e => e.id === job.experimentId);
    if (!experiment) { stopSync(job.experimentId); return; }
    for (const definition of job.options.customMetrics || []) {
      const current = MetricSchema.definition(experiment, definition.id);
      if (!current || MetricSchema.snapshot(current) !== MetricSchema.snapshot(definition)) throw new Error("自定义指标定义已变化，请重新预览并确认同步映射。");
    }
    applyImport(experiment, table, job.mapping, job.options, false);
    job.digest = data.digest;
  } catch (error) {
    if (syncJobs.get(job.experimentId) !== job) return;
    stopSync(job.experimentId);
    if (job.experimentId === activeExperimentId) managementMessage(`自动同步已暂停：${error.message} 已有记录已保留，请重新读取并确认。`);
  } finally { job.busy = false; }
}
$("downloadTemplate").onclick = () => {
  const text = '\uFEFFid,experiment,group,model,lr,batch,seed,accuracy,f1,loss,params,note,dataset,split,config_id,baseline_id,variant,hardware,latency,flops,version_id,baseline_version_id\r\nbase-42,完整模型,主实验,Fusion-Full,0.001,32,42,91,90,0.3,20,示例数据,Demo,split-v1,train-v1,,完整模型,同一设备,15,4,V1 初始验证,\r\nabl-42,移除门控,消融实验/模块消融,Fusion-NoGate,0.001,32,42,93,92,0.2,16,示例数据,Demo,split-v1,train-v1,base-42,去除门控模块,同一设备,12,3,V1 初始验证,\r\n';
  const table = ExperimentData.parse(text), custom = currentExperiment().metricDefinitions || [];
  const quote = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const output = '\uFEFF' + [[...table.headers, ...custom.map(d => d.name)], ...table.rows.map(row => [...table.headers.map(h => h === "version_id" && activeVersion !== "all" ? versionPath(activeVersion) : row[h]), ...custom.map(() => "")])].map(row => row.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([output], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "experiment-template.csv"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};

rerenderAll(); renderInsight(); generateReport();
window.addEventListener("beforeunload", () => { if (workspaceReady) saveActiveExperiment(); });
