const sampleRuns = [
  {
    experiment: "基线对照 - ResNet",
    model: "ResNet-50",
    group: "main",
    lr: "1e-3",
    batch: 32,
    seed: 42,
    accuracy: 88.4,
    f1: 87.9,
    loss: 0.42,
    params: 25.6,
    note: "传统卷积基线，收敛稳定但细粒度类别混淆明显",
  },
  {
    experiment: "基线对照 - ViT",
    model: "ViT-Small",
    group: "main",
    lr: "5e-4",
    batch: 32,
    seed: 42,
    accuracy: 90.6,
    f1: 90.1,
    loss: 0.35,
    params: 22.1,
    note: "全局建模更好，训练成本较高",
  },
  {
    experiment: "文本先验基线",
    model: "CLIP-ZeroShot",
    group: "main",
    lr: "-",
    batch: "-",
    seed: 42,
    accuracy: 86.7,
    f1: 86.2,
    loss: 0.51,
    params: 0,
    note: "文本先验有效，但未针对数据集微调",
  },
  {
    experiment: "平均融合策略",
    model: "Fusion-Avg",
    group: "main",
    lr: "8e-4",
    batch: 32,
    seed: 42,
    accuracy: 91.4,
    f1: 91.0,
    loss: 0.31,
    params: 18.8,
    note: "简单融合带来提升，但增益有限",
  },
  {
    experiment: "门控融合策略",
    model: "Fusion-Gated",
    group: "main",
    lr: "8e-4",
    batch: 32,
    seed: 42,
    accuracy: 92.7,
    f1: 92.2,
    loss: 0.28,
    params: 17.2,
    note: "门控融合提升明显",
  },
  {
    experiment: "去除文本先验",
    model: "w/o Text Prompt",
    group: "ablation",
    lr: "8e-4",
    batch: 32,
    seed: 42,
    accuracy: 90.9,
    f1: 90.5,
    loss: 0.34,
    params: 17.1,
    note: "去掉文本先验后性能下降",
  },
  {
    experiment: "去除融合模块",
    model: "w/o Fusion Module",
    group: "ablation",
    lr: "8e-4",
    batch: 32,
    seed: 42,
    accuracy: 89.8,
    f1: 89.1,
    loss: 0.38,
    params: 16.8,
    note: "说明融合模块对结果贡献较大",
  },
  {
    experiment: "最终方案复现实验",
    model: "Proposed-Fusion",
    group: "robustness",
    lr: "8e-4",
    batch: 32,
    seed: 42,
    accuracy: 93.8,
    f1: 93.3,
    loss: 0.24,
    params: 16.8,
    note: "当前最佳结果，参数量低于 ViT 基线",
  },
];
sampleRuns.forEach((run, index) => { run.uid = `demo-run-${index}`; });

const groupLabels = {
  main: "主实验",
  ablation: "消融实验",
  robustness: "稳定性实验",
  custom: "自定义",
};

const agentModes = {
  review: {
    label: "实验复盘 Agent",
    question: "当前实验结果是否足以支撑论文 idea？下一轮实验应该补哪些对比和消融？",
    status: "正在复盘实验结果与图像材料...",
  },
  reviewer: {
    label: "Reviewer 模拟 Agent",
    question: "请像顶会审稿人一样，指出当前实验最可能被质疑的地方，并给出可补强的实验。",
    status: "正在模拟审稿人问题...",
  },
  roadmap: {
    label: "实验路线规划 Agent",
    question: "请基于论文标题和 idea，生成主实验、基线、消融、鲁棒性、效率和可视化实验路线。",
    status: "正在规划下一轮实验树...",
  },
  evidence: {
    label: "论文证据链 Agent",
    question: "请把当前实验结果整理成论文 claim 与证据链，指出哪些 claim 已有支撑，哪些还缺证据。",
    status: "正在整理论文 claim 与证据链...",
  },
  lineage: {
    label: "创新溯源 Agent",
    question: "先检索国际相关研究，再补充国内或中文研究。结合当前 Idea 和实验结果，匹配参考论文、创新建议与相关技术，并说明依据和验证方法。",
    status: "正在检索论文并整理知识关联...",
  },
};

let activeGroup = "all";
let activeExperimentId = "exp-fusion";
let activeAgentMode = "review";
let lastAgentResult = null;
let activeAnalysisId = "";
let activeAnalysisExperimentId = "";
let currentUserProfile = {
  name: "Researcher",
  email: "researcher@labpilot.demo",
  org: "Research Group A",
  mode: "login",
  lastLogin: "刚刚",
};
let experiments = [
  {
    id: "exp-fusion",
    experimentName: "轻量级多模态融合实验",
    title: "Lightweight Multimodal Fusion Network for Remote Sensing Image Classification",
    type: "Computer Vision",
    dataset: "AID Remote Sensing Dataset",
    metrics: "Accuracy, F1, Params, FLOPs",
    owner: "Research Group A",
    idea: "设计一种轻量级多模态融合模块，将遥感 RGB 图像特征与文本先验信息结合，在保持较低参数量的同时提升场景分类准确率。",
    records: 8,
    baselineUid: "demo-run-1",
    runs: structuredClone(sampleRuns),
  },
  {
    id: "exp-seg",
    experimentName: "遥感图像语义分割实验",
    title: "Efficient Decoder for Remote Sensing Semantic Segmentation",
    type: "Computer Vision",
    dataset: "LoveDA",
    metrics: "mIoU, F1, Params",
    owner: "Research Group A",
    idea: "比较轻量级解码器在复杂遥感场景中的分割效果，并分析边界区域的错误模式。",
    records: 0,
    runs: [],
  },
];
let runs = [...experiments[0].runs];

const els = {
  loginScreen: document.getElementById("loginScreen"),
  loginForm: document.getElementById("loginForm"),
  loginName: document.getElementById("loginName"),
  loginEmail: document.getElementById("loginEmail"),
  loginOrg: document.getElementById("loginOrg"),
  authTitle: document.getElementById("authTitle"),
  authHint: document.getElementById("authHint"),
  authSubmit: document.getElementById("authSubmit"),
  authSwitches: document.querySelectorAll(".auth-switch button"),
  registerOnly: document.querySelectorAll(".register-only"),
  appShell: document.getElementById("appShell"),
  userMenuWrap: document.getElementById("userMenuWrap"),
  userMenuTrigger: document.getElementById("userMenuTrigger"),
  userMenu: document.getElementById("userMenu"),
  profileMenuItem: document.getElementById("profileMenuItem"),
  logoutButton: document.getElementById("logoutButton"),
  currentUser: document.getElementById("currentUser"),
  headerAvatar: document.getElementById("headerAvatar"),
  pageEyebrow: document.getElementById("pageEyebrow"),
  pageTitle: document.getElementById("pageTitle"),
  userAvatar: document.getElementById("userAvatar"),
  profileName: document.getElementById("profileName"),
  profileRole: document.getElementById("profileRole"),
  profileUsername: document.getElementById("profileUsername"),
  profileEmail: document.getElementById("profileEmail"),
  profileOrg: document.getElementById("profileOrg"),
  profileLastLogin: document.getElementById("profileLastLogin"),
  profileDetails: document.getElementById("profileDetails"),
  profileForm: document.getElementById("profileForm"),
  profileNameInput: document.getElementById("profileNameInput"),
  profileEmailInput: document.getElementById("profileEmailInput"),
  profileOrgInput: document.getElementById("profileOrgInput"),
  editProfile: document.getElementById("editProfile"),
  cancelProfileEdit: document.getElementById("cancelProfileEdit"),
  profileSaveStatus: document.getElementById("profileSaveStatus"),
  profileProjectCount: document.getElementById("profileProjectCount"),
  profileRunTotal: document.getElementById("profileRunTotal"),
  profileReportCount: document.getElementById("profileReportCount"),
  profileActivity: document.getElementById("profileActivity"),
  claimMatrix: document.getElementById("claimMatrix"),
  sidebarExperimentName: document.getElementById("sidebarExperimentName"),
  sidebarExperimentLabel: document.getElementById("sidebarExperimentLabel"),
  sidebarExperimentMeta: document.getElementById("sidebarExperimentMeta"),
  views: document.querySelectorAll(".view"),
  navItems: document.querySelectorAll(".nav-item"),
  shortcutButtons: document.querySelectorAll("[data-target-shortcut]"),
  segments: document.querySelectorAll(".segment"),
  agentModes: document.querySelectorAll(".agent-mode"),
  experimentList: document.getElementById("experimentList"),
  addExperiment: document.getElementById("addExperiment"),
  runsBody: document.getElementById("runsBody"),
  runCount: document.getElementById("runCount"),
  bestAcc: document.getElementById("bestAcc"),
  bestModel: document.getElementById("bestModel"),
  mainGain: document.getElementById("mainGain"),
  mainGainNote: document.getElementById("mainGainNote"),
  pendingCount: document.getElementById("pendingCount"),
  baselineSelect: document.getElementById("baselineSelect"),
  baselineHelp: document.getElementById("baselineHelp"),
  quickInsights: document.getElementById("quickInsights"),
  metricSelect: document.getElementById("metricSelect"),
  chartType: document.getElementById("chartType"),
  chartTheme: document.getElementById("chartTheme"),
  chartSort: document.getElementById("chartSort"),
  chartLabels: document.getElementById("chartLabels"),
  downloadChart: document.getElementById("downloadChart"),
  barChart: document.getElementById("barChart"),
  lineChart: document.getElementById("lineChart"),
  lineChartState: document.getElementById("lineChartState"),
  imageInput: document.getElementById("imageInput"),
  imagePreview: document.getElementById("imagePreview"),
  imageGallery: document.getElementById("imageGallery"),
  imageManagementStatus: document.getElementById("imageManagementStatus"),
  imageCountBadge: document.getElementById("imageCountBadge"),
  materialMediaFilters: document.getElementById("materialMediaFilters"),
  materialKindFilter: document.getElementById("materialKindFilter"),
  recordsTab: document.getElementById("recordsTab"),
  imagesTab: document.getElementById("imagesTab"),
  recordManagement: document.getElementById("recordManagement"),
  imageManagement: document.getElementById("imageManagement"),
  manageInsightImages: document.getElementById("manageInsightImages"),
  agentDepth: document.getElementById("agentDepth"),
  agentFormat: document.getElementById("agentFormat"),
  agentMetrics: document.getElementById("agentMetrics"),
  agentStage: document.getElementById("agentStage"),
  agentUseImages: document.getElementById("agentUseImages"),
  agentStrictEvidence: document.getElementById("agentStrictEvidence"),
  agentActionable: document.getElementById("agentActionable"),
  runInsight: document.getElementById("runInsight"),
  insightStatus: document.getElementById("insightStatus"),
  agentOutput: document.getElementById("agentOutput"),
  generateReport: document.getElementById("generateReport"),
  downloadMarkdown: document.getElementById("downloadMarkdown"),
  printReport: document.getElementById("printReport"),
  reportStatus: document.getElementById("reportStatus"),
  reportText: document.getElementById("reportText"),
  resetData: document.getElementById("resetData"),
  saveProject: document.getElementById("saveProject"),
};

function toNumber(value, fallback = 0) {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : fallback;
}

function getProject() {
  return {
    experimentName: document.getElementById("experimentName").value.trim(),
    title: document.getElementById("paperTitle").value.trim(),
    type: document.getElementById("taskType").value,
    dataset: document.getElementById("dataset").value.trim(),
    metrics: document.getElementById("metrics").value.trim(),
    owner: document.getElementById("owner").value.trim(),
    idea: document.getElementById("idea").value.trim(),
    literatureField: document.getElementById("literatureField").value,
    literatureVenues: LiteraturePreferences.parseVenues(document.getElementById("literatureVenues").value),
    question: document.getElementById("agentQuestion").value.trim(),
    agentMode: activeAgentMode,
    agentLabel: agentModes[activeAgentMode]?.label || "实验分析 Agent",
    ...(typeof versionsFor === "function" ? { versions: versionsFor(), selectedVersion: activeVersion } : {}),
    ...(typeof currentExperiment === "function" ? { metricDefinitions: currentExperiment().metricDefinitions || [] } : {}),
  };
}

function setProject(project) {
  document.getElementById("experimentName").value = project.experimentName;
  document.getElementById("paperTitle").value = project.title;
  document.getElementById("taskType").value = project.type;
  document.getElementById("dataset").value = project.dataset;
  document.getElementById("metrics").value = project.metrics;
  document.getElementById("owner").value = project.owner;
  document.getElementById("idea").value = project.idea;
  const preference = LiteraturePreferences.normalize(project);
  document.getElementById("literatureField").value = preference.field;
  document.getElementById("literatureVenues").value = preference.venues.join(", ");
  document.getElementById("lineageVenueOverride").value = "";
  document.getElementById("lineageSourceScope").value = "expand";
  updateLineageSourceSettings();
  updateProjectTitle();
}

function updateLineageSourceSettings() {
  const field = document.getElementById("literatureField").value;
  const venues = LiteraturePreferences.parseVenues(document.getElementById("literatureVenues").value);
  document.getElementById("lineageProjectSources").textContent = `${LiteraturePreferences.presets[field]?.label || "自定义"} · ${venues.join("、") || "未设置来源"}`;
}
document.getElementById("literatureField").addEventListener("change", event => {
  document.getElementById("literatureVenues").value = LiteraturePreferences.presets[event.target.value].venues.join(", ");
  updateLineageSourceSettings();
});
document.getElementById("literatureVenues").addEventListener("input", updateLineageSourceSettings);

function getInitials(name) {
  const trimmed = (name || "Researcher").trim();
  const ascii = trimmed.match(/[a-zA-Z]/g);
  if (ascii?.length) return ascii.slice(0, 2).join("").toUpperCase();
  return Array.from(trimmed).slice(0, 2).join("") || "R";
}

