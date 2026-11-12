(() => {
  "use strict";
  const detail = document.getElementById("runDetailDialog");
  const compareDialog = document.getElementById("runCompareDialog");
  const labels = { dataset: "数据集", split: "数据划分", config_id: "训练配置", baseline_id: "对照记录 ID", baseline_version_id: "对照版本", variant: "干预因素", lr: "学习率", batch: "Batch", seed: "Seed", hardware: "硬件", accuracy: "Accuracy", f1: "F1", loss: "Loss", params: "参数量", flops: "FLOPs", latency: "推理延迟", code_ref:"代码版本", data_ref:"数据版本", eval_ref:"评估脚本", command:"运行命令", log_url:"日志链接" };
  const show = value => value === null || value === undefined || value === "" || value === "-" ? "未记录" : String(value);
  const project = () => experiments.find(item => item.id === activeExperimentId);
  const name = run => `${run.experiment} · ${run.model}`;
  function openDetail(uid) {
    const run = runs.find(item => item.uid === uid);
    if (!run) return;
    const images = (project()?.images || []).filter(image => image.runUid === uid);
    const media = (typeof activeMedia !== "undefined" ? activeMedia : []).filter(item => item.runUid === uid);
    const customMetrics = (project()?.metricDefinitions || []).filter(definition => definition.id?.startsWith("m_")).map(definition => [definition.name, MetricSchema.format(MetricSchema.value(run,definition.id),definition)]);
    const extraFields = Object.entries(run.extraFields || {}).map(([key,value]) => [key,typeof value === "object" && value !== null ? JSON.stringify(value) : value]);
    document.getElementById("runDetailTitle").textContent = name(run);
    document.getElementById("runDetailBody").innerHTML = `
      <div class="run-detail-meta"><span>${escapeHtml(typeof versionPath === "function" ? versionPath(run.version_id) : "初始版本")}</span><span>${escapeHtml(typeof typePath === "function" ? typePath(run.group) : run.group)}</span><span>ID ${escapeHtml(show(run.id || run.uid))}</span></div>
      <div class="run-detail-grid">${[...Object.entries(labels).map(([key,label]) => [label,key === "baseline_version_id" && run[key] ? versionPath(run[key]) : run[key] ?? (key === "dataset" ? project()?.dataset : "")]),...customMetrics,...extraFields].map(([label,value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(show(value))}</strong></div>`).join("")}</div>
      <div class="run-detail-note"><strong>实验备注</strong><p>${escapeHtml(show(run.note))}</p></div>
      <div class="run-detail-artifacts"><strong>关联材料 · ${images.length + media.length}</strong>${images.length || media.length ? `<div class="run-artifact-grid">${images.map(image => `<figure><img src="${escapeHtml(image.dataUrl)}" alt="${escapeHtml(image.name)}" /><figcaption>${escapeHtml(image.name)}</figcaption></figure>`).join("")}${media.map(item => `<figure>${item.mime.startsWith("audio/") ? `<audio controls preload="none" src="/api/media/${escapeHtml(item.id)}"></audio>` : `<video controls preload="metadata" src="/api/media/${escapeHtml(item.id)}"></video>`}<figcaption>${escapeHtml(item.name)}</figcaption></figure>`).join("")}</div>` : `<p>暂无关联材料。可在「实验材料」中选择这条记录。</p>`}</div>
      <div class="run-detail-actions"><button type="button" class="secondary-button" data-run-edit="${escapeHtml(uid)}">补充实验设置</button><button type="button" class="secondary-button" data-review-target="images">关联实验材料</button></div>`;
    detail.showModal();
  }
  window.openRunDetail = openDetail;
  function openComparison() {
    const selected = [...document.querySelectorAll(".run-select:checked")].map(box => runs[Number(box.dataset.index)]).filter(Boolean);
    if (selected.length < 2 || selected.length > 4) { managementMessage("请勾选 2–4 条记录进行对照。"); return; }
    const baseline = runs.find(run => run.uid === project()?.baselineUid);
    if (!baseline) { managementMessage("请先在工作台指定对照基线。"); return; }
    const candidates = selected.filter(run => run !== baseline);
    if (!candidates.length) { managementMessage("请在基线之外至少勾选一条记录。"); return; }
    const rows = [baseline, ...candidates];
    const fields = ["dataset", "split", "seed", "lr", "batch", "hardware", "accuracy", "f1", "params", "flops", "latency"];
    const changed = fields.filter(field => new Set(rows.map(run => show(run[field] ?? (field === "dataset" ? project()?.dataset : "")))).size > 1 || ["dataset", "split", "seed", "accuracy", "f1"].includes(field));
    const comparisons = candidates.map(run => ({ run, result: ResearchReview.compare(run, baseline, project()) }));
    document.getElementById("runCompareBody").innerHTML = `
      <p class="compare-intro">以 <strong>${escapeHtml(name(baseline))}</strong> 为对照。仅在数据集、划分与 Seed 一致时确认单次结果可比。</p>
      <div class="table-wrap"><table class="run-compare-table"><thead><tr><th>条件 / 指标</th>${rows.map((run, index) => `<th>${index === 0 ? "基线 · " : ""}${escapeHtml(run.model)}</th>`).join("")}</tr></thead><tbody>${changed.map(field => `<tr><th>${labels[field]}</th>${rows.map(run => `<td>${escapeHtml(show(run[field] ?? (field === "dataset" ? project()?.dataset : "")))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="compare-verdicts">${comparisons.map(({ run, result }) => `<div class="compare-verdict ${result.comparable ? "is-comparable" : "needs-review"}"><strong>${escapeHtml(run.model)} ${result.delta === null ? "—" : `${result.delta >= 0 ? "+" : ""}${result.delta.toFixed(1)} pp`}</strong><span>${result.comparable ? "可比条件已记录；这是单次实验差值，仍需多 Seed 验证。" : `暂不能确认可比：${escapeHtml(result.issues.join("、"))}。`}</span></div>`).join("")}</div>`;
    compareDialog.showModal();
  }
  document.getElementById("runsBody").addEventListener("click", event => {
    const trigger = event.target.closest("[data-run-detail]");
    if (trigger) openDetail(trigger.dataset.runDetail);
  });
  detail.addEventListener("click", event => {
    const edit = event.target.closest("[data-run-edit]");
    if (!edit) return;
    const index = runs.findIndex(run => run.uid === edit.dataset.runEdit);
    detail.close();
    if (index < 0 || typeof openDiscoveryRecord !== "function") return;
    openDiscoveryRecord();
    document.getElementById("discoveryRecordSelect").value = String(index);
    fillDiscoveryRecord();
  });
  document.getElementById("compareRuns").addEventListener("click", openComparison);
  document.getElementById("closeRunDetail").addEventListener("click", () => detail.close());
  document.getElementById("closeRunCompare").addEventListener("click", () => compareDialog.close());
})();
