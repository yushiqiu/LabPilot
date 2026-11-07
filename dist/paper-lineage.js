"use strict";

const lineageState = { selected: "", mode: "paper", editId: "", projectId: "", nodes: [], edges: [], projected: [], yaw: .34, pitch: -.16, dragging: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0, frame: 0 };
const lineageReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const lineageCanvas = document.getElementById("paperLineageCanvas");
const lineageStage = document.getElementById("paperLineageStage");
const lineageContext = lineageCanvas.getContext("2d");
const lineageElement = id => document.getElementById(id);
const lineageProject = () => PaperLineageModel.normalize(currentExperiment());
const lineageNode = id => id?.startsWith("paper:")
  ? lineageProject().referencePapers.find(item => item.id === id.slice(6))
  : lineageProject().innovationPoints.find(item => item.id === id?.slice(6));

function lineageMessage(message) { lineageElement("paperLineageStatus").textContent = message; }
function lineageSelect(id) {
  lineageState.selected = id;
  renderPaperLineageDetail();
  renderPaperLineageList();
  drawPaperLineage();
}
function renderPaperLineage() {
  const project = lineageProject();
  if (lineageState.projectId !== activeExperimentId) {
    lineageState.projectId = activeExperimentId;
    lineageState.selected = "";
    lineageMessage("");
  }
  const graph = PaperLineageModel.graph(project);
  lineageState.nodes = graph.nodes.slice(0, 80);
  const shown = new Set(lineageState.nodes.map(node => node.id));
  lineageState.edges = graph.edges.filter(edge => shown.has(edge.from) && shown.has(edge.to));
  if (!graph.nodes.some(node => node.id === lineageState.selected)) lineageState.selected = graph.nodes.find(node => node.type === "point")?.id || graph.nodes[0]?.id || "";
  lineageElement("paperLineageEmpty").hidden = graph.nodes.length > 0;
  lineageElement("paperLineageCount").textContent = `${project.referencePapers.length} 篇论文 · ${project.innovationPoints.length} 个创新点`;
  if (graph.nodes.length > 80) lineageMessage("图谱显示前 80 个节点；右侧索引保留全部内容。");
  renderPaperLineageDetail();
  renderPaperLineageList();
  drawPaperLineage();
}
function renderPaperLineageDetail() {
  const item = lineageNode(lineageState.selected), project = lineageProject();
  const target = lineageElement("paperLineageDetail");
  if (!item) { target.innerHTML = '<span class="paper-lineage-detail-kicker">研究来源</span><h3>从你的研究问题出发</h3><p>录入论文，再为创新点选择它参考的工作；关系会显示在图谱中。</p>'; return; }
  const isPaper = lineageState.selected.startsWith("paper:");
  const links = isPaper
    ? project.innovationPoints.filter(point => point.paperIds.includes(item.id)).map(point => `<button type="button" data-lineage-select="point:${escapeHtml(point.id)}">${escapeHtml(point.title)}</button>`).join("")
    : item.paperIds.map(id => project.referencePapers.find(paper => paper.id === id)).filter(Boolean).map(paper => {
      const link = PaperLineageModel.paperUrl(paper.url);
      return link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(paper.title)} ↗</a>` : `<button type="button" data-lineage-select="paper:${escapeHtml(paper.id)}">${escapeHtml(paper.title)}</button>`;
    }).join("");
  const url = isPaper ? PaperLineageModel.paperUrl(item.url) : "";
  const version = !isPaper && item.versionId ? versionsFor().find(value => value.id === item.versionId) : null;
  target.innerHTML = `<span class="paper-lineage-detail-kicker">${isPaper ? "REFERENCE PAPER" : "RESEARCH IDEA"}</span>
    <h3>${escapeHtml(item.title)}</h3>
    ${isPaper ? `<p class="paper-lineage-meta">${escapeHtml(item.meta || "未填写作者 / 年份")}</p><p>${escapeHtml(item.note || "尚未记录启发点。")}</p>` : `<p>${escapeHtml(item.description || "尚未补充改进思路。")}</p>${version ? `<span class="paper-lineage-version">关联版本 · ${escapeHtml(versionPath(version.id))}</span>` : ""}`}
    <div class="paper-lineage-related"><strong>${isPaper ? "启发的创新点" : "参考论文"}</strong>${links || `<span>尚未建立关联</span>`}</div>
    <div class="paper-lineage-detail-actions">${url ? `<a class="primary-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">打开论文 ↗</a>` : isPaper ? '<span class="help-text">未填写论文链接</span>' : ""}<button type="button" class="text-button" data-lineage-action="edit">编辑</button><button type="button" class="text-button danger" data-lineage-action="delete">删除</button></div>`;
}
function renderPaperLineageList() {
  const project = lineageProject();
  lineageElement("paperLineageList").innerHTML = [
    ...project.innovationPoints.map(point => ({ ...point, nodeId: `point:${point.id}`, type: "创新点", count: `${point.paperIds.length} 篇参考论文` })),
    ...project.referencePapers.map(paper => ({ ...paper, nodeId: `paper:${paper.id}`, type: "论文", count: project.innovationPoints.filter(point => point.paperIds.includes(paper.id)).length + " 个创新点" })),
  ].map(item => `<button type="button" class="paper-lineage-list-item ${item.nodeId === lineageState.selected ? "active" : ""}" data-lineage-select="${escapeHtml(item.nodeId)}"><span class="paper-lineage-list-dot ${item.type === "创新点" ? "point" : ""}"></span><span><small>${item.type} · ${item.count}</small><strong>${escapeHtml(item.title)}</strong></span><span aria-hidden="true">↗</span></button>`).join("") || '<p class="help-text">添加论文或创新点后，关系索引会出现在这里。</p>';
}

function openPaperLineage(mode, id = "") {
  lineageState.mode = mode; lineageState.editId = id;
  const item = id ? (mode === "paper" ? lineageProject().referencePapers : lineageProject().innovationPoints).find(value => value.id === id) : null;
  lineageElement("paperLineageDialogTitle").textContent = `${item ? "编辑" : "添加"}${mode === "paper" ? "参考论文" : "创新点"}`;
  lineageElement("paperLineagePaperFields").classList.toggle("hidden", mode !== "paper");
  lineageElement("paperLineagePointFields").classList.toggle("hidden", mode !== "point");
  lineageElement("savePaperLineage").textContent = `保存${mode === "paper" ? "论文" : "创新点"}`;
  lineageElement("lineagePaperTitle").required = mode === "paper";
  lineageElement("lineagePointTitle").required = mode === "point";
  lineageElement("lineagePaperTitle").value = mode === "paper" ? item?.title || "" : "";
  lineageElement("lineagePaperUrl").value = mode === "paper" ? item?.url || "" : "";
  lineageElement("lineagePaperMeta").value = mode === "paper" ? item?.meta || "" : "";
  lineageElement("lineagePaperNote").value = mode === "paper" ? item?.note || "" : "";
  lineageElement("lineagePointTitle").value = mode === "point" ? item?.title || "" : "";
  lineageElement("lineagePointDescription").value = mode === "point" ? item?.description || "" : "";
  lineageElement("lineagePointVersion").innerHTML = versionOptions("暂不关联版本");
  lineageElement("lineagePointVersion").value = mode === "point" ? item?.versionId || "" : "";
  lineageElement("lineagePaperChoices").innerHTML = lineageProject().referencePapers.map(paper => `<label><input type="checkbox" value="${escapeHtml(paper.id)}" ${item?.paperIds?.includes(paper.id) ? "checked" : ""} /><span>${escapeHtml(paper.title)}</span></label>`).join("") || '<p class="help-text">尚无参考论文。可以先保存创新点，再补充论文关联。</p>';
  lineageElement("paperLineageFormStatus").textContent = "";
  lineageElement("paperLineageDialog").showModal();
}
lineageElement("addReferencePaper").onclick = () => openPaperLineage("paper");
lineageElement("addInnovationPoint").onclick = () => openPaperLineage("point");
lineageElement("closePaperLineageDialog").onclick = () => lineageElement("paperLineageDialog").close();
lineageElement("paperLineageForm").onsubmit = event => {
  event.preventDefault();
  const project = lineageProject(), mode = lineageState.mode;
  const title = lineageElement(mode === "paper" ? "lineagePaperTitle" : "lineagePointTitle").value.trim();
  if (!title) { lineageElement("paperLineageFormStatus").textContent = "请填写名称。"; return; }
  const list = mode === "paper" ? project.referencePapers : project.innovationPoints;
  if (list.some(item => item.id !== lineageState.editId && item.title.toLowerCase() === title.toLowerCase())) { lineageElement("paperLineageFormStatus").textContent = "当前实验已有同名条目。"; return; }
  const id = lineageState.editId || crypto.randomUUID();
  let value;
  if (mode === "paper") {
    const rawUrl = lineageElement("lineagePaperUrl").value.trim(), url = PaperLineageModel.paperUrl(rawUrl);
    if (rawUrl && !url) { lineageElement("paperLineageFormStatus").textContent = "请输入 http(s) 论文链接或 DOI；不接受脚本与带账号密码的地址。"; return; }
    value = { id, title, url, meta: lineageElement("lineagePaperMeta").value.trim(), note: lineageElement("lineagePaperNote").value.trim() };
  } else value = { id, title, description: lineageElement("lineagePointDescription").value.trim(), versionId: lineageElement("lineagePointVersion").value, paperIds: [...lineageElement("lineagePaperChoices").querySelectorAll("input:checked")].map(box => box.value) };
  const index = list.findIndex(item => item.id === id);
  if (index < 0) list.push(value); else list[index] = value;
  lineageElement("paperLineageDialog").close();
  lineageState.selected = `${mode}:${id}`;
  persistWorkspace(); renderPaperLineage(); generateReport();
  lineageMessage(index < 0 ? "已添加到当前实验的参考论文链。" : "已更新参考论文链。");
};
lineageElement("paperLineageDetail").onclick = event => {
  const select = event.target.closest("[data-lineage-select]");
  if (select) { lineageSelect(select.dataset.lineageSelect); return; }
  const action = event.target.closest("[data-lineage-action]");
  if (!action) return;
  const id = lineageState.selected, item = lineageNode(id), mode = id.startsWith("paper:") ? "paper" : "point";
  if (!item) return;
  if (action.dataset.lineageAction === "edit") { openPaperLineage(mode, item.id); return; }
  if (!window.confirm(`删除「${item.title}」？相关连线也会移除。`)) return;
  const project = lineageProject();
  if (mode === "paper") { project.referencePapers = project.referencePapers.filter(paper => paper.id !== item.id); project.innovationPoints.forEach(point => { point.paperIds = point.paperIds.filter(paperId => paperId !== item.id); }); }
  else project.innovationPoints = project.innovationPoints.filter(point => point.id !== item.id);
  lineageState.selected = ""; persistWorkspace(); renderPaperLineage(); generateReport(); lineageMessage("已删除条目及其关联连线。");
};
lineageElement("paperLineageList").onclick = event => {
  const button = event.target.closest("[data-lineage-select]");
  if (button) lineageSelect(button.dataset.lineageSelect);
};

function lineageGeometry() {
  const width = lineageStage.clientWidth, height = lineageStage.clientHeight;
  if (!width || !height) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (lineageCanvas.width !== Math.round(width * dpr) || lineageCanvas.height !== Math.round(height * dpr)) {
    lineageCanvas.width = Math.round(width * dpr); lineageCanvas.height = Math.round(height * dpr);
    lineageCanvas.style.width = `${width}px`; lineageCanvas.style.height = `${height}px`;
  }
  lineageContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width, height, centerX: width * .5, centerY: height * .53, radius: Math.min(width * .35, height * .37, 240) };
}
function drawPaperLineage() {
  const g = lineageGeometry(); if (!g) return;
  const ctx = lineageContext, { width, height, centerX, centerY, radius } = g;
  ctx.clearRect(0, 0, width, height);
  const halo = ctx.createRadialGradient(centerX, centerY, radius * .1, centerX, centerY, radius * 1.3);
  halo.addColorStop(0, "rgba(89,125,141,.15)"); halo.addColorStop(.64, "rgba(76,105,129,.07)"); halo.addColorStop(1, "rgba(10,23,42,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(centerX, centerY, radius * 1.32, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(202,175,132,.19)"; ctx.lineWidth = 1;
  for (const fraction of [.38, .75, 1]) { ctx.beginPath(); ctx.ellipse(centerX, centerY, radius, radius * fraction, -.08, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 28; i++) {
    const a = i * 2.399963229728653 + lineageState.yaw * (i % 3 ? 1 : -1);
    const band = .37 + (i % 5) * .13;
    ctx.fillStyle = i % 4 ? "rgba(170,203,198,.19)" : "rgba(226,185,120,.24)";
    ctx.beginPath(); ctx.arc(centerX + Math.cos(a) * radius * band, centerY + Math.sin(a) * radius * band * .68, i % 6 ? 1.4 : 2.3, 0, Math.PI * 2); ctx.fill();
  }
  const count = lineageState.nodes.length;
  const projected = lineageState.nodes.map((node, i) => {
    const y = 1 - (i + .5) * 2 / Math.max(count, 1), r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.399963229728653;
    const x0 = Math.cos(a) * r, z0 = Math.sin(a) * r;
    const cy = Math.cos(lineageState.yaw), sy = Math.sin(lineageState.yaw);
    const cp = Math.cos(lineageState.pitch), sp = Math.sin(lineageState.pitch);
    const x = x0 * cy - z0 * sy, z1 = x0 * sy + z0 * cy;
    const yy = y * cp - z1 * sp, z = y * sp + z1 * cp;
    const scale = 1 + z * .15;
    return { ...node, x: centerX + x * radius * scale, y: centerY + yy * radius * scale, z, size: (node.type === "point" ? 9 : 6.5) * (1 + z * .25) };
  });
  lineageState.projected = projected;
  const byId = new Map(projected.map(node => [node.id, node]));
  for (const edge of lineageState.edges) {
    const a = byId.get(edge.from), b = byId.get(edge.to); if (!a || !b) continue;
    const active = !lineageState.selected || edge.from === lineageState.selected || edge.to === lineageState.selected;
    ctx.strokeStyle = active ? `rgba(209,175,121,${.22 + (a.z + b.z + 2) * .1})` : "rgba(201,177,143,.09)";
    ctx.lineWidth = active ? 1.5 : 1;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(centerX, centerY, b.x, b.y); ctx.stroke();
  }
  for (const node of [...projected].sort((a, b) => a.z - b.z)) {
    const selected = node.id === lineageState.selected;
    if (selected) { ctx.fillStyle = node.type === "point" ? "rgba(220,176,105,.22)" : "rgba(118,188,174,.22)"; ctx.beginPath(); ctx.arc(node.x, node.y, node.size + 11, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = node.type === "point" ? (node.z > -.25 ? "#d9b477" : "#9b835e") : (node.z > -.25 ? "#9bcac2" : "#5f8f8d");
    ctx.globalAlpha = .52 + (node.z + 1) * .24;
    ctx.beginPath(); ctx.arc(node.x, node.y, node.size, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1; ctx.stroke();
    if (node.z > .25 || selected) {
      const label = node.label.length > 14 ? node.label.slice(0, 14) + "…" : node.label;
      ctx.font = `${selected ? "600 " : ""}12px "IBM Plex Sans SC", sans-serif`;
      ctx.textAlign = "center";
      const textWidth = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(15,29,48,.76)"; ctx.beginPath(); ctx.roundRect(node.x - textWidth / 2 - 9, node.y + node.size + 5, textWidth + 18, 23, 6); ctx.fill();
      ctx.fillStyle = "#f7f1e7"; ctx.fillText(label, node.x, node.y + node.size + 21);
    }
  }
}
function lineageTick(time) {
  if (!lineageReducedMotion.matches && !lineageState.dragging && !document.hidden && lineageElement("project").classList.contains("active") && time - lineageState.frame > 32) {
    lineageState.yaw += .003;
    lineageState.frame = time;
    drawPaperLineage();
  }
  requestAnimationFrame(lineageTick);
}
lineageCanvas.addEventListener("pointerdown", event => {
  lineageState.dragging = true; lineageState.moved = false; lineageState.startX = event.clientX; lineageState.startY = event.clientY; lineageState.lastX = event.clientX; lineageState.lastY = event.clientY;
  lineageCanvas.setPointerCapture(event.pointerId);
});
lineageCanvas.addEventListener("pointermove", event => {
  if (!lineageState.dragging) {
    const box = lineageCanvas.getBoundingClientRect();
    lineageCanvas.style.cursor = lineageState.projected.some(node => Math.hypot(node.x - (event.clientX - box.left), node.y - (event.clientY - box.top)) <= node.size + 9) ? "pointer" : "grab";
    return;
  }
  const dx = event.clientX - lineageState.lastX, dy = event.clientY - lineageState.lastY;
  if (Math.hypot(event.clientX - lineageState.startX, event.clientY - lineageState.startY) > 6) lineageState.moved = true;
  lineageState.yaw += dx * .008; lineageState.pitch = Math.max(-.9, Math.min(.9, lineageState.pitch + dy * .006));
  lineageState.lastX = event.clientX; lineageState.lastY = event.clientY; drawPaperLineage();
});
lineageCanvas.addEventListener("pointerup", event => {
  lineageState.dragging = false;
  if (lineageState.moved) return;
  const box = lineageCanvas.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
  const hit = [...lineageState.projected].sort((a, b) => b.z - a.z).find(node => Math.hypot(node.x - x, node.y - y) <= node.size + 9);
  if (!hit) return;
  lineageSelect(hit.id);
  if (hit.type === "paper") {
    const url = PaperLineageModel.paperUrl(lineageNode(hit.id)?.url);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    else lineageMessage("这篇论文还没有链接；可在右侧编辑补充。 ");
  }
});
lineageCanvas.addEventListener("pointercancel", () => { lineageState.dragging = false; });
new ResizeObserver(drawPaperLineage).observe(lineageStage);
requestAnimationFrame(lineageTick);
renderPaperLineage();