function closeProfileEditor() {
  els.profileForm.hidden = true;
  els.profileDetails.hidden = false;
  els.editProfile.hidden = false;
}

function formatLoginTime() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function getTotalRuns() {
  return experiments.reduce((total, item) => total + (item.runs?.length || 0), 0);
}

function renderProfile() {
  const activeExperiment = experiments.find((item) => item.id === activeExperimentId) || experiments[0];
  els.currentUser.textContent = currentUserProfile.name;
  els.headerAvatar.textContent = getInitials(currentUserProfile.name);
  els.userMenuTrigger.setAttribute("aria-label", `${currentUserProfile.name}的用户菜单`);
  els.userAvatar.textContent = getInitials(currentUserProfile.name);
  els.profileName.textContent = currentUserProfile.name;
  els.profileRole.textContent = `${currentUserProfile.org} · Deep Learning Workspace`;
  els.profileUsername.textContent = currentUserProfile.name;
  els.profileEmail.textContent = currentUserProfile.email;
  els.profileOrg.textContent = currentUserProfile.org;
  els.profileLastLogin.textContent = currentUserProfile.lastLogin;
  els.profileProjectCount.textContent = String(experiments.length);
  els.profileRunTotal.textContent = String(getTotalRuns());
  els.profileReportCount.textContent = String(experiments.filter(item => item.reportGeneratedAt || item.reportDraftEdited).length);
  els.profileActivity.innerHTML = [
    {
      time: "01",
      title: "保留每次验证的上下文",
      desc: "为不同思路建立版本分支，记录配置、数据集和修改内容。",
    },
    {
      time: "02",
      title: "让结果具备可比性",
      desc: "补齐 Seed、对照关系和成本指标，再比较性能与稳定性。",
    },
    {
      time: "03",
      title: "把异常转成一个可验证的问题",
      desc: "在数据发现中保留证据，记录假设，安排下一轮验证。",
    },
  ]
    .map(
      (item) => `
        <article class="activity-item">
          <time>${item.time}</time>
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <span>${escapeHtml(item.desc)}</span>
          </div>
        </article>
      `,
    )
    .join("");
}

function setAuthMode(mode) {
  const isRegister = mode === "register";
  els.loginForm.classList.toggle("is-register", isRegister);
  els.loginScreen.classList.toggle("register-mode", isRegister);
  els.authSwitches.forEach((button) => button.classList.toggle("active", button.dataset.authMode === mode));
  els.registerOnly.forEach((item) => item.classList.toggle("hidden", !isRegister));
  els.authTitle.textContent = isRegister ? "创建实验账号" : "登录实验空间";
  els.authHint.textContent = isRegister
    ? "创建账号，开始整理你的实验。"
    : "欢迎回来，继续你的实验与发现。";
  document.getElementById("authStatus").textContent = isRegister
    ? "密码至少 8 位。实验记录将保存在此账号。"
    : "新用户请先注册账号。";
  els.authSubmit.textContent = isRegister ? "创建并进入" : "进入实验空间";
}

function closeUserMenu(restoreFocus = false) {
  if (els.userMenu.hidden) return;
  els.userMenu.hidden = true;
  els.userMenuTrigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) els.userMenuTrigger.focus();
}

function openUserMenu() {
  els.userMenu.hidden = false;
  els.userMenuTrigger.setAttribute("aria-expanded", "true");
  els.profileMenuItem.focus();
}

function switchView(target) {
  closeUserMenu();
  els.navItems.forEach((nav) => nav.classList.toggle("active", nav.dataset.target === target));
  els.views.forEach((view) => view.classList.toggle("active", view.id === target));
  const titles = {
    profile: ["User Workspace", "个人主页"],
    overview: ["Experiment Workspace", getProject().experimentName || "工作台"],
    project: ["Project Profile", "实验项目"],
    runs: ["Experiment Records", "实验管理"],
    discovery: ["Data Discovery", "实验数据发现"],
    insight: ["Research Agent", "实验洞察"],
    evidence: ["Claim Review", "结论核验"],
    report: ["Report Draft", "报告草稿"],
  };
  const [eyebrow, title] = titles[target] || titles.overview;
  els.pageEyebrow.textContent = eyebrow;
  els.pageEyebrow.classList.toggle("hidden", !eyebrow);
  els.pageTitle.textContent = title;
  if (target === "profile") renderProfile();
  if (target === "project" && typeof renderPaperLineage === "function") renderPaperLineage();
  if (target === "insight" && typeof renderInsightFocus === "function") renderInsightFocus();
  if (target === "insight" && typeof loadAnalysisHistory === "function" && typeof workspaceReady !== "undefined" && workspaceReady) loadAnalysisHistory();
  if (target === "evidence") renderEvidenceChain();
  if (target === "overview") window.setTimeout(rerenderAll, 30);
  if (target === "discovery" && typeof renderDiscovery === "function") renderDiscovery();
}

function saveActiveExperiment() {
  const index = experiments.findIndex((item) => item.id === activeExperimentId);
  if (index < 0) return;
  experiments[index] = {
    ...experiments[index],
    ...getProject(),
    records: runs.length,
    runs: [...runs],
  };
  if (typeof persistWorkspace === "function") persistWorkspace();
}

function createEmptyExperiment() {
  return {
    id: `exp-${crypto.randomUUID()}`,
    experimentName: "新实验",
    title: "",
    type: "Computer Vision",
    dataset: "",
    metrics: "Accuracy, F1, Loss",
    owner: els.currentUser.textContent || "Researcher",
    idea: "",
    records: 0,
    runs: [],
  };
}

let pendingDeleteExperimentId = null;

function openDeleteExperiment(id) {
  const experiment = experiments.find(item => item.id === id);
  if (!experiment) return;
  pendingDeleteExperimentId = id;
  document.getElementById("deleteExperimentDescription").textContent = `确定删除「${experiment.experimentName || "未命名实验"}」及其 ${experiment.runs.length} 条实验记录吗？`;
  document.getElementById("deleteExperimentHint").textContent = experiments.length === 1
    ? "这是最后一个实验。删除后会建立一个空白实验。此操作无法撤销。"
    : "该实验的版本、指标和研究线索也会一起删除。此操作无法撤销。";
  document.getElementById("deleteExperimentDialog").showModal();
}

function deleteExperiment() {
  const id = pendingDeleteExperimentId;
  const experiment = experiments.find(item => item.id === id);
  if (!experiment) return;
  fetch(`/api/media?experimentId=${encodeURIComponent(id)}`,{method:"DELETE"}).catch(() => {});
  saveActiveExperiment();
  if (typeof stopSync === "function") stopSync(id);
  if (typeof pendingImport !== "undefined" && pendingImport?.experimentId === id) pendingImport = null;
  experiments = experiments.filter(item => item.id !== id);
  if (!experiments.length) experiments = [createEmptyExperiment()];
  if (id === activeExperimentId) {
    const next = experiments[0];
    activeExperimentId = next.id;
    activeGroup = "all";
    if (typeof activeVersion !== "undefined") activeVersion = "all";
    runs = [...next.runs];
    document.getElementById("runSearch").value = "";
    setProject(next);
  }
  document.getElementById("experimentSearch").value = "";
  document.getElementById("deleteExperimentDialog").close();
  pendingDeleteExperimentId = null;
  rerenderAll();
  renderInsight();
  generateReport();
  document.getElementById("experimentActionStatus").textContent = `已删除「${experiment.experimentName || "未命名实验"}」。`;
}

function renderExperimentList() {
  els.experimentList.innerHTML = experiments
    .map(
      (item) => `
        <div class="experiment-row">
          <button class="experiment-card ${item.id === activeExperimentId ? "active" : ""}" data-experiment-id="${escapeHtml(item.id)}">
            <strong>${escapeHtml(item.experimentName)}</strong>
            <span>${escapeHtml(item.dataset || "未填写数据集")}</span>
            <small>${item.runs.length} 条记录</small>
          </button>
          <button class="experiment-delete" type="button" data-delete-experiment="${escapeHtml(item.id)}" aria-label="删除实验 ${escapeHtml(item.experimentName || "未命名实验")}">删除</button>
        </div>
      `,
    )
    .join("");

  els.experimentList.querySelectorAll(".experiment-card").forEach((card) => {
    card.addEventListener("click", () => {
      if (typeof selectExperiment === "function") { selectExperiment(card.dataset.experimentId); return; }
      saveActiveExperiment();
      activeExperimentId = card.dataset.experimentId;
      const selected = experiments.find((item) => item.id === activeExperimentId);
      if (selected) {
        runs = [...selected.runs];
        activeGroup = "all";
        els.segments.forEach((segment) => segment.classList.toggle("active", segment.dataset.group === "all"));
        setProject(selected);
      }
      renderExperimentList();
      rerenderAll();
      generateReport();
      renderInsight();
    });
  });
  els.experimentList.querySelectorAll(".experiment-delete").forEach(button => {
    button.addEventListener("click", () => openDeleteExperiment(button.dataset.deleteExperiment));
  });
  const search = document.getElementById("experimentSearch")?.value.trim().toLowerCase() || "";
  els.experimentList.querySelectorAll(".experiment-row").forEach(row => { row.hidden = !row.querySelector(".experiment-card").textContent.toLowerCase().includes(search); });
}

document.getElementById("cancelDeleteExperiment").addEventListener("click", () => document.getElementById("deleteExperimentDialog").close());
document.getElementById("deleteExperimentDialog").addEventListener("close", () => { pendingDeleteExperimentId = null; });
document.getElementById("confirmDeleteExperiment").addEventListener("click", deleteExperiment);

function getVisibleRuns() {
  const search = document.getElementById("runSearch")?.value.trim().toLowerCase() || "";
  return runs.filter(run => (typeof matchesActiveVersion !== "function" || matchesActiveVersion(run)) && (activeGroup === "all" || (typeof groupIncludes === "function" ? groupIncludes(activeGroup, run.group) : run.group === activeGroup)) && `${run.experiment} ${run.model} ${run.note}`.toLowerCase().includes(search));
}

function getBestRun(scope = runs) {
  scope = scope.filter(run => Number.isFinite(run.accuracy));
  if (!scope.length) return null;
  return scope.reduce((best, run) => (run.accuracy > best.accuracy ? run : best), scope[0]);
}

function getBestMainRun() {
  const mainRuns = runs.filter((run) => typeof groupIncludes === "function" ? groupIncludes("main", run.group) : run.group === "main");
  return getBestRun(mainRuns.length ? mainRuns : runs);
}

function getBestBaselineRun() {
  return runs.find((run) => run.uid === experiments.find((item) => item.id === activeExperimentId)?.baselineUid) || null;
}

function groupTag(group) {
  const label = typeof typePath === "function" ? typePath(group) : groupLabels[group] || group;
  return `<span class="tag ${["main", "ablation", "robustness"].includes(group) ? group : "custom"}">${escapeHtml(label)}</span>`;
}

function renderTable() {
  const visibleRuns = getVisibleRuns();
  const definitions = MetricSchema.definitions(typeof currentExperiment === "function" ? currentExperiment() : {}).filter(d => ["accuracy", "f1", "loss"].includes(d.id) || d.id.startsWith("m_") || runs.some(r => Number.isFinite(MetricSchema.value(r, d.id))));
  const header = els.runsBody.closest("table").querySelector("thead tr");
  header.querySelectorAll(".run-metric-header").forEach(cell => cell.remove());
  for (const d of definitions) { const cell = document.createElement("th"); cell.className = "run-metric-header"; cell.textContent = `${d.name}${d.unit ? ` (${d.unit})` : ""} ${d.direction === 1 ? "↑" : "↓"}`; header.insertBefore(cell, header.lastElementChild); }
  if (!visibleRuns.length) {
    els.runsBody.innerHTML = `<tr><td colspan="${definitions.length + 9}">${runs.length ? "当前版本或类型下没有记录，可导入新结果或将已有记录移至该版本。" : "当前实验还没有记录，点击「导入数据」开始。"}</td></tr>`;
    window.syncRunSelectionBar?.();
    return;
  }

  els.runsBody.innerHTML = visibleRuns
    .map(
      (run) => `
        <tr>
          <td><input type="checkbox" class="run-select" data-index="${runs.indexOf(run)}" aria-label="选择 ${escapeHtml(run.experiment)}" /></td>
          <td><button type="button" class="run-detail-link" data-run-detail="${escapeHtml(run.uid)}">${escapeHtml(run.experiment)}</button></td>
          <td><span class="version-tag">${escapeHtml(typeof versionPath === "function" ? versionPath(run.version_id) : "初始版本")}</span></td>
          <td>${groupTag(run.group)}</td>
          <td>${escapeHtml(run.model)}</td>
          <td>${escapeHtml(run.lr)}</td>
          <td>${escapeHtml(run.batch)}</td>
          <td>${escapeHtml(run.seed)}</td>
          ${definitions.map(d => `<td>${escapeHtml(MetricSchema.format(MetricSchema.value(run, d.id), d))}</td>`).join("")}
          <td>${escapeHtml(run.note)}</td>
        </tr>
      `,
    )
    .join("");
  window.syncRunSelectionBar?.();
}

