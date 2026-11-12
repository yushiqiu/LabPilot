"use strict";

const lineageState = { selected: "", hovered: "", projectId: "", result: null, nodes: [], edges: [], projected: [], yaw: .34, pitch: -.16, dragging: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0, frame: 0 };
const lineageReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const lineageCanvas = document.getElementById("paperLineageCanvas");
const lineageStage = document.getElementById("paperLineageStage");
const lineageContext = lineageCanvas.getContext("2d");
const lineageElement = id => document.getElementById(id);
const lineageDisplay = () => ({ referencePapers: lineageState.result?.papers || [], innovationPoints: lineageState.result?.points || [], techniques: lineageState.result?.techniques || [] });
const lineageNode = id => id?.startsWith("paper:")
  ? lineageDisplay().referencePapers.find(item => item.id === id.slice(6))
  : id?.startsWith("technique:") ? lineageDisplay().techniques.find(item => item.id === id.slice(10))
  : lineageDisplay().innovationPoints.find(item => item.id === id?.slice(6));

function lineageMessage(message) { lineageElement("paperLineageStatus").textContent = message; }
function syncInsightLineageVisibility() {
  lineageElement("insightLineagePanel").classList.toggle("hidden", activeAgentMode !== "lineage" || !lineageState.result);
  if (activeAgentMode === "lineage" && lineageState.result) drawPaperLineage();
}
function clearInsightLineage() {
  lineageState.result = null; lineageState.selected = "";
  syncInsightLineageVisibility(); renderPaperLineage();
}
function setInsightLineage(result) {
  lineageState.projectId = activeExperimentId;
  lineageState.result = result; lineageState.selected = "";
  syncInsightLineageVisibility(); renderPaperLineage();
}
function lineageSelect(id) {
  lineageState.selected = id; lineageState.hovered = "";
  renderPaperLineageDetail();
  renderPaperLineageList();
  drawPaperLineage();
}
function renderPaperLineage() {
  if (lineageState.projectId !== activeExperimentId) {
    lineageState.projectId = activeExperimentId;
    lineageState.selected = ""; lineageState.result = null;
    lineageMessage("");
  }
  const project = lineageDisplay();
  syncInsightLineageVisibility();
  const graph = PaperLineageModel.graph(project);
  lineageState.nodes = graph.nodes.slice(0, 80);
  const shown = new Set(lineageState.nodes.map(node => node.id));
  lineageState.edges = graph.edges.filter(edge => shown.has(edge.from) && shown.has(edge.to));
  if (!graph.nodes.some(node => node.id === lineageState.selected)) lineageState.selected = graph.nodes.find(node => node.type === "point")?.id || graph.nodes[0]?.id || "";
  lineageElement("paperLineageEmpty").textContent = lineageState.result ? "本次没有可核对的创新点关系。" : "运行“创新溯源”后，研究脉络会在这里展开。";
  lineageElement("paperLineageEmpty").hidden = graph.nodes.length > 0;
  lineageElement("paperLineageCount").textContent = `${project.referencePapers.length} 篇引用论文（会议 ${project.referencePapers.filter(paper => paper.isConference).length}、含 arXiv 版 ${project.referencePapers.filter(paper => paper.arxivUrl).length}）· ${project.innovationPoints.length} 个创新建议 · ${project.techniques.length} 项技术`;
  if (graph.nodes.length > 80) lineageMessage("图谱显示前 80 个节点；右侧索引保留全部内容。");
  renderPaperLineageDetail();
  renderPaperLineageList();
  drawPaperLineage();
}
function renderPaperLineageDetail() {
  const item = lineageNode(lineageState.selected), project = lineageDisplay();
  const target = lineageElement("paperLineageDetail");
  if (!item) { target.innerHTML = '<span class="paper-lineage-detail-kicker">知识关联</span><h3>等待本次分析</h3><p>运行创新溯源后，查看论文、创新建议和技术的可能关联。</p>'; return; }
  const isPaper = lineageState.selected.startsWith("paper:");
  const isTechnique = lineageState.selected.startsWith("technique:");
  const links = isPaper
    ? project.innovationPoints.filter(point => point.paperIds.includes(item.id)).map(point => `<button type="button" data-lineage-select="point:${escapeHtml(point.id)}">${escapeHtml(point.title)}</button>`).join("")
    : isTechnique ? project.innovationPoints.filter(point => (point.techniqueIds || []).includes(item.id)).map(point => `<button type="button" data-lineage-select="point:${escapeHtml(point.id)}">${escapeHtml(point.title)}</button>`).join("")
    : item.paperIds.map(id => project.referencePapers.find(paper => paper.id === id)).filter(Boolean).map(paper => {
      const link = PaperLineageModel.paperUrl(paper.url);
      return link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(paper.title)} ↗</a>` : `<button type="button" data-lineage-select="paper:${escapeHtml(paper.id)}">${escapeHtml(paper.title)}</button>`;
    }).join("");
  const url = isPaper ? PaperLineageModel.paperUrl(item.url) : "";
  const arxivUrl = isPaper ? PaperLineageModel.paperUrl(item.arxivUrl) : "";
  const doiUrl = isPaper ? PaperLineageModel.paperUrl(item.doi) : "";
  const formalDoiUrl = /\/10\.48550\/arxiv\./i.test(doiUrl) ? "" : doiUrl;
  const techniqueLinks = !isPaper && !isTechnique ? (item.techniqueIds || []).map(id => project.techniques.find(value => value.id === id)).filter(Boolean).map(value => `<button type="button" data-lineage-select="technique:${escapeHtml(value.id)}">${escapeHtml(value.name)}</button>`).join("") : "";
  target.innerHTML = `<span class="paper-lineage-detail-kicker">${isPaper ? "REFERENCE PAPER" : isTechnique ? "RELATED TECHNIQUE" : "INNOVATION SUGGESTION"}</span>
    <h3>${url ? `<a class="paper-title-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title || item.name)} ↗</a>` : escapeHtml(item.title || item.name)}</h3>
    ${isPaper ? `<p class="paper-lineage-meta">${escapeHtml(item.venueMatch ? `命中优先来源 ${item.venueMatch}` : item.sourceTier === "expanded" ? "扩展来源" : "来源待核对")} · ${escapeHtml(item.meta || "OpenAlex 书目记录")}</p><p>${escapeHtml(item.abstract || "暂无摘要；技术关联仅为候选，请核对原文。")}</p>` : isTechnique ? `<p>${escapeHtml(item.description || "相关技术，需核对论文原文。")}</p>` : `<p>${escapeHtml(item.description || "尚未补充改进思路。")}</p><p><strong>关联依据：</strong>${escapeHtml(item.sourceReason || "待核对原文")}</p><p><strong>实验记录：</strong>${escapeHtml(item.recordIds?.join("、") || "尚无直接证据")}</p><p><strong>下一步：</strong>${escapeHtml(item.validation || "待设计验证")}</p>`}
    <div class="paper-lineage-related"><strong>${isPaper || isTechnique ? "关联创新建议" : "参考论文"}</strong>${links || `<span>暂无关联</span>`}</div>
    ${techniqueLinks ? `<div class="paper-lineage-related"><strong>相关技术</strong>${techniqueLinks}</div>` : ""}
    <div class="paper-lineage-detail-actions">${arxivUrl ? `<a class="primary-button" href="${escapeHtml(arxivUrl)}" target="_blank" rel="noopener noreferrer">阅读 arXiv 版本 ↗</a>` : ""}${formalDoiUrl ? `<a class="secondary-button" href="${escapeHtml(formalDoiUrl)}" target="_blank" rel="noopener noreferrer">查看发表版本 DOI ↗</a>` : ""}${url && !arxivUrl && !formalDoiUrl ? `<a class="primary-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">打开书目或论文 ↗</a>` : ""}</div>`;
}
function renderPaperLineageList() {
  const project = lineageDisplay();
  lineageElement("paperLineageList").innerHTML = [
    ...project.innovationPoints.map(point => ({ ...point, nodeId: `point:${point.id}`, type: "创新点", count: `${point.paperIds.length} 篇参考论文` })),
    ...project.referencePapers.map(paper => ({ ...paper, nodeId: `paper:${paper.id}`, workType: paper.type, type: "论文", count: project.innovationPoints.filter(point => point.paperIds.includes(paper.id)).length + " 个创新点" })),
    ...project.techniques.map(technique => ({ ...technique, nodeId: `technique:${technique.id}`, type: "技术", count: project.innovationPoints.filter(point => (point.techniqueIds || []).includes(technique.id)).length + " 个创新建议" })),
  ].map(item => {
    const url = item.type === "论文" ? PaperLineageModel.paperUrl(item.url) : "";
    const paperType = item.isConference ? "会议论文" : item.arxivUrl ? (item.workType === "article" ? "论文 · arXiv 版" : "arXiv 预印本") : "论文";
    const sourceLabel = item.type === "论文" ? (item.venueMatch ? ` · 优先 ${item.venueMatch}` : item.sourceTier === "expanded" ? " · 扩展来源" : "") : "";
    const button = `<button type="button" class="paper-lineage-list-item ${item.nodeId === lineageState.selected ? "active" : ""}" data-lineage-select="${escapeHtml(item.nodeId)}"><span class="paper-lineage-list-dot ${item.type === "创新点" ? "point" : item.type === "技术" ? "technique" : ""}"></span><span><small>${item.type === "论文" ? paperType : item.type}${escapeHtml(sourceLabel)} · ${item.count}</small><strong>${escapeHtml(item.title || item.name)}</strong></span><span aria-hidden="true">${url ? "" : "↗"}</span></button>`;
    return url ? `<div class="paper-lineage-list-row">${button}<a class="paper-lineage-open" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="打开论文：${escapeHtml(item.title)}">↗</a></div>` : button;
  }).join("") || '<p class="help-text">本次输出尚无可展示的关系。</p>';
}

lineageElement("paperLineageDetail").onclick = event => {
  const select = event.target.closest("[data-lineage-select]");
  if (select) { lineageSelect(select.dataset.lineageSelect); return; }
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
  return { width, height, centerX: width * .5, centerY: height * .53, radius: Math.min(width * .32, height * .4, 285) };
}
function drawPaperLineage() {
  const g = lineageGeometry(); if (!g) return;
  const ctx = lineageContext, { width, height, centerX, centerY, radius } = g;
  ctx.clearRect(0, 0, width, height);
  const halo = ctx.createRadialGradient(centerX, centerY, radius * .1, centerX, centerY, radius * 1.35);
  halo.addColorStop(0, "rgba(107,153,154,.13)"); halo.addColorStop(.68, "rgba(184,151,103,.06)"); halo.addColorStop(1, "rgba(255,253,248,0)");
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(centerX, centerY, radius * 1.32, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(155,128,93,.19)"; ctx.lineWidth = 1;
  for (const fraction of [.46, .82]) { ctx.beginPath(); ctx.ellipse(centerX, centerY, radius * 1.06, radius * fraction, -.08, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.399963229728653 + lineageState.yaw * (i % 3 ? 1 : -1);
    const band = .37 + (i % 5) * .13;
    ctx.fillStyle = i % 4 ? "rgba(77,139,136,.16)" : "rgba(179,132,72,.19)";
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
    return { ...node, x: centerX + x * radius * scale, y: centerY + yy * radius * scale, z, size: (node.type === "point" ? 9 : node.type === "technique" ? 7.5 : 6.5) * (1 + z * .25) };
  });
  lineageState.projected = projected;
  const byId = new Map(projected.map(node => [node.id, node]));
  const focusId = lineageState.hovered || lineageState.selected;
  const neighbors = new Set(lineageState.edges.filter(edge => edge.from === focusId || edge.to === focusId).flatMap(edge => [edge.from,edge.to]));
  for (const edge of lineageState.edges) {
    const a = byId.get(edge.from), b = byId.get(edge.to); if (!a || !b) continue;
    const active = edge.from === focusId || edge.to === focusId;
    ctx.strokeStyle = active ? "rgba(168,116,52,.57)" : "rgba(130,151,155,.12)";
    ctx.lineWidth = active ? 1.8 : .8;
    const middleX = (a.x + b.x) / 2, middleY = (a.y + b.y) / 2;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(middleX + (centerX - middleX) * .14, middleY + (centerY - middleY) * .14, b.x, b.y); ctx.stroke();
  }
  for (const node of [...projected].sort((a, b) => a.z - b.z)) {
    const selected = node.id === lineageState.selected;
    const emphasized = selected || node.id === lineageState.hovered || neighbors.has(node.id);
    if (selected || node.id === lineageState.hovered) { ctx.fillStyle = node.type === "point" ? "rgba(190,137,65,.19)" : node.type === "technique" ? "rgba(100,121,190,.18)" : "rgba(56,137,129,.18)"; ctx.beginPath(); ctx.arc(node.x, node.y, node.size + 10, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = node.type === "point" ? "#c59352" : node.type === "technique" ? "#899bd3" : "#65a9a1";
    ctx.globalAlpha = emphasized ? 1 : .45 + (node.z + 1) * .18;
    ctx.beginPath(); ctx.arc(node.x, node.y, selected ? node.size + 2 : node.size, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 1.5; ctx.stroke();
  }
  drawPaperLineageLabels(ctx, projected, neighbors, g);
}
function drawPaperLineageLabels(ctx, projected, neighbors, {width,height}) {
  const focusId = lineageState.hovered || lineageState.selected;
  const primary = projected.find(node => node.id === focusId);
  const connected = projected.filter(node => node.id !== focusId && neighbors.has(node.id)).sort((a,b) => b.z - a.z).slice(0,4);
  const labels = [primary,...connected].filter(Boolean), occupied = [];
  for (const node of labels) {
    const isPrimary = node.id === focusId;
    ctx.font = `${isPrimary ? "600 " : ""}12px "IBM Plex Sans SC", "Microsoft YaHei", sans-serif`;
    let label = String(node.label || "");
    while (label.length > 3 && ctx.measureText(label).width > (isPrimary ? 180 : 142)) label = label.slice(0,-1);
    if (label !== node.label) label = label.trimEnd() + "…";
    const boxWidth = Math.ceil(ctx.measureText(label).width) + 22, boxHeight = 26;
    const offset = node.size + 11;
    const candidates = [
      {x:node.x + offset,y:node.y - boxHeight/2},
      {x:node.x - offset - boxWidth,y:node.y - boxHeight/2},
      {x:node.x - boxWidth/2,y:node.y + offset},
      {x:node.x - boxWidth/2,y:node.y - offset - boxHeight},
    ];
    const box = candidates.find(candidate => candidate.x >= 12 && candidate.y >= 57 && candidate.x + boxWidth <= width - 12 && candidate.y + boxHeight <= height - 34 && occupied.every(other => candidate.x + boxWidth + 7 < other.x || candidate.x > other.x + other.width + 7 || candidate.y + boxHeight + 6 < other.y || candidate.y > other.y + other.height + 6));
    if (!box) continue;
    occupied.push({...box,width:boxWidth,height:boxHeight});
    ctx.fillStyle = isPrimary ? "rgba(255,253,248,.98)" : "rgba(255,253,248,.92)";
    ctx.strokeStyle = isPrimary ? "rgba(175,129,70,.76)" : "rgba(150,158,156,.48)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x,box.y,boxWidth,boxHeight,7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#273746"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(label,box.x + 11,box.y + boxHeight/2 + .5);
  }
  ctx.textBaseline = "alphabetic";
}
function lineageTick(time) {
  if (!lineageReducedMotion.matches && !lineageState.dragging && !document.hidden && lineageElement("insight").classList.contains("active") && !lineageElement("insightLineagePanel").classList.contains("hidden") && time - lineageState.frame > 32) {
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
    const hit = [...lineageState.projected].sort((a,b) => b.z - a.z).find(node => Math.hypot(node.x - (event.clientX - box.left), node.y - (event.clientY - box.top)) <= node.size + 9);
    lineageCanvas.style.cursor = hit ? "pointer" : "grab";
    if ((hit?.id || "") !== lineageState.hovered) { lineageState.hovered = hit?.id || ""; drawPaperLineage(); }
    return;
  }
  const dx = event.clientX - lineageState.lastX, dy = event.clientY - lineageState.lastY;
  if (Math.hypot(event.clientX - lineageState.startX, event.clientY - lineageState.startY) > 6) lineageState.moved = true;
  lineageState.yaw += dx * .008; lineageState.pitch = Math.max(-.9, Math.min(.9, lineageState.pitch + dy * .006));
  lineageState.lastX = event.clientX; lineageState.lastY = event.clientY; drawPaperLineage();
});
lineageCanvas.addEventListener("pointerleave", () => { if (!lineageState.dragging && lineageState.hovered) { lineageState.hovered = ""; drawPaperLineage(); } });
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
    else lineageMessage("这篇论文暂无可打开的书目链接。");
  }
});
lineageCanvas.addEventListener("pointercancel", () => { lineageState.dragging = false; });
new ResizeObserver(drawPaperLineage).observe(lineageStage);
requestAnimationFrame(lineageTick);
renderPaperLineage();
