"use strict";

let activeVersion = "all";
let versionProjectId = "";
let editingVersionId = "";
function versionsFor(experiment = currentExperiment()) { return ExperimentVersions.versions(experiment); }
function versionPath(id, list = versionsFor()) { return ExperimentVersions.path(id, list); }
function versionOptions(firstLabel, firstValue = "", list = versionsFor()) {
  return `<option value="${firstValue}">${escapeHtml(firstLabel)}</option>` + ExperimentVersions.ordered(list).map(v => `<option value="${escapeHtml(v.id)}">${escapeHtml(versionPath(v.id, list))}</option>`).join("");
}
function matchesActiveVersion(run) {
  return activeVersion === "all" || ($("includeVersionChildren").checked ? ExperimentVersions.contains(activeVersion, run.version_id, versionsFor()) : run.version_id === activeVersion);
}
function renderVersionManagement() {
  if (versionProjectId !== activeExperimentId) { versionProjectId = activeExperimentId; activeVersion = "all"; $("includeVersionChildren").checked = false; }
  const versions = versionsFor();
  if (activeVersion !== "all" && !versions.some(v => v.id === activeVersion)) activeVersion = "all";
  const nodes = [{ id: "all", name: "全部版本", depth: 0 }, ...ExperimentVersions.ordered(versions)];
  $("versionTree").innerHTML = nodes.map(v => {
    const count = runs.filter(r => v.id === "all" || r.version_id === v.id).length;
    return `<button class="type-row version-row ${activeVersion === v.id ? "active" : ""}" data-version="${escapeHtml(v.id)}" style="padding-left:${12 + v.depth * 16}px" aria-current="${activeVersion === v.id ? "true" : "false"}"><span>${escapeHtml(v.name)}</span><small>${count}</small></button>`;
  }).join("");
  $("includeVersionChildren").disabled = activeVersion === "all";
  const move = $("moveVersion").value;
  $("moveVersion").innerHTML = versionOptions("选择目标版本");
  if (versions.some(v => v.id === move)) $("moveVersion").value = move;
  const item = versions.find(v => v.id === activeVersion);
  $("versionContext").classList.toggle("has-version-detail", Boolean(item));
  if (!item) {
    $("versionContext").innerHTML = `<div class="version-context-brief"><strong>全部验证版本</strong><span>${versions.length} 个版本 · ${runs.length} 条记录</span></div>`;
  } else {
    $("versionContext").innerHTML = `<div class="version-context-brief"><strong>${escapeHtml(item.name)} <small>${escapeHtml(item.status)}</small></strong><span>${escapeHtml(item.goal || "尚未填写验证目标")}</span></div><details class="version-context-details"><summary>版本说明与操作</summary><dl><dt>验证目标</dt><dd>${escapeHtml(item.goal || "尚未填写本轮假设")}</dd><dt>本轮改动</dt><dd>${escapeHtml(item.changes || "尚未填写")}</dd><dt>结论 / 下一轮</dt><dd>${escapeHtml(item.conclusion || "尚未记录验证结论")}</dd></dl><div class="version-context-actions"><button class="text-button" data-version-action="edit">编辑版本</button><button class="text-button" data-version-action="child">继续迭代</button><button class="text-button danger" data-version-action="delete">删除空版本</button></div></details>`;
  }
}
function selectVersion(id) { activeVersion = id; activeGroup = "all"; $("runSearch").value = ""; rerenderAll(); }
$("versionTree").onclick = event => { const button = event.target.closest("[data-version]"); if (button) selectVersion(button.dataset.version); };
$("includeVersionChildren").onchange = rerenderAll;
function openVersionEditor(id = "", parent = "") {
  editingVersionId = id;
  const versions = versionsFor(), item = versions.find(v => v.id === id);
  const allowed = versions.filter(v => !id || !ExperimentVersions.contains(id, v.id, versions));
  // Keep hierarchy intact when presenting a filtered parent selector.
  $("versionParent").innerHTML = '<option value="">独立验证分支</option>' + allowed.map(v => `<option value="${escapeHtml(v.id)}">${escapeHtml(versionPath(v.id))}</option>`).join("");
  $("versionParent").value = item?.parent || parent;
  $("versionName").value = item?.name || "";
  $("versionGoal").value = item?.goal || "";
  $("versionChanges").value = item?.changes || "";
  $("versionConclusion").value = item?.conclusion || "";
  $("versionStatus").value = item?.status || "待验证";
  $("versionDialogTitle").textContent = item ? "编辑验证版本" : "新建验证版本";
  $("versionFormStatus").textContent = item ? "修改版本说明不会改写历史实验结果。" : "新版本不复制已有实验结果。可从上一个版本继续迭代，也可建立独立分支。";
  $("versionDialog").showModal();
}
$("addVersion").onclick = () => openVersionEditor("", activeVersion === "all" ? "" : activeVersion);
$("closeVersionDialog").onclick = () => $("versionDialog").close();
$("versionForm").onsubmit = event => {
  event.preventDefault();
  const list = versionsFor(), name = $("versionName").value.trim(), parent = $("versionParent").value;
  if (!name || name.includes("/") || list.some(v => v.id !== editingVersionId && v.parent === parent && v.name === name)) { $("versionFormStatus").textContent = "版本名称不能为空、包含 / 或与同分支版本重名。"; return; }
  if (parent && (!list.some(v => v.id === parent) || (editingVersionId && ExperimentVersions.contains(editingVersionId, parent, list)))) { $("versionFormStatus").textContent = "不能将版本挂到自身或后续分支下。"; return; }
  const ancestorDepth = parent ? versionPath(parent).split(" / ").length : 0;
  const subtreeDepth = editingVersionId ? Math.max(...ExperimentVersions.ordered(list).filter(v => ExperimentVersions.contains(editingVersionId, v.id, list)).map(v => versionPath(v.id).split(" / ").length - versionPath(editingVersionId).split(" / ").length + 1)) : 1;
  if (ancestorDepth + subtreeDepth > 12) { $("versionFormStatus").textContent = "版本层级最多支持 12 级。"; return; }
  const value = { id: editingVersionId || `version-${crypto.randomUUID()}`, name, parent, goal: $("versionGoal").value.trim(), changes: $("versionChanges").value.trim(), conclusion: $("versionConclusion").value.trim(), status: $("versionStatus").value };
  const index = list.findIndex(v => v.id === value.id);
  if (index >= 0) list[index] = value; else list.push(value);
  activeVersion = value.id; $("versionDialog").close(); refreshRecords();
  managementMessage(index >= 0 ? "已更新本轮验证说明。" : "已创建新版本，历史结果保留在原版本。现在可导入本轮结果。");
};
$("versionContext").onclick = event => {
  const action = event.target.dataset.versionAction;
  if (action === "edit") openVersionEditor(activeVersion);
  if (action === "child") openVersionEditor("", activeVersion);
  if (action === "delete") {
    const list = versionsFor();
    if (syncJobs.get(activeExperimentId)?.options.version === activeVersion) { managementMessage("该版本绑定了自动同步源，请先停止同步再删除空版本。"); return; }
    if (list.length <= 1 || list.some(v => v.parent === activeVersion) || runs.some(r => r.version_id === activeVersion || r.baseline_version_id === activeVersion)) { managementMessage("请先移走该版本的记录、处理对照引用和后续分支；至少保留一个版本。"); return; }
    if ((currentExperiment().researchNotebook || []).some(n => n.verification?.versionId === activeVersion || n.finding.evidence.some(r => r.version_id === activeVersion))) { managementMessage("该版本仍关联研究线索或验证任务，需保留版本以追溯证据。"); return; }
    currentExperiment().versions = list.filter(v => v.id !== activeVersion); activeVersion = "all"; refreshRecords(); managementMessage("已删除空版本。");
  }
};
$("moveRunsVersion").onclick = () => {
  const target = $("moveVersion").value;
  const selected = new Set([...document.querySelectorAll(".run-select:checked")].map(box => Number(box.dataset.index)));
  if (!target || !selected.size) { managementMessage("请勾选记录并选择目标版本。"); return; }
  const proposed = runs.map((r, i) => ({ ...r, version_id: selected.has(i) ? target : r.version_id }));
  const selectedKeys = [...selected].map(i => ExperimentData.key(proposed[i]));
  if (selectedKeys.some(key => proposed.filter(r => ExperimentData.key(r) === key).length > 1)) { managementMessage("目标版本已有相同记录 ID 或实验键，移动会产生冲突；请先调整 ID。"); return; }
  const oldReferences = runs.map(r => ({ id: r.baseline_id, version: r.baseline_version_id || r.version_id }));
  const moved = new Set([...selected].filter(i => runs[i].id).map(i => JSON.stringify([runs[i].version_id, runs[i].id])));
  proposed.forEach((r, i) => {
    if (!oldReferences[i].id) return;
    const reference = oldReferences[i];
    const baseVersion = moved.has(JSON.stringify([reference.version, reference.id])) ? target : reference.version;
    r.baseline_version_id = baseVersion === r.version_id ? "" : baseVersion;
  });
  runs = proposed; refreshRecords(); managementMessage(`已将 ${selected.size} 条记录移至 ${versionPath(target)}；对照关系仍指向原始基线。`);
};
rerenderAll();