function renderMetrics() {
  const project = experiments.find((item) => item.id === activeExperimentId);
  const assessment = ResearchReview.review(project, runs, project?.images || []);
  const { best, baseline, comparison, tasks } = assessment;
  els.baselineSelect.innerHTML = `<option value="">选择一条对照记录</option>` + runs.filter((run) => Number.isFinite(run.accuracy)).map((run) => `<option value="${escapeHtml(run.uid)}">${escapeHtml(run.model)} · ${escapeHtml(run.experiment)} · ${run.accuracy.toFixed(1)}%</option>`).join("");
  els.baselineSelect.value = baseline?.uid || "";
  els.baselineHelp.textContent = baseline ? `已选 ${baseline.model}；对比前核验数据集、划分和 Seed。` : "由你指定基线，系统不会按模型名称猜测。";
  els.runCount.textContent = String(runs.length);
  els.bestAcc.textContent = best ? `${best.accuracy.toFixed(1)}%` : "—";
  els.bestModel.textContent = best?.model || "暂无有效记录";
  els.mainGain.textContent = comparison.comparable && comparison.delta !== null ? `${comparison.delta >= 0 ? "+" : ""}${comparison.delta.toFixed(1)} pp` : "—";
  els.mainGainNote.textContent = comparison.comparable ? `相对 ${baseline.model} · 百分点` : comparison.delta !== null ? `差值 ${comparison.delta >= 0 ? "+" : ""}${comparison.delta.toFixed(1)} pp · 条件待核验` : "尚无可比对照";
  els.pendingCount.textContent = String(tasks.length);
  els.quickInsights.innerHTML = tasks.length ? tasks.map((task) => `<li><button type="button" data-review-target="${task.target}"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(task.detail)}</span><i aria-hidden="true">↗</i></button></li>`).join("") : `<li class="review-complete">当前记录的基础证据已齐备，可以继续检查图像与论文主张。</li>`;
}

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * scale);
  canvas.height = Math.floor((rect.height || 320) * scale);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { ctx, width: rect.width, height: rect.height || 320 };
}

const chartThemes = {
  paper: {
    bg: ["#fffdf8", "#f4efe6"],
    ink: "#18202d",
    muted: "#667085",
    grid: "#ded8ce",
    palette: ["#1f2937", "#287f78", "#b88746", "#5b6472", "#8a6f45"],
  },
  teal: {
    bg: ["#f5fbfa", "#e8f4f1"],
    ink: "#12323a",
    muted: "#60747a",
    grid: "#c9deda",
    palette: ["#0f766e", "#14b8a6", "#155e75", "#64748b", "#2f7d5d"],
  },
  gold: {
    bg: ["#fffaf0", "#f3ead9"],
    ink: "#29221a",
    muted: "#756755",
    grid: "#e4d2b8",
    palette: ["#1f2937", "#b88746", "#d6a85d", "#7c5b2f", "#2f7d5d"],
  },
  mono: {
    bg: ["#ffffff", "#f4f4f4"],
    ink: "#111827",
    muted: "#6b7280",
    grid: "#d1d5db",
    palette: ["#111827", "#374151", "#6b7280", "#9ca3af", "#4b5563"],
  },
};

function getChartOptions() {
  return {
    metric: els.metricSelect.value,
    type: els.chartType?.value || "bar",
    theme: chartThemes[els.chartTheme?.value] || chartThemes.paper,
    sort: els.chartSort?.value || "best",
    labels: els.chartLabels?.checked !== false,
  };
}

function metricLabel(metric) {
  return MetricSchema.definition(typeof currentExperiment === "function" ? currentExperiment() : {}, metric)?.name || metric;
}

function formatMetricValue(metric, value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  if (metric === "loss") return toNumber(value).toFixed(2);
  if (metric === "params") return `${toNumber(value).toFixed(1)}M`;
  if (["accuracy", "f1"].includes(metric)) return `${toNumber(value).toFixed(1)}%`;
  return MetricSchema.format(value, MetricSchema.definition(typeof currentExperiment === "function" ? currentExperiment() : {}, metric));
}

function getChartRuns(metric, sort) {
  const direction = -MetricSchema.definition(typeof currentExperiment === "function" ? currentExperiment() : {}, metric).direction;
  const list = getVisibleRuns().filter((run) => Number.isFinite(toNumber(MetricSchema.value(run, metric), NaN)));
  if (sort === "original") return list;
  if (sort === "group") {
    const order = { main: 0, ablation: 1, robustness: 2, custom: 3 };
    return [...list].sort((a, b) => (order[a.group] ?? 9) - (order[b.group] ?? 9) || direction * (toNumber(MetricSchema.value(a, metric)) - toNumber(MetricSchema.value(b, metric))));
  }
  return [...list].sort((a, b) => direction * (toNumber(MetricSchema.value(a, metric)) - toNumber(MetricSchema.value(b, metric))));
}

