(function (root) {
  "use strict";
  const schema = typeof module !== "undefined" && module.exports ? require("./metric-schema") : root.MetricSchema;
  const value = schema.value;
  const metrics = { accuracy: { label: "Accuracy", direction: 1 }, f1: { label: "F1", direction: 1 }, loss: { label: "Loss", direction: -1 } };
  const present = value => value !== undefined && value !== null && String(value).trim() !== "" && value !== "-";
  const numeric = value => typeof value === "number" && Number.isFinite(value);
  const round = value => Number(value.toFixed(3));
  const recordKey = run => JSON.stringify([run.version_id || "", run.id]);
  const ref = run => run.id ? (run.version_id ? `version:${JSON.stringify([run.version_id, run.id])}` : `id:${run.id}`) : `row:${JSON.stringify([run.version_id || "", run.experiment, run.model, run.group, run.lr, run.batch, run.seed])}`;
  const dataset = (run, project) => run.dataset || project.dataset || "";
  function context(run, project, includeSeed = true) {
    const fields = ["split", "config_id", "lr", "batch", "hardware"];
    if (includeSeed) fields.push("seed");
    return [dataset(run, project), ...fields.map(field => run[field] ?? "")];
  }
  function compatibility(a, b, project) {
    const fields = ["dataset", "split", "config_id", "lr", "batch", "hardware", "seed"];
    const missing = [], conflicts = [];
    for (const field of fields) {
      const av = field === "dataset" ? dataset(a, project) : a[field];
      const bv = field === "dataset" ? dataset(b, project) : b[field];
      if (!present(av) || !present(bv)) missing.push(field);
      else if (String(av) !== String(bv)) conflicts.push(field);
    }
    return { missing, conflicts };
  }
  function signature(evidence) { return JSON.stringify(evidence); }
  function analyze(runs, project = {}, settings = {}) {
    const definitions = schema.definitions(project);
    const metrics = Object.fromEntries(definitions.map(d => [d.id, { ...d, label: d.name }]));
    const metric = metrics[settings.metric]?.role === "performance" ? settings.metric : "accuracy";
    const deltaUnit = metrics[metric].unit === "%" ? " 个百分点" : metrics[metric].unit ? " " + metrics[metric].unit : "";
    const direction = metrics[metric].direction;
    const threshold = numeric(settings.delta) ? Math.max(0, settings.delta) : (metrics[metric].unit === "%" ? 0.5 : 0.02);
    const tolerance = numeric(settings.tolerance) ? Math.max(0, settings.tolerance) : (metrics[metric].unit === "%" ? 0.3 : 0.01);
    const variability = numeric(settings.variability) ? Math.max(0, settings.variability) : (metrics[metric].unit === "%" ? 1 : 0.05);
    const cost = metrics[settings.cost]?.role === "cost" ? settings.cost : "params";
    const warnings = [], findings = [];
    const counts = { ablation: 0, efficiency: 0, stability: 0 };
    const usable = runs.filter(r => numeric(value(r, metric)));
    if (runs.length > 2000) return { findings, warnings: ["当前范围超过 2,000 条，请按类型、数据集或模型缩小范围后分析。"], counts, usable: usable.length, total: runs.length };
    const ids = new Map(), duplicates = new Set();
    runs.forEach(r => { if (r.id) { const key = recordKey(r); if (ids.has(key)) duplicates.add(key); ids.set(key, r); } });
    const available = usable.filter(r => !duplicates.has(recordKey(r)));
    if (duplicates.size) warnings.push(`有 ${duplicates.size} 个重复记录 ID，相关记录已排除，请修正 ID。`);
    function add(kind, title, observation, evidence, limits, hypothesis, plan, values) {
      if (new Set(evidence.map(r => r.version_id || "")).size > 1) limits.push("本线索涉及不同验证版本，版本间可能包含多项改动；需核对变更说明，不能将差异归因于单一因素。");
      const refs = evidence.map(ref);
      findings.push({ id: `${kind}:${metric}:${kind === "efficiency" ? cost : ""}:${JSON.stringify(refs)}`, kind, title, observation, evidence, refs,
        signature: signature(evidence), metricDefinition: definitions.find(d => d.id === metric), costDefinition: definitions.find(d => d.id === cost), datasetDefault: project.dataset || "", limits, hypothesis, plan, values, metric, cost,
        settings: { threshold, tolerance, variability }, status: limits.length ? "待核验" : "可比条件已记录" });
    }
    let orphaned = 0, mismatched = 0;
    for (const run of available) {
      if (!run.baseline_id) continue;
      const baseline = ids.get(JSON.stringify([run.baseline_version_id || run.version_id || "", run.baseline_id]));
      if (!baseline || baseline === run || duplicates.has(recordKey(baseline)) || !numeric(value(baseline, metric))) { orphaned++; continue; }
      const match = compatibility(run, baseline, project);
      if (match.conflicts.length) { mismatched++; continue; }
      counts.ablation++;
      const gain = direction * (value(run, metric) - value(baseline, metric));
      if (gain < threshold || gain <= 0) continue;
      const removal = /w\/o|without|remove|去除|移除|关闭/i.test(run.variant || "");
      add("ablation", removal ? "移除模块后，指标反而更好" : "对照变体优于所指定的基线",
        `${run.experiment} 的 ${metrics[metric].label} 为 ${round(value(run, metric))}，指定基线为 ${round(value(baseline, metric))}，改善 ${round(gain)}${deltaUnit}。`,
        [baseline, run], [...(match.missing.length ? [`缺少可比设置：${match.missing.join("、")}。`] : []), "这是单组对照现象，尚未通过独立重复验证，不能据此认定模块无效。"],
        removal ? "被移除的模块可能在当前条件下引入冗余或优化干扰；也可能只是随机波动。" : "该变体可能更适合当前设置；具体原因需要隔离变量后验证。",
        `固定数据划分与训练配置，对「${baseline.model}」和「${run.model}」使用至少 3 个相同随机种子配对重复；只改变 variant 所描述的因素，比较均值及每个 seed 的差值。`, { gain });
    }
    if (orphaned) warnings.push(`${orphaned} 条对照关系缺少有效基线或指标，未参与消融比较。`);
    if (mismatched) warnings.push(`${mismatched} 组对照存在已知设置差异，已排除，避免混淆变量。`);
    // Keep only the largest saving for each directed model/variant pair within a context.
    const efficient = new Map();
    for (const a of available) {
      if (!numeric(value(a, cost)) || value(a, cost) <= 0) continue;
      for (const b of available) {
        if (a === b || !numeric(value(b, cost)) || value(b, cost) <= value(a, cost)) continue;
        if (a.model === b.model && (a.variant || "") === (b.variant || "") && (a.version_id || "") === (b.version_id || "")) continue;
        const match = compatibility(a, b, project);
        if (match.conflicts.length) continue;
        counts.efficiency++;
        const saving = (value(b, cost) - value(a, cost)) / value(b, cost) * 100;
        const change = direction * (value(a, metric) - value(b, metric));
        if (saving < 20 || change < -tolerance) continue;
        const key = JSON.stringify([a.model, a.variant, b.model, b.variant, ...context(a, project, false)]);
        if (!efficient.has(key) || efficient.get(key).saving < saving) efficient.set(key, { a, b, saving, change, match });
      }
    }
    for (const { a, b, saving, change, match } of efficient.values()) {
      add("efficiency", "更低的成本，保留了接近或更好的指标",
        `${a.model} 相对 ${b.model} 的 ${metrics[cost].label} 减少 ${round(saving)}%；${metrics[metric].label} ${change >= 0 ? "改善" : "下降"} ${round(Math.abs(change))}${deltaUnit}，在当前容差 ${tolerance} 内。`,
        [b, a], [...(match.missing.length ? [`缺少可比设置：${match.missing.join("、")}。`] : []), "这里只比较已记录的成本指标，不代表实际部署更快；尚未重复验证。"],
        "较低成本的结构可能已保留任务所需容量，可以探索按任务难度自适应分配计算量。",
        `在相同硬件、输入尺寸和推理 batch 下，重复测量「${a.model}」与「${b.model}」的延迟及显存；配对重复多个训练 seed，确认性能差异与成本收益。`, { saving, change });
    }
    const groups = new Map();
    for (const run of available) {
      if (!present(run.seed)) continue;
      const key = JSON.stringify([run.version_id || "", run.model, run.variant || "", ...context(run, project, false)]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(run);
    }
    let duplicateSeeds = 0;
    for (const group of groups.values()) {
      if (group.length < 3) continue;
      if (new Set(group.map(r => String(r.seed))).size !== group.length) { duplicateSeeds++; continue; }
      counts.stability++;
      const values = group.map(r => value(r, metric));
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const sd = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
      if (sd < variability || sd === 0) continue;
      const first = group[0];
      const missing = ["split", "config_id", "lr", "batch", "hardware"].filter(f => !present(first[f]));
      if (!dataset(first, project)) missing.push("dataset");
      add("stability", "不同 seed 的结果存在较大波动",
        `${first.model} 在 ${group.length} 个不同 seed 下，${metrics[metric].label} 均值 ${round(mean)}，样本标准差 ${round(sd)}，范围 ${round(Math.min(...values))}–${round(Math.max(...values))}。`,
        group, [...(missing.length ? [`缺少分组设置：${missing.join("、")}，当前分组需人工核验。`] : []), "标准差只是描述性统计，未进行显著性检验，也不能确定波动来源。"],
        "初始化、数据顺序或优化过程可能影响结果，稳定训练机制可能成为改进方向。",
        `保持「${first.model}」的数据划分和训练配置不变，增加独立 seed；保存训练曲线与失败样例，分别控制初始化和采样顺序，检查高分是否可重复。`, { mean, sd, min: Math.min(...values), max: Math.max(...values), n: values.length });
    }
    if (duplicateSeeds) warnings.push(`${duplicateSeeds} 个分组存在重复 seed，未计算稳定性；请用 config_id 区分不同设置。`);
    return { findings, warnings, counts, usable: usable.length, total: runs.length };
  }
  const api = { analyze, metrics, ref, signature };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DiscoveryEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