function paintChartBackground(ctx, width, height, theme) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.bg[0]);
  bg.addColorStop(1, theme.bg[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "rgba(24, 32, 45, 0.08)";
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawChartTitle(ctx, width, theme, metric) {
  const projectName = getProject().experimentName || "实验指标对比";
  ctx.fillStyle = theme.ink;
  ctx.font = "700 16px Microsoft YaHei, sans-serif";
  ctx.fillText(`${metricLabel(metric)} 指标对比`, 24, 30);
  ctx.fillStyle = theme.muted;
  ctx.font = "12px Microsoft YaHei, sans-serif";
  ctx.fillText(projectName, 24, 50);
  ctx.textAlign = "right";
  ctx.fillText(new Date().toLocaleDateString("zh-CN"), width - 24, 30);
  ctx.textAlign = "left";
}
function chartMaximum(metric, rawMax, min) {
  const definition = MetricSchema.definition(typeof currentExperiment === "function" ? currentExperiment() : {}, metric);
  if (definition?.unit === "%" && min >= 0 && rawMax <= 100) return 100;
  return rawMax + Math.max((rawMax - min) * .15, .01);
}

function colorForRun(theme, run, index) {
  if (run.group === "ablation") return theme.palette[2] || theme.palette[index % theme.palette.length];
  if (run.group === "robustness") return theme.palette[4] || theme.palette[index % theme.palette.length];
  return theme.palette[index % theme.palette.length];
}

function drawVerticalBars(ctx, width, height, runsForChart, options) {
  const { metric, theme, labels } = options;
  const padding = { top: 78, right: 28, bottom: 82, left: 62 };
  const values = runsForChart.map((run) => toNumber(MetricSchema.value(run, metric)));
  const min = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const max = chartMaximum(metric, rawMax, min);
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  ctx.strokeStyle = theme.grid;
  ctx.fillStyle = theme.muted;
  ctx.font = "12px Microsoft YaHei, sans-serif";
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (chartH / 4) * i;
    const tick = max - ((max - min) / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
    ctx.fillText(formatMetricValue(metric, tick), 10, y + 4);
  }

  const gap = Math.max(8, Math.min(16, chartW / Math.max(12, runsForChart.length * 4)));
  const barW = Math.max(22, (chartW - gap * (runsForChart.length - 1)) / runsForChart.length);
  runsForChart.forEach((run, index) => {
    const value = toNumber(MetricSchema.value(run, metric));
    const x = padding.left + index * (barW + gap);
    const zeroY = padding.top + max / (max - min) * chartH;
    const valueY = padding.top + (max - value) / (max - min) * chartH;
    const barH = Math.max(2, Math.abs(zeroY - valueY));
    const y = Math.min(zeroY, valueY);
    const gradient = ctx.createLinearGradient(0, y, 0, y + barH);
    const color = colorForRun(theme, run, index);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, theme.ink);
    ctx.fillStyle = gradient;
    drawRoundedRect(ctx, x, y, barW, barH, 6);
    ctx.fill();
    if (labels) {
      ctx.fillStyle = theme.ink;
      ctx.font = "700 12px Microsoft YaHei, sans-serif";
      ctx.fillText(formatMetricValue(metric, value), x, Math.max(70, y - 8));
    }
    ctx.save();
    ctx.translate(x + barW / 2, height - 55);
    ctx.rotate(-Math.PI / 5);
    ctx.textAlign = "right";
    ctx.fillStyle = theme.muted;
    ctx.font = "12px Microsoft YaHei, sans-serif";
    ctx.fillText(run.model, 0, 0);
    ctx.restore();
  });
}

function drawHorizontalBars(ctx, width, height, runsForChart, options) {
  const { metric, theme, labels } = options;
  const padding = { top: 78, right: 72, bottom: 28, left: 150 };
  const visible = runsForChart.slice(0, 8);
  const values = visible.map((run) => toNumber(MetricSchema.value(run, metric)));
  const min = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const max = chartMaximum(metric, rawMax, min);
  const chartW = width - padding.left - padding.right;
  const rowH = (height - padding.top - padding.bottom) / Math.max(visible.length, 1);

  visible.forEach((run, index) => {
    const y = padding.top + index * rowH + rowH * 0.22;
    const value = toNumber(MetricSchema.value(run, metric));
    const barW = Math.max(2, Math.abs(value) / (max - min) * chartW);
    const barX = padding.left + (Math.min(value, 0) - min) / (max - min) * chartW;
    ctx.fillStyle = theme.muted;
    ctx.font = "12px Microsoft YaHei, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(run.model, padding.left - 14, y + rowH * 0.35);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(255,255,255,.64)";
    ctx.fillRect(padding.left, y, chartW, rowH * 0.46);
    const gradient = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    gradient.addColorStop(0, colorForRun(theme, run, index));
    gradient.addColorStop(1, theme.ink);
    ctx.fillStyle = gradient;
    drawRoundedRect(ctx, barX, y, barW, rowH * 0.46, 7);
    ctx.fill();
    if (labels) {
      ctx.fillStyle = theme.ink;
      ctx.font = "700 12px Microsoft YaHei, sans-serif";
      ctx.fillText(formatMetricValue(metric, value), barX + barW + 8, y + rowH * 0.33);
    }
  });
}

function drawRadarChart(ctx, width, height, runsForChart, options) {
  const { metric, theme, labels } = options;
  const visible = runsForChart.slice(0, 6);
  const centerX = width / 2;
  const centerY = height / 2 + 22;
  const radius = Math.min(width, height) * 0.29;
  const values = visible.map((run) => toNumber(MetricSchema.value(run, metric)));
  const min = Math.min(0, ...values);
  const max = chartMaximum(metric, Math.max(...values, 0), min);

  ctx.strokeStyle = theme.grid;
  ctx.fillStyle = theme.muted;
  ctx.font = "12px Microsoft YaHei, sans-serif";
  for (let level = 1; level <= 4; level += 1) {
    ctx.beginPath();
    visible.forEach((_, index) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / visible.length;
      const r = (radius * level) / 4;
      const x = centerX + Math.cos(angle) * r;
      const y = centerY + Math.sin(angle) * r;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }

  visible.forEach((run, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / visible.length;
    const x = centerX + Math.cos(angle) * (radius + 32);
    const y = centerY + Math.sin(angle) * (radius + 32);
    ctx.textAlign = x < centerX - 4 ? "right" : x > centerX + 4 ? "left" : "center";
    ctx.fillStyle = theme.muted;
    ctx.fillText(run.model, x, y);
  });
  ctx.textAlign = "left";

  ctx.beginPath();
  values.forEach((value, index) => {
    const score = MetricSchema.definition(currentExperiment(), metric).direction === -1 ? 1 - (value - min) / (max - min) : (value - min) / (max - min);
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / visible.length;
    const x = centerX + Math.cos(angle) * radius * Math.max(0.06, score);
    const y = centerY + Math.sin(angle) * radius * Math.max(0.06, score);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(40, 127, 120, 0.18)";
  ctx.strokeStyle = theme.palette[0];
  ctx.lineWidth = 3;
  ctx.fill();
  ctx.stroke();

  if (labels) {
    values.forEach((value, index) => {
      const score = MetricSchema.definition(currentExperiment(), metric).direction === -1 ? 1 - (value - min) / (max - min) : (value - min) / (max - min);
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / visible.length;
      const x = centerX + Math.cos(angle) * radius * Math.max(0.06, score);
      const y = centerY + Math.sin(angle) * radius * Math.max(0.06, score);
      ctx.fillStyle = theme.ink;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "700 12px Microsoft YaHei, sans-serif";
      ctx.fillText(formatMetricValue(metric, value), x + 7, y - 7);
    });
  }
}

function drawBarChart() {
  const options = getChartOptions();
  const chartRuns = getChartRuns(options.metric, options.sort);
  const { ctx, width, height } = setupCanvas(els.barChart);
  ctx.clearRect(0, 0, width, height);
  paintChartBackground(ctx, width, height, options.theme);
  drawChartTitle(ctx, width, options.theme, options.metric);
  if (!chartRuns.length) {
    ctx.fillStyle = options.theme.muted;
    ctx.font = "14px Microsoft YaHei, sans-serif";
    ctx.fillText("暂无可绘制数据", 24, 92);
    return;
  }
  if (options.type === "horizontal") drawHorizontalBars(ctx, width, height, chartRuns, options);
  else if (options.type === "radar") drawRadarChart(ctx, width, height, chartRuns, options);
  else drawVerticalBars(ctx, width, height, chartRuns, options);
}

function drawLineChart() {
  els.lineChart.hidden = true;
  const images = imagesForActiveExperiment();
  const curve = images.find((image) => /训练曲线/i.test(image.kind));
  els.lineChartState.innerHTML = curve
    ? `<img src="${escapeHtml(curve.dataUrl)}" alt="${escapeHtml(curve.name)}" /><span>${escapeHtml(curve.name)}${curve.runUid ? " · 已关联实验记录" : " · 未关联实验记录"}</span>`
    : `<div class="chart-empty"><strong>还没有真实训练曲线</strong><p>添加训练曲线图像并关联到对应记录后，才会在这里展示。</p><button type="button" data-review-target="images" class="secondary-button">添加图像材料</button></div>`;
}

function renderInsight() {
  lastAgentResult = null;
  document.getElementById("openInsightReader").disabled = false;
  if (typeof clearInsightLineage === "function") clearInsightLineage();
  const project = getProject();
  const review = ResearchReview.review(experiments.find(item => item.id === activeExperimentId), runs, imagesForActiveExperiment());
  const { best, baseline, comparison, tasks } = review;
  if (!best || !baseline) {
    els.insightStatus.textContent = !best ? "当前缺少有效主实验结果。" : "请先指定对照基线。";
    els.insightStatus.className = "status-note empty";
    els.agentOutput.innerHTML = `
      <div class="result-block">
        <strong>开始整理证据</strong>
        <p>为“${escapeHtml(project.experimentName)}”补充主实验结果并指定对照基线后，这里会显示可核验的摘要。</p>
      </div>
      <div class="result-block"><strong>下一步</strong><ul>${tasks.map(task => `<li>${escapeHtml(task.title)}：${escapeHtml(task.detail)}</li>`).join("")}</ul></div>
    `;
    return;
  }
  els.insightStatus.textContent = `已整理 ${runs.length} 条实验记录；${comparison.comparable ? "单次对照条件已记录" : "对照条件待核验"}。`;
  els.insightStatus.className = `status-note ${comparison.comparable ? "success" : "empty"}`;
  els.agentOutput.innerHTML = `
    <div class="result-block">
      <strong>记录摘要</strong>
      <p>当前最高 Accuracy 来自“${escapeHtml(best.experiment)}”：${formatMetricValue("accuracy", best.accuracy)}。对照基线为“${escapeHtml(baseline.experiment)}”。${comparison.delta === null ? "尚无可计算的差值。" : `单次记录差值为 ${comparison.delta >= 0 ? "+" : ""}${comparison.delta.toFixed(1)} 个百分点。`}</p>
    </div>
    <div class="result-block">
      <strong>对照核验</strong>
      <p>${comparison.comparable ? "数据集、划分与 Seed 已记录且一致。当前差值仅描述单次实验，仍需多 Seed 复现。" : `暂不确认结果可比：${escapeHtml(comparison.issues.join("、"))}。`}</p>
    </div>
    <div class="result-block">
      <strong>下一步</strong>
      ${tasks.length ? `<ul>${tasks.map(task => `<li>${escapeHtml(task.title)}：${escapeHtml(task.detail)}</li>`).join("")}</ul>` : "<p>当前检查项已补齐，可继续整理消融与稳定性证据。</p>"}
    </div>
  `;
}

function getEvidenceModel() {
  const { claims, review } = EvidenceAudit.audit(experiments.find(item => item.id === activeExperimentId), runs, imagesForActiveExperiment());
  return { claims, best: review.best, baseline: review.baseline, gain: review.comparison.delta ?? 0 };
}

function strengthClass(strength) {
  return strength === "强" ? "strong" : strength === "中" ? "medium" : "weak";
}

function renderEvidenceChain() {
  const { claims } = getEvidenceModel();
  document.getElementById("evidenceSummary").textContent = `${claims.filter(item => item.strength !== "弱").length} / ${claims.length} 项结论有单次实验的初步支持；仍需核对对照条件和重复结果。`;
  els.claimMatrix.innerHTML = claims
    .map(
      (item) => `
        <article class="claim-card ${strengthClass(item.strength)}">
          <div class="claim-card-title">
            <span class="claim-strength">${item.strength === "弱" ? "待核验" : "初步支持"}</span>
            <h3>${escapeHtml(item.claim)}</h3>
          </div>
          <div class="claim-card-fields">
            <div><b>对应记录</b><p>${escapeHtml(item.evidence)}</p>${item.refs?.length ? `<div class="claim-refs">${item.refs.map(ref => `<button type="button" data-evidence-run="${escapeHtml(ref)}">${escapeHtml(ref)} ↗</button>`).join("")}</div>` : ""}</div>
            <div><b>还缺什么</b><p>${escapeHtml(item.gap)}</p></div>
            <div><b>建议补充</b><p>${escapeHtml(item.next)}</p></div>
          </div>
        </article>
      `,
    )
    .join("");
}

els.claimMatrix.addEventListener("click", event => {
  const button = event.target.closest("[data-evidence-run]");
  if (!button) return;
  const run = runs.find(item => (item.id || item.uid) === button.dataset.evidenceRun);
  if (!run) return;
  switchView("runs");
  setManagementTab("records");
  window.openRunDetail?.(run.uid);
});

function setAgentMode(mode, options = {}) {
  if (mode !== activeAgentMode) { activeAnalysisId = ""; renderInsightConversation(); }
  activeAgentMode = agentModes[mode] ? mode : "review";
  document.getElementById("lineageSourceSettings").hidden = activeAgentMode !== "lineage";
  if (activeAgentMode !== "lineage" && typeof clearInsightLineage === "function") clearInsightLineage();
  els.agentModes.forEach((item) => item.classList.toggle("active", item.dataset.agentMode === activeAgentMode));
  if (options.fromOrbit) window.updateAgentOrbitSelection?.(activeAgentMode);
  else window.selectAgentOrbit?.(activeAgentMode);
  if (typeof syncInsightLineageVisibility === "function") syncInsightLineageVisibility();
  document.getElementById("agentQuestion").value = agentModes[activeAgentMode].question;
  els.insightStatus.textContent = `已切换为${agentModes[activeAgentMode].label}。`;
  els.insightStatus.className = "status-note";
}

function getAgentConfig() {
  return {
    depth: els.agentDepth.value,
    format: els.agentFormat.value,
    metrics: els.agentMetrics.value.trim(),
    stage: els.agentStage.value,
    useImages: els.agentUseImages.checked,
    strictEvidence: els.agentStrictEvidence.checked,
    actionable: els.agentActionable.checked,
  };
}

function refreshAgentSettingsSummary() {
  const enabled = [els.agentUseImages, els.agentStrictEvidence, els.agentActionable].filter(input => input.checked).length;
  document.getElementById("agentSettingsSummary").textContent = `${els.agentDepth.value} · ${els.agentFormat.value} · ${els.agentStage.value} · ${enabled} 项偏好`;
}
[els.agentDepth, els.agentFormat, els.agentStage, els.agentUseImages, els.agentStrictEvidence, els.agentActionable].forEach(control => control.addEventListener("change", refreshAgentSettingsSummary));
refreshAgentSettingsSummary();

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInline(value) {
  return DiscoveryMarkdown.linkify(value)
    .replace(/\*\*(.*?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function compressImageFile(file, maxSize = 1400, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("图片解析失败"));
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0, width, height);
        let mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
        let dataUrl = canvas.toDataURL(mimeType, mimeType === "image/png" ? undefined : quality);
        if (dataUrl.length > 550000 && mimeType === "image/png") {
          mimeType = "image/jpeg";
          dataUrl = canvas.toDataURL(mimeType, 0.68);
        }
        if (dataUrl.length > 550000) dataUrl = canvas.toDataURL("image/jpeg", 0.6);
        if (dataUrl.length > 550000) return reject(new Error("图片处理后仍超过大小限制，请缩小分辨率后重试。"));
        mimeType = dataUrl.startsWith("data:image/png") ? "image/png" : "image/jpeg";
        resolve({
          name: file.name,
          mimeType,
          dataUrl,
          width,
          height,
        });
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const imageKinds = ["训练曲线", "混淆矩阵", "可视化样例", "预测结果", "频谱图", "其他材料"];
let materialMediaFilter = "all";
let materialKindFilter = "all";
let activeMedia = [];
let mediaProjectId = "";
let mediaLoadGeneration = 0;
async function refreshMedia() {
  const projectId = activeExperimentId;
  const generation = ++mediaLoadGeneration;
  mediaProjectId = projectId;
  activeMedia = [];
  renderImageMaterials();
  try {
    if (typeof workspaceSaveQueue !== "undefined") await workspaceSaveQueue;
    const response = await fetch(`/api/media?experimentId=${encodeURIComponent(projectId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "材料加载失败。");
    if (generation !== mediaLoadGeneration || activeExperimentId !== projectId) return;
    activeMedia = data.media || [];
    renderImageMaterials();
  } catch (error) {
    if (generation === mediaLoadGeneration) els.imageManagementStatus.textContent = error.message;
  }
}
function imagesForActiveExperiment() {
  return experiments.find((item) => item.id === activeExperimentId)?.images || [];
}
function imagesForAgent() {
  return imagesForActiveExperiment().filter((image, index) => image.useInAgent ?? index < 3).slice(0, 3);
}
function setManagementTab(tab) {
  const images = tab === "images";
  els.recordsTab.classList.toggle("active", !images);
  els.imagesTab.classList.toggle("active", images);
  els.recordsTab.setAttribute("aria-selected", String(!images));
  els.imagesTab.setAttribute("aria-selected", String(images));
  els.recordManagement.hidden = images;
  els.imageManagement.hidden = !images;
  if (images && mediaProjectId !== activeExperimentId) refreshMedia();
}
function renderImageMaterials() {
  const images = imagesForActiveExperiment();
  if (mediaProjectId !== activeExperimentId) {
    activeMedia = [];
    if (typeof workspaceReady !== "undefined" && workspaceReady) queueMicrotask(refreshMedia);
  }
  const media = mediaProjectId === activeExperimentId ? activeMedia : [];
  els.imageCountBadge.textContent = String(images.length + media.length);
  const counts = {all:images.length + media.length,image:images.length,audio:media.filter(item => item.mime.startsWith("audio/")).length,video:media.filter(item => item.mime.startsWith("video/")).length};
  els.materialMediaFilters.innerHTML = [["all","全部"],["image","图片"],["audio","音频"],["video","视频"]].map(([key,label]) => `<button type="button" data-media-filter="${key}" class="${materialMediaFilter === key ? "active" : ""}" aria-pressed="${materialMediaFilter === key}">${label}<span>${counts[key]}</span></button>`).join("");
  const kinds = [...new Set([...imageKinds,...images.map(item => item.kind || "其他材料"),...media.map(item => item.kind || "其他材料")])];
  els.materialKindFilter.innerHTML = `<option value="all">全部用途</option>${kinds.map(kind => `<option value="${escapeHtml(kind)}">${escapeHtml(kind)}</option>`).join("")}`;
  els.materialKindFilter.value = kinds.includes(materialKindFilter) ? materialKindFilter : "all";
  materialKindFilter = els.materialKindFilter.value;
  const visibleImages = images.filter(item => ["all","image"].includes(materialMediaFilter) && (materialKindFilter === "all" || (item.kind || "其他材料") === materialKindFilter));
  const visibleMedia = media.filter(item => ["all",item.mime.split("/")[0]].includes(materialMediaFilter) && (materialKindFilter === "all" || (item.kind || "其他材料") === materialKindFilter));
  visibleImages.sort((a,b) => (a.kind || "其他材料").localeCompare(b.kind || "其他材料","zh-CN"));
  visibleMedia.sort((a,b) => (a.mime.split("/")[0] + a.kind).localeCompare(b.mime.split("/")[0] + b.kind,"zh-CN"));
  const kindList = `<datalist id="materialKindSuggestions">${kinds.map(kind => `<option value="${escapeHtml(kind)}"></option>`).join("")}</datalist>`;
  const recordOptions = item => `<option value="">未关联记录</option>${runs.map(run => `<option value="${escapeHtml(run.uid)}" ${item.runUid === run.uid ? "selected" : ""}>${escapeHtml(run.experiment)} · ${escapeHtml(run.model)} · Seed ${escapeHtml(run.seed)}</option>`).join("")}`;
  els.imageGallery.innerHTML = visibleImages.length || visibleMedia.length ? kindList + visibleImages.map((image,index) => `${index === 0 || image.kind !== visibleImages[index-1].kind ? `<h4 class="material-group-heading">图片 <span>/ ${escapeHtml(image.kind || "其他材料")}</span></h4>` : ""}
    <article class="image-material" data-image-id="${escapeHtml(image.id)}">
      <button type="button" class="material-thumb-button" data-image-action="preview" aria-label="查看图片：${escapeHtml(image.name)}"><img src="${image.dataUrl}" alt="" /></button>
      <div class="image-material-body">
        <strong class="image-material-title" title="${escapeHtml(image.name)}">${escapeHtml(image.name)}</strong>
        <span class="image-material-meta">图片 · ${image.width} × ${image.height}</span>
        <label>用途<input data-image-field="kind" list="materialKindSuggestions" maxlength="40" value="${escapeHtml(image.kind || "其他材料")}" placeholder="填写材料用途" /></label>
        <label>关联实验记录<select data-image-field="runUid">${recordOptions(image)}</select></label>
        <label>备注<input data-image-field="note" maxlength="120" value="${escapeHtml(image.note || "")}" placeholder="例如：第 40 轮训练曲线" /></label>
        <div class="image-material-actions"><label class="image-agent-toggle"><input type="checkbox" data-image-field="useInAgent" ${(image.useInAgent ?? images.indexOf(image) < 3) ? "checked" : ""} /> 用于实验洞察</label><div class="material-card-controls"><button type="button" data-image-action="preview">查看</button><button type="button" data-image-action="download">下载</button><button type="button" data-image-action="delete">删除</button></div></div>
      </div>
    </article>`).join("") + visibleMedia.map((item,index) => `${index === 0 || item.mime.split("/")[0] !== visibleMedia[index-1].mime.split("/")[0] || item.kind !== visibleMedia[index-1].kind ? `<h4 class="material-group-heading">${item.mime.startsWith("audio/") ? "音频" : "视频"} <span>/ ${escapeHtml(item.kind || "其他材料")}</span></h4>` : ""}
    <article class="image-material" data-media-id="${escapeHtml(item.id)}">
      <div class="media-material-preview">${item.mime.startsWith("audio/") ? `<div class="media-material-icon" aria-hidden="true">♫</div><audio controls preload="none" src="/api/media/${escapeHtml(item.id)}"></audio>` : `<video controls preload="metadata" src="/api/media/${escapeHtml(item.id)}"></video>`}</div>
      <div class="image-material-body">
        <strong class="image-material-title" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</strong>
        <span class="image-material-meta">${item.mime.startsWith("audio/") ? "音频" : "视频"} · ${(item.size / 1048576).toFixed(1)} MB</span>
        <label>用途<input data-media-field="kind" list="materialKindSuggestions" maxlength="40" value="${escapeHtml(item.kind)}" placeholder="填写材料用途" /></label>
        <label>关联实验记录<select data-media-field="runUid">${recordOptions(item)}</select></label>
        <label>备注<input data-media-field="note" maxlength="200" value="${escapeHtml(item.note)}" placeholder="记录内容或关键片段" /></label>
        <div class="image-material-actions"><span>归档材料</span><div class="material-card-controls"><button type="button" data-media-action="preview">查看</button><button type="button" data-media-action="download">下载</button><button type="button" data-media-action="delete">删除</button></div></div>
      </div>
    </article>`).join("") : `<div class="image-gallery-empty"><strong>${counts.all ? "没有符合条件的材料" : "还没有实验材料"}</strong><p>${counts.all ? "试试切换媒介或用途筛选。" : "添加图片、音频或视频，并为材料标注用途与关联记录。"}</p></div>`;
  const selectedImages = imagesForAgent();
  els.imagePreview.innerHTML = images.length
    ? `<div class="insight-image-summary"><strong>当前实验已选择 ${selectedImages.length} 张图像用于分析</strong><span>${selectedImages.length ? selectedImages.map((image) => escapeHtml(image.name)).join(" · ") : "可在图像材料中选择，最多 3 张。"}</span></div>`
    : `<div class="insight-image-empty"><div class="insight-image-illustration" aria-hidden="true"><i></i><i></i><i></i></div><div><strong>尚无图像材料</strong><span>可加入训练曲线、混淆矩阵或样例。</span></div></div>`;
}

function extractTags(text) {
  const tags = [];
  [
    /NVIDIA T4/gi,
    /batch\s*=\s*1/gi,
    /σ\s*=\s*\d+/gi,
    /质量\s*=\s*\d+/gi,
    /ratio\s*=\s*[\d.]+/gi,
    /Acc\/F1/gi,
    /Params/gi,
    /FLOPs/gi,
    /ms\/image/gi,
    /5-shot prompt/gi,
  ].forEach((pattern) => {
    (text.match(pattern) || []).forEach((match) => {
      if (!tags.includes(match)) tags.push(match);
    });
  });
  return tags.slice(0, 5);
}

function renderPlanCards(text) {
  const matches = [...text.matchAll(/[（(](\d+)[）)]\s*/g)];
  if (!matches.length) return "";

  const intro = text.slice(0, matches[0].index).trim();
  const cards = matches.map((match, index) => {
    const start = match.index + match[0].length;
    const end = matches[index + 1]?.index ?? text.length;
    const raw = text.slice(start, end).trim().replace(/[；;]\s*$/, "");
    const titleMatch = raw.match(/^\*\*(.*?)\*\*[：:]\s*([\s\S]*)$/);
    const title = titleMatch ? titleMatch[1] : raw.split(/[：:]/)[0].replace(/\*\*/g, "");
    const body = titleMatch ? titleMatch[2] : raw.slice(title.length).replace(/^[：:]\s*/, "");
    const tags = extractTags(body);

    return `
      <article class="plan-card">
        <div class="plan-index">${index + 1}</div>
        <div>
          <h3>${formatInline(title)}</h3>
          <p>${formatInline(body)}</p>
          ${tags.length ? `<div class="plan-tags">${tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
        </div>
      </article>
    `;
  });

  return `${intro ? `<p>${formatInline(intro)}</p>` : ""}<div class="plan-grid">${cards.join("")}</div>`;
}

function renderRichText(text) {
  const planCards = renderPlanCards(text);
  if (planCards) return planCards;

  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1 && lines.every((line) => /^[-•]|\d+[.、]/.test(line))) {
    return `<ul>${lines
      .map((line) => `<li>${formatInline(line.replace(/^[-•]\s*/, "").replace(/^\d+[.、]\s*/, ""))}</li>`)
      .join("")}</ul>`;
  }

  return lines.map((line) => `<p>${formatInline(line)}</p>`).join("");
}

function renderQwenInsight(text, { followupQuestion = "" } = {}) {
  document.getElementById("openInsightReader").disabled = false;
  if (followupQuestion) {
    els.insightStatus.textContent = "追问已回答。";
    els.insightStatus.className = "status-note success";
    els.agentOutput.innerHTML = `<div class="insight-current-question">${escapeHtml(followupQuestion)}</div><div class="result-block insight-followup-answer"><div class="rich-result">${DiscoveryMarkdown.render(text)}</div></div>`;
    return;
  }
  const sections = text
    .split(/\n(?=\s*(?:\d+[.、]|#+)\s*)/)
    .map((section) => section.trim())
    .filter(Boolean);
  const blocks = sections.length ? sections : [text];

  els.insightStatus.textContent = "已调用模型生成洞察。";
  els.insightStatus.className = "status-note success";
  els.agentOutput.innerHTML = blocks
    .map((section) => {
      const lines = section.split(/\n+/).map((line) => line.trim()).filter(Boolean);
      const title = lines[0]?.replace(/^\s*(?:\d+[.、]|#+)\s*/, "") || "分析结果";
      const body = lines.slice(1).join("\n") || section.replace(lines[0] || "", "").trim();
      return `
        <div class="result-block">
          <strong>${formatInline(title)}</strong>
          <div class="rich-result">${renderRichText(body || section)}</div>
        </div>
      `;
    })
    .join("");
}

window.renderQwenInsight = renderQwenInsight;

function renderInsightFocus() {
  const box = document.getElementById("insightFocus");
  const focus = window.insightFindingFocus;
  if (!focus || focus.experimentId !== activeExperimentId) {
    if (focus) document.getElementById("agentQuestion").value = focus.previousQuestion || agentModes[activeAgentMode]?.question || "";
    window.insightFindingFocus = null;
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  box.hidden = false;
  box.innerHTML = `<div><span>当前分析范围 · 数据发现线索</span><strong>${escapeHtml(focus.finding.title)}</strong><small>${focus.finding.evidence.length} 条参与计算的记录 · ${escapeHtml(focus.finding.status || "探索性线索")}</small></div><button type="button" id="clearInsightFocus" class="text-button">改为分析整个实验</button>`;
  document.getElementById("clearInsightFocus").onclick = () => { document.getElementById("agentQuestion").value = focus.previousQuestion || agentModes[activeAgentMode]?.question || ""; window.insightFindingFocus = null; renderInsightFocus(); };
}

function buildLocalAgentText(errorMessage) {
  if (activeAgentMode === "lineage") return `1. 文献关联未完成\n${errorMessage}。本次没有生成可核对的参考文献—创新建议—技术关系。\n\n2. 可继续操作\n检查论文标题、研究 Idea 和模型连接后重新运行。平台不会在本地演示输出中编造论文。`;
  const focus = window.insightFindingFocus?.experimentId === activeExperimentId ? window.insightFindingFocus.finding : null;
  if (focus) return `1. 已记录的现象\n${focus.observation}\n\n2. 证据范围\n本地演示输出仅依据「${focus.title}」关联的 ${focus.evidence.length} 条记录。${focus.limits.join("；")}\n\n3. 待验证解释\n${focus.hypothesis}\n\n4. 下一步验证\n${focus.plan}\n\n模型接口暂不可用：${errorMessage}。以上为已保存的规则计算与候选解释，不是模型生成的结论。`;
  const { claims } = getEvidenceModel();
  const supported = claims.filter(item => item.strength !== "弱");
  const pending = claims.filter(item => item.strength === "弱");
  const reason = `模型接口暂不可用：${errorMessage}。以下是依据已归档记录计算的本地核验结果。`;
  if (activeAgentMode === "roadmap") return `1. 当前任务\n${reason}\n\n2. 优先补实验\n${claims.map((item, index) => `${index + 1}. ${item.next}（${item.claim}）`).join("\n")}\n\n3. 记录要求\n每条新增记录填写数据集、划分、Seed、配置和明确的对照 ID。`;
  if (activeAgentMode === "reviewer") return `1. 当前核验状态\n${reason}已有初步支持 ${supported.length} 项，待核验 ${pending.length} 项。\n\n2. 可能受到质疑的证据缺口\n${pending.map(item => `- ${item.claim}：${item.gap}`).join("\n") || "暂无待核验项"}\n\n3. 回应准备\n${pending.map(item => `- ${item.next}`).join("\n") || "补充独立复现与测量协议"}`;
  if (activeAgentMode === "evidence") return `1. 证据映射\n${reason}\n${claims.map(item => `- ${item.claim}｜${item.strength === "弱" ? "待核验" : "初步支持"}｜记录 ${item.refs?.join("、") || "—"}`).join("\n")}\n\n2. 证据边界\n${claims.map(item => `- ${item.claim}：${item.gap}`).join("\n")}`;
  return `1. 记录概况\n${reason}当前有 ${runs.length} 条实验记录，${supported.length} 项主张获得初步支持。\n\n2. 可追溯证据\n${claims.map(item => `- ${item.claim}：${item.evidence}`).join("\n")}\n\n3. 待补条件\n${pending.map(item => `- ${item.claim}：${item.gap}`).join("\n") || "仍需独立复现"}\n\n4. 下一轮计划\n${pending.map(item => `- ${item.next}`).join("\n") || "继续复现并归档测量协议"}`;
}

async function requestQwenInsight({ onProgress = () => {}, onDelta = () => {}, questionOverride, parentAnalysisId = "" } = {}) {
  const focus = window.insightFindingFocus?.experimentId === activeExperimentId ? window.insightFindingFocus.finding : null;
  const scopedRuns = focus ? focus.evidence : runs;
  const imageIds = new Set(scopedRuns.map(run => run.uid));
  const response = await fetch("/api/insight", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept":"text/event-stream" },
    body: JSON.stringify({
      experimentId: activeExperimentId,
      project: { ...getProject(), baselineUid: currentExperiment()?.baselineUid || "" },
      runs: scopedRuns,
      findingContext: focus ? { id: focus.id, title: focus.title, observation: focus.observation, values: focus.values, limits: focus.limits, hypothesis: focus.hypothesis, plan: focus.plan, metric: focus.metric, cost: focus.cost, settings: focus.settings, signature: focus.signature } : null,
      question: questionOverride ?? document.getElementById("agentQuestion").value.trim(),
      parentAnalysisId,
      agentMode: activeAgentMode,
      literaturePreference: activeAgentMode === "lineage" ? {
        venues: LiteraturePreferences.parseVenues(document.getElementById("lineageVenueOverride").value),
        scope: document.getElementById("lineageSourceScope").value,
      } : undefined,
      agentLabel: agentModes[activeAgentMode]?.label,
      agentConfig: getAgentConfig(),
      images: getAgentConfig().useImages && activeAgentMode !== "lineage" ? imagesForAgent().filter(image => !focus || imageIds.has(image.runUid)) : [],
    }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "模型调用失败");
  }
  if (!response.body) throw new Error("浏览器不支持流式读取模型结果。");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = "", result = null;
  const consume = block => {
    const lines = block.split("\n");
    const type = lines.find(line => line.startsWith("event:"))?.slice(6).trim();
    const data = lines.filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
    if (!type || !data) return;
    const value = JSON.parse(data);
    if (type === "progress") onProgress(value.message);
    else if (type === "delta") onDelta(value.text);
    else if (type === "done") result = value;
    else if (type === "error") throw new Error(value.error || "模型调用失败");
  };
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value,{stream:true});
      buffer = buffer.replace(/\r\n/g,"\n");
      let end;
      while ((end = buffer.indexOf("\n\n")) !== -1) { consume(buffer.slice(0,end)); buffer = buffer.slice(end+2); }
    }
    if (buffer.trim()) consume(buffer);
  } finally { reader.releaseLock(); }
  if (!result) throw new Error("模型连接中断，请重试。");
  return result;
}

async function runInsightWithFeedback({ questionOverride, parentAnalysisId = "" } = {}) {
  window.pinAgentOrbit?.();
  renderInsightFocus();
  const previousOutput = parentAnalysisId ? els.agentOutput.innerHTML : "";
  const original = els.runInsight.textContent;
  els.runInsight.textContent = "生成中...";
  els.runInsight.disabled = true;
  els.runInsight.setAttribute("aria-busy", "true");
  const baseStatus = agentModes[activeAgentMode]?.status || "正在运行 Agent...";
  const config = getAgentConfig();
  const imageNote = config.useImages && activeAgentMode !== "lineage" && imagesForAgent().length ? ` 已纳入 ${imagesForAgent().length} 张图像。` : "";
  els.insightStatus.textContent = `${baseStatus} ${config.depth} · ${config.format}。${imageNote}`;
  els.insightStatus.className = "status-note";
  try {
    const isLineage = activeAgentMode === "lineage" && !parentAnalysisId;
    let partial = "", lastPaint = 0;
    const result = await requestQwenInsight({
      questionOverride, parentAnalysisId,
      onProgress:message => { els.insightStatus.textContent = message; },
      onDelta:chunk => {
        if (isLineage) return;
        partial += chunk;
        if (!els.agentOutput.querySelector(".streaming-insight-text")) els.agentOutput.innerHTML = '<div class="result-block"><strong>正在生成</strong><div class="rich-result streaming-insight-text"></div></div>';
        const now = performance.now();
        if (now - lastPaint > 90) { els.agentOutput.querySelector(".streaming-insight-text").textContent = partial; lastPaint = now; }
      },
    });
    renderQwenInsight(result.text,{followupQuestion:parentAnalysisId ? questionOverride : ""});
    document.getElementById("insightResultScroll").scrollTop = 0;
    if (result.timing) {
      const sources = `优先来源 ${result.retrieval?.preferredCount || 0}、会议 ${result.retrieval?.conferenceCount || 0}、含 arXiv 版本 ${result.retrieval?.arxivCount || 0} 篇`;
      els.insightStatus.textContent = `已生成 · ${isLineage ? `${sources} · 检索 ${(result.timing.searchMs / 1000).toFixed(1)} 秒 · ` : ""}总计 ${(result.timing.totalMs / 1000).toFixed(1)} 秒`;
    }
    if (result.lineage && typeof setInsightLineage === "function") setInsightLineage(result.lineage);
    else if (typeof clearInsightLineage === "function") clearInsightLineage();
    lastAgentResult = { experimentId: activeExperimentId, scope: window.insightFindingFocus?.experimentId === activeExperimentId ? "finding" : "project", records: JSON.stringify(runs), source: "qwen" };
    activeAnalysisId = result.analysis?.id || "";
    activeAnalysisExperimentId = activeExperimentId;
    if (parentAnalysisId) document.getElementById("insightFollowupQuestion").value = "";
    await loadAnalysisHistory();
  } catch (error) {
    if (parentAnalysisId) {
      els.agentOutput.innerHTML = previousOutput;
      els.insightStatus.textContent = error.message;
      els.insightStatus.className = "status-note empty";
      return;
    }
    renderQwenInsight(buildLocalAgentText(error.message));
    if (typeof clearInsightLineage === "function") clearInsightLineage();
    lastAgentResult = { experimentId: activeExperimentId, scope: window.insightFindingFocus?.experimentId === activeExperimentId ? "finding" : "project", records: JSON.stringify(runs), source: "local" };
    els.insightStatus.textContent = `已切换为本地演示输出：${error.message}`;
    els.insightStatus.className = "status-note empty";
  } finally {
    els.runInsight.textContent = original;
    els.runInsight.disabled = false;
    els.runInsight.removeAttribute("aria-busy");
    document.querySelector(".agent-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

let analysisHistory = [];
function renderInsightConversation() {
  const active = activeAnalysisExperimentId === activeExperimentId ? analysisHistory.find(item => item.id === activeAnalysisId) : null;
  const bar = document.getElementById("insightConversationBar"), turns = document.getElementById("insightConversationTurns"), followup = document.getElementById("insightFollowup");
  if (!els.runInsight.disabled) els.runInsight.textContent = active ? "重新分析" : "开始分析";
  bar.hidden = turns.hidden = followup.hidden = !active;
  if (!active) { turns.innerHTML = ""; return; }
  const chain = [], seen = new Set();
  let cursor = active.parentId;
  while (cursor && chain.length < 4 && !seen.has(cursor)) {
    seen.add(cursor);
    const item = analysisHistory.find(entry => entry.id === cursor);
    if (!item) break;
    chain.push(item);
    cursor = item.parentId;
  }
  chain.reverse();
  document.getElementById("insightConversationLabel").textContent = `${agentModes[active.mode]?.label || "实验分析"} · ${chain.length + 1} 轮对话 · ${active.scope === "finding" ? "选中线索" : "整个实验"}`;
  turns.hidden = !chain.length;
  turns.innerHTML = chain.map((item,index) => `<details><summary>${index + 1}. ${escapeHtml(item.question || "初始分析")}</summary><div class="analysis-history-answer">${DiscoveryMarkdown.render(item.answer)}</div></details>`).join("");
  if (globalThis.crypto?.subtle) {
    const project = { ...getProject(), baselineUid: currentExperiment()?.baselineUid || "" };
    const context = { title:project.title,idea:project.idea,experimentName:project.experimentName,dataset:project.dataset,metrics:project.metrics,type:project.type,baselineUid:project.baselineUid,metricDefinitions:project.metricDefinitions,literatureField:project.literatureField,literatureVenues:project.literatureVenues,findingId:window.insightFindingFocus?.experimentId === activeExperimentId ? window.insightFindingFocus.finding.id : "" };
    const hash = value => crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value))).then(bytes => Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,"0")).join(""));
    Promise.all([hash(runs),hash(context)]).then(([recordDigest,contextDigest]) => {
      if (activeAnalysisId !== active.id || activeAnalysisExperimentId !== activeExperimentId) return;
      if (active.recordDigest !== recordDigest || active.contextDigest && active.contextDigest !== contextDigest) {
        followup.hidden = true;
        document.getElementById("insightConversationLabel").textContent = "实验记录或资料已变化，请开始新话题重新分析";
      }
    }).catch(() => {});
  }
}
async function loadAnalysisHistory() {
  const projectId = activeExperimentId;
  const response = await fetch(`/api/analyses?experimentId=${encodeURIComponent(projectId)}`);
  if (!response.ok || projectId !== activeExperimentId) return;
  analysisHistory = (await response.json()).analyses || [];
  renderInsightConversation();
  document.getElementById("analysisHistoryCount").textContent = String(analysisHistory.length);
  document.getElementById("analysisHistoryList").innerHTML = analysisHistory.length ? analysisHistory.map(item => `<button class="analysis-history-item" type="button" data-analysis-open="${escapeHtml(item.id)}"><strong>${escapeHtml(agentModes[item.mode]?.label || "线索解读")}</strong><span>${escapeHtml(new Date(item.createdAt).toLocaleString("zh-CN"))} · ${item.scope === "project" ? "整个实验" : "选中线索"} · ${item.recordRefs.length} 条记录 · ${escapeHtml(item.status)}</span></button>`).join("") : `<p class="help-text">还没有已保存的模型分析。运行 Agent 后会记录所用的证据范围。</p>`;
}
document.getElementById("analysisHistoryList").addEventListener("click", async event => {
  const button = event.target.closest("[data-analysis-open]"); if (!button) return;
  const item = analysisHistory.find(entry => entry.id === button.dataset.analysisOpen); if (!item) return;
  setAgentMode(item.mode);
  activeAnalysisId = item.id;
  activeAnalysisExperimentId = activeExperimentId;
  renderInsightConversation();
  renderQwenInsight(item.answer,{followupQuestion:item.parentId ? item.question : ""});
  document.getElementById("insightResultScroll").scrollTop = 0;
  if (item.lineage && typeof setInsightLineage === "function") { setAgentMode("lineage"); setInsightLineage(item.lineage); }
  else if (typeof clearInsightLineage === "function") clearInsightLineage();
  const detail = document.getElementById("analysisHistoryDetail"); detail.hidden = false;
  detail.innerHTML = `<div class="analysis-history-meta"><strong>${escapeHtml(item.model)} · ${escapeHtml(item.scope === "project" ? "整个实验" : "选中线索")}</strong><span>记录 ${escapeHtml(item.recordRefs.join("、") || "无")} · 图像 ${escapeHtml(item.imageRefs.join("、") || "无")}</span><p>${escapeHtml(item.question || "未填写问题")}</p></div><div class="analysis-history-answer">${DiscoveryMarkdown.render(item.answer)}</div><button type="button" class="secondary-button" id="resumeAnalysis">继续追问这次分析</button><div class="analysis-history-actions"><label>处理状态<select id="analysisStatus"><option>待核验</option><option>采纳</option><option>搁置</option></select></label><label>研究备注<input id="analysisNote" maxlength="2000" value="${escapeHtml(item.note)}" placeholder="为什么采纳或暂缓" /></label><button type="button" class="secondary-button" id="saveAnalysisNote">保存标注</button></div><p id="analysisNoteStatus" role="status"></p>`;
  detail.querySelector("#resumeAnalysis").onclick = () => {
    document.getElementById("insightConversationBar").scrollIntoView({behavior:"smooth",block:"start"});
    if (!document.getElementById("insightFollowup").hidden) document.getElementById("insightFollowupQuestion").focus();
  };
  detail.querySelector("#analysisStatus").value = item.status;
  detail.querySelector("#saveAnalysisNote").onclick = async () => {
    const response = await fetch(`/api/analyses/${encodeURIComponent(item.id)}`, {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:detail.querySelector("#analysisStatus").value,note:detail.querySelector("#analysisNote").value})});
    const data = await response.json();
    detail.querySelector("#analysisNoteStatus").textContent = response.ok ? "标注已保存。" : data.error || "保存失败。";
    if (response.ok) loadAnalysisHistory();
  };
});
document.getElementById("newInsightTopic").addEventListener("click", () => {
  activeAnalysisId = "";
  renderInsightConversation();
  document.getElementById("agentQuestion").focus();
});
document.getElementById("sendInsightFollowup").addEventListener("click", async () => {
  const question = document.getElementById("insightFollowupQuestion").value.trim();
  if (!question || !activeAnalysisId) return;
  const button = document.getElementById("sendInsightFollowup");
  button.disabled = true;
  try { await runInsightWithFeedback({questionOverride:question,parentAnalysisId:activeAnalysisId}); }
  finally { button.disabled = false; }
});
document.getElementById("insightFollowupQuestion").addEventListener("keydown", event => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    document.getElementById("sendInsightFollowup").click();
  }
});
const insightFormPanel = document.querySelector("#insight .agent-layout > .panel:first-child");
const insightResultPanel = document.querySelector("#insight .agent-result");
if (globalThis.ResizeObserver && insightFormPanel && insightResultPanel) {
  new ResizeObserver(() => {
    const height = Math.round(insightFormPanel.getBoundingClientRect().height);
    if (height > 200) insightResultPanel.style.setProperty("--insight-form-height",`${height}px`);
  }).observe(insightFormPanel);
}
document.getElementById("openInsightReader").addEventListener("click", () => {
  const dialog = document.getElementById("insightReader"), body = document.getElementById("insightReaderBody");
  body.replaceChildren();
  const turns = document.getElementById("insightConversationTurns");
  if (!turns.hidden && turns.childElementCount) {
    const history = document.createElement("div");
    history.className = "insight-conversation-turns";
    history.append(...Array.from(turns.children,child => child.cloneNode(true)));
    body.append(history);
  }
  body.append(...Array.from(els.agentOutput.children,child => child.cloneNode(true)));
  document.getElementById("insightReaderTitle").textContent = agentModes[activeAgentMode]?.label || "分析详情";
  dialog.showModal();
});
document.getElementById("closeInsightReader").addEventListener("click", () => document.getElementById("insightReader").close());

function formatReportRun(run) {
  if (!run) return "暂无";
  return `${run.experiment} / ${run.model} / Acc ${formatMetricValue("accuracy", run.accuracy)} / F1 ${formatMetricValue("f1", run.f1)} / Loss ${formatMetricValue("loss", run.loss)}`;
}

function groupRunSummary() {
  const labels = typeof categoriesFor === "function" ? categoriesFor().map(c => [c.id, typePath(c.id)]) : Object.entries(groupLabels);
  return labels
    .map(([key, label]) => {
      const items = runs.filter((run) => (run.group || "custom") === key);
      if (!items.length) return null;
      const best = [...items].sort((a, b) => toNumber(b.accuracy) - toNumber(a.accuracy))[0];
      return `- ${label}：${items.length} 条记录，当前最佳为 ${formatReportRun(best)}`;
    })
    .filter(Boolean)
    .join("\n");
}

function getAgentDigest() {
  if (!lastAgentResult || lastAgentResult.experimentId !== activeExperimentId || lastAgentResult.scope !== "project" || lastAgentResult.source !== "qwen" || lastAgentResult.records !== JSON.stringify(runs)) return "当前实验尚无可纳入报告的最新整体验证洞察。可在实验洞察页运行 Agent 后重新生成；线索范围的分析不会自动当作全项目结论。";
  const text = (els.agentOutput.innerText || "").trim();
  if (!text) return "尚未运行 Agent 洞察。建议在“实验洞察”页运行一次实验复盘或审稿人模拟，再重新生成报告。";
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 12)
    .map((line) => `- ${line.replace(/^[-•]\s*/, "")}`)
    .join("\n");
}

function buildEvidenceReport() {
  const { claims } = getEvidenceModel();
  const cell = value => String(value ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  return claims
    .map((item) => {
      return `| ${cell(item.claim)} | ${item.strength === "弱" ? "待核验" : "初步支持"} | ${cell(item.refs?.join("、") || "—")} | ${cell(item.evidence)} | ${cell(item.gap)} | ${cell(item.next)} |`;
    })
    .join("\n");
}

function updateReportStatus(best, baseline, evidenceCount) {
  if (!els.reportStatus) return;
  const comparison = ResearchReview.compare(best, baseline, experiments.find(item => item.id === activeExperimentId));
  els.reportStatus.className = `report-status ${comparison.comparable ? "ready" : "needs-review"}`;
  els.reportStatus.innerHTML = `
    <strong>${comparison.comparable ? "报告草稿已整理" : "报告草稿已整理 · 待核验"}</strong>
    <span>${runs.length} 条实验记录 · ${evidenceCount} 项证据核验${experiments.find(item => item.id === activeExperimentId)?.isDemo ? " · 模拟数据" : ""} · ${best ? `${escapeHtml(best.model)}，${comparison.comparable ? "单次对照条件已记录" : "对照条件待核验"}` : "等待导入实验记录"} · 可下载 Markdown 或保存 PDF</span>
  `;
}

function updateReportPreview() {
  document.getElementById("reportPreview").innerHTML = DiscoveryMarkdown.render(els.reportText.value);
}

function generateReport(options = {}) {
  const record = experiments.find(item => item.id === activeExperimentId);
  if (record?.reportDraftEdited && !options.focus) {
    els.reportText.value = record.reportDraft || "";
    updateReportPreview();
    els.reportStatus.className = "report-status needs-review";
    const stale = record.reportDataSnapshot && record.reportDataSnapshot !== JSON.stringify(runs);
    els.reportStatus.innerHTML = `<strong>${stale ? "实验记录已变化 · 请核对草稿" : "手动草稿已保存"}</strong><span>${escapeHtml(record.experimentName || "当前实验")} · 草稿保存在当前账号。点击「生成报告」会用最新记录重新汇总。</span>`;
    return;
  }
  const project = getProject();
  const { best, baseline, comparison } = ResearchReview.review(experiments.find(item => item.id === activeExperimentId), runs, imagesForActiveExperiment());
  const { claims } = getEvidenceModel();
  const generatedAt = new Date().toLocaleString("zh-CN", { hour12: false });
  const gain = comparison.delta;
  const sortedRuns = [...runs].sort((a, b) => toNumber(b.accuracy) - toNumber(a.accuracy));
  const topRuns = sortedRuns.slice(0, 5).map((run, index) => {
    return `| ${index + 1} | ${run.experiment} | ${typeof typePath === "function" ? typePath(run.group) : run.group} | ${run.model} | ${formatMetricValue("accuracy", run.accuracy)} | ${formatMetricValue("f1", run.f1)} | ${formatMetricValue("loss", run.loss)} | ${run.note || "-"} |`;
  }).join("\n");
  const weakClaims = claims.filter((item) => item.strength !== "强");
  const savedFindings = (experiments.find(item => item.id === activeExperimentId)?.researchNotebook || []).map(entry => {
    const review = entry.verification && typeof VerificationWorkflow !== "undefined" ? VerificationWorkflow.evaluate(entry, runs, project) : null;
    return `- ${entry.finding?.title || "未命名线索"}（${review?.label || (entry.planned ? "验证计划待执行" : "待验证")}）：${entry.finding?.observation || "暂无现象描述"}${review ? `；${review.detail}；新证据记录：${review.refs.join("、") || "尚无"}` : ""}`;
  }).join("\n");

  els.reportText.value = `# ${project.experimentName}

> 生成时间：${generatedAt}
> 报告用途：论文实验章节草稿、组会汇报材料、补实验任务清单

## 1. 项目背景
- 论文标题：${project.title || "未填写"}
- 研究方向：${project.type || "未填写"}
- 数据集：${project.dataset || "未填写"}
- 负责人：${project.owner || "未填写"}

本实验围绕以下 idea 展开：
${project.idea}

## 2. 实验分组
本项目共归档 ${runs.length} 条实验记录。以下汇总仅展示已记录的数值；缺失指标不作推断。

${groupRunSummary() || "暂无可统计分组。"}

## 3. 主结果
${best ? `当前最高 Accuracy 记录为“${best.experiment}”，模型为 ${best.model}，Accuracy 为 ${formatMetricValue("accuracy", best.accuracy)}，F1 为 ${formatMetricValue("f1", best.f1)}，Loss 为 ${formatMetricValue("loss", best.loss)}。` : "当前没有可用于 Accuracy 对比的方案记录。"}${baseline ? `指定基线为“${baseline.experiment}”，单次差值为 ${gain === null ? "待计算" : `${gain.toFixed(1)} 个百分点`}。` : "尚未指定对照基线。"}${comparison.comparable ? "数据集、划分与 Seed 已记录且一致；仍需多 Seed 验证。" : `对照条件待核验：${comparison.issues.join("、")}。`}

| 排名 | 实验 | 分组 | 模型 | Accuracy | F1 | Loss | 备注 |
| --- | --- | --- | --- | ---: | ---: | ---: | --- |
${topRuns}

## 4. 证据链判断
| 论文主张 | 核验状态 | 记录 ID | 当前证据 | 证据缺口 | 下一步动作 |
| --- | --- | --- | --- | --- | --- |
${buildEvidenceReport()}

## 5. 数据发现线索
${savedFindings || "当前没有已保存的研究线索。探索性发现应经独立实验验证后再写为结论。"}

## 6. Agent 洞察摘要
${getAgentDigest()}

## 7. 当前不足
${weakClaims.length ? weakClaims.map((item) => `- ${item.claim}：${item.gap}`).join("\n") : "- 当前核心证据较完整，但仍建议补充多 seed 和可视化材料。"}

## 8. 下一步实验计划
${weakClaims.length ? weakClaims.map((item, index) => `${index + 1}. ${item.next}`).join("\n") : "1. 固定最佳方案，补充多随机种子均值与方差。\n2. 归档混淆矩阵、错误样例和关键可视化结果。\n3. 将主结果和消融结果整理为论文实验表。"}

## 9. 可写入论文的边界
- 当前仅记录数值表现；模型排名本身不证明改进有效或显著。
- 模块贡献需通过明确对照关系、固定设置和多 seed 验证，不能从模型名称推断。
- 数据发现中的候选解释与验证计划属于探索性线索，尚不能作为论文结论。`;

  updateReportStatus(best, baseline, claims.length);
  updateReportPreview();
  if (options.focus && record) {
    record.reportDraft = "";
    record.reportDraftEdited = false;
    record.reportDataSnapshot = JSON.stringify(runs);
    record.reportGeneratedAt = new Date().toISOString();
    if (typeof persistWorkspace === "function") persistWorkspace();
  }
  if (options.focus) switchView("report");
}

els.reportText.addEventListener("input", () => {
  updateReportPreview();
  const record = experiments.find(item => item.id === activeExperimentId);
  if (!record) return;
  record.reportDraft = els.reportText.value;
  record.reportDraftEdited = true;
  record.reportDataSnapshot ||= JSON.stringify(runs);
  record.reportGeneratedAt ||= new Date().toISOString();
  if (typeof persistWorkspace === "function") persistWorkspace();
  els.reportStatus.className = "report-status needs-review";
  els.reportStatus.innerHTML = `<strong>手动草稿已保存</strong><span>修改保存在当前账号。点击「生成报告」可重新汇总最新记录。</span>`;
});

function filenameFromExperiment(extension) {
  const name = (getProject().experimentName || "实验报告")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40);
  return `${name || "实验报告"}.${extension}`;
}

function ensureReportText() {
  if (!els.reportText.value.trim()) {
    generateReport();
  }
  return els.reportText.value;
}

function downloadMarkdown() {
  const content = ensureReportText();
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filenameFromExperiment("md");
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadChartImage() {
  drawBarChart();
  const link = document.createElement("a");
  const metric = metricLabel(getChartOptions().metric).replace(/\s+/g, "-");
  link.href = els.barChart.toDataURL("image/png");
  link.download = `${filenameFromExperiment("png").replace(/\.png$/, "")}-${metric}-chart.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const lines = [];
  text.split("\n").forEach((rawLine) => {
    if (!rawLine) {
      lines.push("");
      return;
    }

    let current = "";
    Array.from(rawLine).forEach((char) => {
      const next = current + char;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = char;
      } else {
        current = next;
      }
    });
    lines.push(current);
  });
  return lines;
}

function renderReportPages(text) {
  const width = 1240;
  const height = 1754;
  const marginX = 110;
  const marginY = 110;
  const maxWidth = width - marginX * 2;
  const pages = [];
  let canvas = document.createElement("canvas");
  let ctx = canvas.getContext("2d");
  let y = marginY;

  function startPage() {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fffdf8";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#18202d";
    y = marginY;
  }

  function finishPage() {
    pages.push(canvas.toDataURL("image/jpeg", 0.92));
  }

  startPage();
  text.split("\n").forEach((line) => {
    const isH1 = line.startsWith("# ");
    const isH2 = line.startsWith("## ");
    const clean = line.replace(/^#{1,2}\s*/, "");
    const fontSize = isH1 ? 42 : isH2 ? 30 : 23;
    const lineHeight = isH1 ? 58 : isH2 ? 45 : 38;
    const extraTop = isH1 ? 0 : isH2 ? 24 : 5;
    const extraBottom = isH1 ? 20 : isH2 ? 10 : 0;

    ctx.font = `${isH1 || isH2 ? "700" : "400"} ${fontSize}px Microsoft YaHei, PingFang SC, sans-serif`;
    ctx.fillStyle = isH1 || isH2 ? "#18202d" : "#344054";
    const wrapped = wrapCanvasText(ctx, clean, maxWidth);

    if (y + extraTop + wrapped.length * lineHeight + extraBottom > height - marginY) {
      finishPage();
      startPage();
    }

    y += extraTop;
    wrapped.forEach((wrappedLine) => {
      if (wrappedLine) ctx.fillText(wrappedLine, marginX, y);
      y += lineHeight;
    });
    y += extraBottom;
  });

  finishPage();
  return pages;
}

function bytesFromDataUrl(dataUrl) {
  const binary = atob(dataUrl.split(",")[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function makePdfFromImages(imageDataUrls) {
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let length = 0;

  function add(part) {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  }

  function addObject(id, contentParts) {
    offsets[id] = length;
    add(`${id} 0 obj\n`);
    contentParts.forEach(add);
    add("\nendobj\n");
  }

  const pageCount = imageDataUrls.length;
  const pageIds = Array.from({ length: pageCount }, (_, i) => 3 + i * 3);
  add("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  addObject(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  addObject(2, [`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`]);

  imageDataUrls.forEach((dataUrl, index) => {
    const pageId = 3 + index * 3;
    const imageId = pageId + 1;
    const contentId = pageId + 2;
    const imageBytes = bytesFromDataUrl(dataUrl);
    const draw = "q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ";

    addObject(pageId, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    ]);
    addObject(imageId, [
      `<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imageBytes.length} >>\nstream\n`,
      imageBytes,
      "\nendstream",
    ]);
    addObject(contentId, [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`]);
  });

  const xrefOffset = length;
  add(`xref\n0 ${offsets.length}\n`);
  add("0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i += 1) {
    add(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}

function savePdfReport() {
  const pages = renderReportPages(ensureReportText());
  const blob = makePdfFromImages(pages);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filenameFromExperiment("pdf");
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function updateProjectTitle() {
  const { experimentName } = getProject();
  const current = experiments.find(item => item.id === activeExperimentId);
  const activeView = document.querySelector(".view.active")?.id;
  if (activeView === "overview") {
    els.pageTitle.textContent = experimentName || "未命名实验";
  }
  els.sidebarExperimentLabel.textContent = current?.isDemo ? "示例实验" : "当前实验";
  els.sidebarExperimentName.textContent = current?.isDemo
    ? (experimentName || "未命名实验").replace(/（模拟数据）$/, "")
    : experimentName || "未命名实验";
  els.sidebarExperimentMeta.textContent = `${runs.length} 条记录${current?.isDemo ? " · 演示数据" : ""}`;
}

function rerenderAll() {
  updateProjectTitle();
  if (typeof renderManagement === "function") renderManagement();
  if (typeof renderMetricControls === "function") renderMetricControls();
  renderTable();
  renderMetrics();
  renderExperimentList();
  if (typeof renderPaperLineage === "function") renderPaperLineage();
  renderProfile();
  renderImageMaterials();
  renderEvidenceChain();
  if (activeAnalysisId) renderInsightConversation();
  drawBarChart();
  drawLineChart();
  if (typeof renderDiscovery === "function") renderDiscovery();
}

els.baselineSelect.addEventListener("change", () => {
  const project = experiments.find((item) => item.id === activeExperimentId);
  project.baselineUid = els.baselineSelect.value;
  if (typeof persistWorkspace === "function") persistWorkspace();
  renderMetrics(); renderInsight(); generateReport();
});
document.addEventListener("click", (event) => {
  const action = event.target.closest("[data-review-target]");
  if (!action) return;
  const detail = document.getElementById("runDetailDialog");
  if (detail?.open) detail.close();
  if (action.dataset.reviewTarget === "overview") { switchView("overview"); els.baselineSelect.focus(); return; }
  if (action.dataset.reviewTarget === "images") setManagementTab("images");
  else setManagementTab("records");
  switchView("runs");
});

els.authSwitches.forEach((button) => {
  button.addEventListener("click", () => setAuthMode(button.dataset.authMode));
});

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = els.loginName.value.trim();
  const mode = document.querySelector(".auth-switch button.active")?.dataset.authMode || "login";
  const status = document.getElementById("authStatus"), button = els.authSubmit;
  button.disabled = true; button.textContent = mode === "register" ? "正在创建账号…" : "正在登录…";
  status.textContent = "正在验证账号并读取实验空间…";
  try {
    const response = await fetch(`/api/auth/${mode === "register" ? "register" : "login"}`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({username:name,password:document.getElementById("loginPassword").value,email:els.loginEmail.value,org:els.loginOrg.value}) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "登录失败。");
    currentUserProfile = { name:data.user.username, email:data.user.email, org:data.user.org, mode, lastLogin:formatLoginTime() };
    await bootstrapWorkspace();
    document.getElementById("loginPassword").value = "";
    els.loginScreen.classList.add("hidden"); els.appShell.classList.remove("hidden");
    closeProfileEditor(); els.profileSaveStatus.textContent = "";
    renderProfile(); switchView("project");
    status.textContent = "";
  } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; button.textContent = mode === "register" ? "创建并进入" : "进入实验空间"; }
});
window.addEventListener("DOMContentLoaded", async () => {
  try {
    const response = await fetch("/api/auth/me");
    if (!response.ok) return;
    const { user } = await response.json();
    currentUserProfile = { name:user.username, email:user.email, org:user.org, mode:"login", lastLogin:formatLoginTime() };
    await bootstrapWorkspace();
    els.loginScreen.classList.add("hidden"); els.appShell.classList.remove("hidden");
    renderProfile(); switchView("project");
  } catch { document.getElementById("authStatus").textContent = "会话恢复失败，请重新登录。"; }
});

els.editProfile.addEventListener("click", () => {
  els.profileNameInput.value = currentUserProfile.name;
  els.profileEmailInput.value = currentUserProfile.email;
  els.profileOrgInput.value = currentUserProfile.org;
  els.profileSaveStatus.textContent = "";
  els.profileDetails.hidden = true;
  els.profileForm.hidden = false;
  els.editProfile.hidden = true;
  els.profileNameInput.focus();
});
els.cancelProfileEdit.addEventListener("click", () => {
  closeProfileEditor();
  els.editProfile.focus();
});
els.profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = els.profileNameInput.value.trim();
  const email = els.profileEmailInput.value.trim();
  const org = els.profileOrgInput.value.trim();
  if (!name || !email || !org) {
    els.profileSaveStatus.dataset.state = "error";
    els.profileSaveStatus.textContent = "请完整填写用户名、邮箱和所属团队。";
    return;
  }
  try {
    const response = await fetch("/api/auth/profile", {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:name,email,org})});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "资料保存失败。");
    currentUserProfile = { ...currentUserProfile, name:data.user.username, email:data.user.email, org:data.user.org };
  els.loginName.value = currentUserProfile.name;
  els.loginEmail.value = currentUserProfile.email;
  els.loginOrg.value = currentUserProfile.org;
  renderProfile();
  closeProfileEditor();
  els.profileSaveStatus.dataset.state = "success";
  els.profileSaveStatus.textContent = "资料已保存";
  els.editProfile.focus();
  } catch (error) { els.profileSaveStatus.dataset.state = "error"; els.profileSaveStatus.textContent = error.message; }
});

els.userMenuTrigger.addEventListener("click", () => {
  if (els.userMenu.hidden) openUserMenu();
  else closeUserMenu(true);
});
els.userMenuTrigger.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  openUserMenu();
});
els.profileMenuItem.addEventListener("click", () => {
  switchView("profile");
  els.userMenuTrigger.focus();
});
els.userMenu.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const items = [els.profileMenuItem, els.logoutButton];
  const direction = event.key === "ArrowDown" ? 1 : -1;
  items[(items.indexOf(document.activeElement) + direction + items.length) % items.length].focus();
});
document.addEventListener("click", (event) => {
  if (!els.userMenuWrap.contains(event.target)) closeUserMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeUserMenu(true);
});
els.logoutButton.addEventListener("click", async () => {
  saveActiveExperiment();
  if (typeof workspaceSaveQueue !== "undefined") await workspaceSaveQueue;
  await fetch("/api/auth/logout", {method:"POST"}).catch(() => {});
  activeMedia = []; mediaProjectId = ""; mediaLoadGeneration++;
  if (typeof workspaceReady !== "undefined") workspaceReady = false;
  closeUserMenu();
  els.appShell.classList.add("hidden");
  els.loginScreen.classList.remove("hidden");
});

els.navItems.forEach((item) => {
  item.addEventListener("click", () => {
    switchView(item.dataset.target);
    document.querySelector(".sidebar").classList.remove("expanded");
    document.getElementById("mobileNavToggle").setAttribute("aria-expanded", "false");
  });
});
document.getElementById("mobileNavToggle").addEventListener("click", event => {
  const expanded = document.querySelector(".sidebar").classList.toggle("expanded");
  event.currentTarget.setAttribute("aria-expanded", String(expanded));
});

els.shortcutButtons.forEach((button) => {
  button.addEventListener("click", () => switchView(button.dataset.targetShortcut));
});

els.segments.forEach((item) => {
  item.addEventListener("click", () => {
    els.segments.forEach((segment) => segment.classList.remove("active"));
    item.classList.add("active");
    activeGroup = item.dataset.group;
    renderTable();
    drawBarChart();
  });
});

els.metricSelect.addEventListener("change", drawBarChart);
[els.chartType, els.chartTheme, els.chartSort, els.chartLabels].forEach((control) => {
  control?.addEventListener("change", drawBarChart);
});
els.downloadChart?.addEventListener("click", downloadChartImage);

els.agentModes.forEach((item) => {
  item.addEventListener("click", () => {
    setAgentMode(item.dataset.agentMode);
  });
});

els.imageInput.addEventListener("change", async (event) => {
  const files = [...(event.target.files || [])];
  event.target.value = "";
  if (!files.length) return;
  const experimentId = activeExperimentId;
  const experiment = experiments.find((item) => item.id === experimentId);
  if (!experiment) return;
  experiment.images ||= [];
  let added = 0;
  let failure = "";
  els.imageManagementStatus.textContent = "正在保存材料…";
  for (const file of files) {
    if (!file.type.startsWith("image/")) {
      if (!/^(audio\/(mpeg|wav|x-wav|ogg|webm|mp4)|video\/(mp4|webm|ogg))$/.test(file.type) || file.size > 25 * 1024 * 1024) { failure = `${file.name} 格式不支持或超过 25 MB。`; break; }
      try {
        if (typeof workspaceSaveQueue !== "undefined") await workspaceSaveQueue;
        const url = `/api/media?experimentId=${encodeURIComponent(experimentId)}&name=${encodeURIComponent(file.name)}`;
        const response = await fetch(url,{method:"POST",headers:{"Content-Type":file.type},body:file});
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "上传失败。");
        added++;
      } catch(error) { failure = `${file.name}：${error.message}`; break; }
      continue;
    }
    if (experiment.images.length >= 8) { failure = "每个实验最多保存 8 张图像。"; break; }
    if (!file.type.startsWith("image/") || file.size > 8 * 1024 * 1024) { failure = `${file.name} 格式不支持或超过 8 MB。`; break; }
    try {
      const image = await compressImageFile(file, 1100, 0.78);
      experiment.images.push({ ...image, id: crypto.randomUUID(), kind: "可视化样例", note: "", useInAgent: experiment.images.filter((item, index) => item.useInAgent ?? index < 3).length < 3 });
      if (typeof persistWorkspace === "function" && !persistWorkspace()) {
        experiment.images.pop();
        failure = "浏览器存储空间不足，后续图片未保存。";
        break;
      }
      added++;
    } catch (error) { failure = `${file.name}：${error.message}`; break; }
  }
  if (activeExperimentId === experimentId) { await refreshMedia(); renderMetrics(); drawLineChart(); }
  els.imageManagementStatus.textContent = `${added ? `已保存 ${added} 个材料。` : ""}${failure}`;
});
els.recordsTab.addEventListener("click", () => setManagementTab("records"));
els.imagesTab.addEventListener("click", () => setManagementTab("images"));
els.materialMediaFilters.addEventListener("click", event => {
  const button = event.target.closest("[data-media-filter]");
  if (!button) return;
  materialMediaFilter = button.dataset.mediaFilter;
  renderImageMaterials();
});
els.materialKindFilter.addEventListener("change", event => { materialKindFilter = event.target.value; renderImageMaterials(); });
els.manageInsightImages.addEventListener("click", () => {
  setManagementTab("images");
  switchView("runs");
});
els.imageGallery.addEventListener("change", (event) => {
  const mediaField = event.target.dataset.mediaField;
  if (mediaField) {
    const item = activeMedia.find(row => row.id === event.target.closest("[data-media-id]")?.dataset.mediaId);
    if (!item) return;
    const value = event.target.value.trim();
    if (mediaField === "kind" && !value) { event.target.value = item.kind; return; }
    const original = item[mediaField]; item[mediaField] = value;
    fetch(`/api/media/${encodeURIComponent(item.id)}`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind:item.kind,runUid:item.runUid,note:item.note})})
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "更新失败。"); renderImageMaterials(); els.imageManagementStatus.textContent = "材料信息已更新。"; })
      .catch(error => { item[mediaField] = original; renderImageMaterials(); els.imageManagementStatus.textContent = error.message; });
    return;
  }
  const field = event.target.dataset.imageField;
  if (!field) return;
  const image = imagesForActiveExperiment().find((item) => item.id === event.target.closest("[data-image-id]")?.dataset.imageId);
  if (!image) return;
  if (field === "kind" && !event.target.value.trim()) { event.target.value = image.kind || "其他材料"; return; }
  if (field === "useInAgent") {
    if (event.target.checked && imagesForAgent().length >= 3) {
      event.target.checked = false;
      els.imageManagementStatus.textContent = "一次分析最多选择 3 张图像，请先取消其他图像。";
      return;
    }
    image.useInAgent = event.target.checked;
  } else image[field] = event.target.value.trim();
  if (typeof persistWorkspace === "function") persistWorkspace();
  renderImageMaterials(); renderMetrics(); drawLineChart();
  els.imageManagementStatus.textContent = "图像信息已更新。";
});
els.imageGallery.addEventListener("click", (event) => {
  const actionButton = event.target.closest("[data-media-action],[data-image-action]");
  if (!actionButton) return;
  const mediaAction = actionButton.dataset.mediaAction;
  const imageAction = actionButton.dataset.imageAction;
  if (mediaAction === "preview" || mediaAction === "download") {
    const item = activeMedia.find(row => row.id === actionButton.closest("[data-media-id]")?.dataset.mediaId);
    if (!item) return;
    if (mediaAction === "preview") openMaterialPreview(item,`/api/media/${encodeURIComponent(item.id)}`,`/api/media/${encodeURIComponent(item.id)}?download=1`);
    else downloadMaterial(`/api/media/${encodeURIComponent(item.id)}?download=1`,item.name);
    return;
  }
  if (imageAction === "preview" || imageAction === "download") {
    const image = imagesForActiveExperiment().find(row => row.id === actionButton.closest("[data-image-id]")?.dataset.imageId);
    if (!image) return;
    if (imageAction === "preview") openMaterialPreview(image,image.dataUrl,image.dataUrl);
    else downloadMaterial(image.dataUrl,image.name);
    return;
  }
  if (mediaAction === "delete") {
    const id = event.target.closest("[data-media-id]")?.dataset.mediaId;
    if (!id) return;
    fetch(`/api/media/${encodeURIComponent(id)}`,{method:"DELETE"}).then(async response => {
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "删除失败。");
      activeMedia = activeMedia.filter(item => item.id !== id);
      renderImageMaterials(); els.imageManagementStatus.textContent = "材料已删除。";
    }).catch(error => { els.imageManagementStatus.textContent = error.message; });
    return;
  }
  if (imageAction !== "delete") return;
  const id = event.target.closest("[data-image-id]")?.dataset.imageId;
  const experiment = experiments.find((item) => item.id === activeExperimentId);
  experiment.images = imagesForActiveExperiment().filter((image) => image.id !== id);
  if (typeof persistWorkspace === "function") persistWorkspace();
  renderImageMaterials(); renderMetrics(); drawLineChart();
  els.imageManagementStatus.textContent = "图像已删除。";
});
function downloadMaterial(url,name) {
  const link = document.createElement("a");
  link.href = url; link.download = name || "material";
  document.body.append(link); link.click(); link.remove();
}
function openMaterialPreview(item,url,downloadUrl) {
  const dialog = document.getElementById("materialPreviewDialog");
  const content = document.getElementById("materialPreviewContent");
  const isImage = Boolean(item.dataUrl);
  const mediaType = isImage ? "image" : item.mime.split("/")[0];
  const viewer = document.createElement(mediaType === "image" ? "img" : mediaType === "audio" ? "audio" : "video");
  viewer.src = url;
  if (mediaType === "image") viewer.alt = item.name || "实验图像";
  else { viewer.controls = true; viewer.preload = "metadata"; }
  content.replaceChildren(viewer);
  document.getElementById("materialPreviewTitle").textContent = item.name || "实验材料";
  const download = document.getElementById("materialPreviewDownload");
  download.href = downloadUrl; download.download = item.name || "material";
  dialog.showModal();
}
document.getElementById("closeMaterialPreview").addEventListener("click", () => document.getElementById("materialPreviewDialog").close());
document.getElementById("materialPreviewDialog").addEventListener("close", () => document.getElementById("materialPreviewContent").replaceChildren());

els.runInsight.addEventListener("click", runInsightWithFeedback);
els.generateReport.addEventListener("click", () => {
  const original = els.generateReport.textContent;
  els.generateReport.textContent = "已生成";
  generateReport({ focus: true });
  window.setTimeout(() => {
    els.generateReport.textContent = original;
  }, 1200);
});
els.downloadMarkdown.addEventListener("click", downloadMarkdown);
els.printReport.addEventListener("click", savePdfReport);
els.resetData.addEventListener("click", () => {
  const targetName = typeof versionsFor === "function" ? (activeVersion === "all" ? versionsFor()[0]?.name : versionsFor().find(v => v.id === activeVersion)?.name) : "当前实验";
  if (!window.confirm(`这会用示例数据替换「${targetName || "当前版本"}」中的实验记录。确定继续吗？`)) return;
  if (typeof stopSync === "function") stopSync(activeExperimentId);
  if (typeof versionsFor === "function") {
    const target = activeVersion === "all" ? versionsFor()[0].id : activeVersion;
    runs = [...runs.filter(r => r.version_id !== target), ...structuredClone(sampleRuns).map(r => ({ ...r, version_id: target }))];
  } else runs = structuredClone(sampleRuns);
  saveActiveExperiment();
  activeGroup = "all";
  els.segments.forEach((segment) => segment.classList.toggle("active", segment.dataset.group === "all"));
  rerenderAll();
  renderInsight();
  generateReport();
});
els.addExperiment.addEventListener("click", () => {
  saveActiveExperiment();
  const nextIndex = experiments.length + 1;
  const newExperiment = createEmptyExperiment();
  newExperiment.experimentName = `新实验 ${nextIndex}`;
  experiments = [newExperiment, ...experiments];
  activeExperimentId = newExperiment.id;
  document.getElementById("runSearch").value = "";
  if (typeof managementMessage === "function") managementMessage("");
  runs = [];
  activeGroup = "all";
  els.segments.forEach((segment) => segment.classList.toggle("active", segment.dataset.group === "all"));
  setProject(newExperiment);
  rerenderAll();
  renderExperimentList();
  generateReport();
  renderInsight();
});
els.saveProject.addEventListener("click", () => {
  saveActiveExperiment();
  updateProjectTitle();
  renderExperimentList();
  if (typeof renderManagement === "function") renderManagement();
  const original = els.saveProject.textContent;
  els.saveProject.textContent = "已保存";
  window.setTimeout(() => {
    els.saveProject.textContent = original;
  }, 1300);
  generateReport();
});

window.addEventListener("resize", () => {
  if (!els.appShell.classList.contains("hidden")) {
    drawBarChart();
    drawLineChart();
  }
});

rerenderAll();
renderInsight();
generateReport();
