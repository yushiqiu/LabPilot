(function (root) {
  "use strict";
  const schema = typeof module !== "undefined" && module.exports ? require("./metric-schema") : root.MetricSchema;
  const filled = value => value !== undefined && value !== null && String(value).trim() !== "";
  const number = value => typeof value === "number" && Number.isFinite(value);
  const rounded = value => Number(value.toFixed(3));
  const ref = run => `${run.version_id || ""}/${run.id || run.experiment}`;
  const sourceRef = run => run.id ? (run.version_id ? `version:${JSON.stringify([run.version_id, run.id])}` : `id:${run.id}`) : `row:${JSON.stringify([run.version_id || "", run.experiment, run.model, run.group, run.lr, run.batch, run.seed])}`;
  function evaluate(entry, runs, project = {}) {
    const finding = entry.finding, version = entry.verification?.versionId;
    if (!version) return { state: "unplanned", label: "尚未建立验证版本", refs: [] };
    const metric = finding.metric, definition = finding.metricDefinition || schema.definitions(project).find(d => d.id === metric);
    const direction = definition?.direction || 1;
    const source = finding.evidence || [];
    const batch = runs.filter(run => run.version_id === version);
    const result = (state, label, detail, used = []) => ({ state, label, detail, refs: used.map(ref), count: used.length });
    if (finding.metricDefinition) {
      const current = schema.definitions(project).find(item => item.id === metric);
      if (!current || schema.snapshot(current) !== schema.snapshot(finding.metricDefinition))
        return result("source-changed", "指标定义已变化", "原线索使用的指标定义与当前项目不同，请先核对单位和方向。");
    }
    if (source.some(run => !run.dataset) && (project.dataset || "") !== (finding.datasetDefault || ""))
      return result("source-changed", "数据集说明已变化", "原线索依赖的项目数据集说明已更新，请先核对原始证据。");
    if (entry.verification.sourceRefs?.length) {
      const originals = entry.verification.sourceRefs.map(key => runs.find(run => sourceRef(run) === key));
      if (originals.some(run => !run) || JSON.stringify(originals) !== entry.verification.sourceSignature)
        return result("source-changed", "原始证据已变化", "创建任务时的证据与当前记录不同，请先核对原线索；本轮结果暂不判定。");
    }
    if (!batch.length) return result("empty", "等待新结果", "请把本轮实验记录导入验证版本。原始线索不会自动成为验证结果。");
    const same = (a, b, includeSeed = true) => {
      for (const key of ["dataset", "split", "config_id", "lr", "batch", "hardware", ...(includeSeed ? ["seed"] : [])]) {
        const av = key === "dataset" ? a.dataset || project.dataset : a[key];
        const bv = key === "dataset" ? b.dataset || project.dataset : b[key];
        if (!filled(av) || !filled(bv) || String(av) !== String(bv)) return false;
      }
      return true;
    };
    if (finding.kind === "stability") {
      const model = source[0]?.model, variant = source[0]?.variant || "";
      const matches = batch.filter(run => run.model === model && (run.variant || "") === variant && number(schema.value(run, metric)));
      const seeds = new Set(matches.map(run => String(run.seed)));
      if (matches.length < 3 || seeds.size !== matches.length || matches.some(run => !same(run, matches[0], false)))
        return result("insufficient", "证据不足", `已找到 ${matches.length} 条同模型记录；需要至少 3 个不同 seed，且数据划分、配置与硬件均明确一致。`, matches);
      const mean = matches.reduce((sum, run) => sum + schema.value(run, metric), 0) / matches.length;
      const sd = Math.sqrt(matches.reduce((sum, run) => sum + (schema.value(run, metric) - mean) ** 2, 0) / (matches.length - 1));
      const oldSd = finding.values?.sd;
      if (!number(oldSd)) return result("insufficient", "证据不足", "原线索缺少可比的波动值。", matches);
      const state = sd < oldSd ? "supported" : "not-supported";
      return result(state, state === "supported" ? "支持稳定性改善" : "未支持稳定性改善", `新记录标准差 ${rounded(sd)}，原线索 ${rounded(oldSd)}；仅为描述性比较，仍需检查数据与训练配置。`, matches);
    }
    if (source.length < 2) return result("insufficient", "证据不足", "原线索没有完整的两组对照。");
    const [baseline, candidate] = source;
    const bases = batch.filter(run => run.model === baseline.model && (run.variant || "") === (baseline.variant || "") && number(schema.value(run, metric)));
    const variants = batch.filter(run => run.model === candidate.model && (run.variant || "") === (candidate.variant || "") && number(schema.value(run, metric)));
    const pairs = [];
    for (const a of bases) {
      const b = variants.find(run => String(run.seed) === String(a.seed) && filled(run.seed) && same(a, run) && !pairs.some(pair => pair[1] === run));
      if (b) pairs.push([a, b]);
    }
    const used = pairs.flat();
    if (pairs.length < 3 || new Set(pairs.map(pair => String(pair[0].seed))).size !== pairs.length)
      return result("insufficient", "证据不足", `已找到 ${pairs.length} 组可比配对；需要至少 3 个不同 seed 的完整对照，且划分、配置与硬件明确一致。`, used);
    const gains = pairs.map(([a, b]) => direction * (schema.value(b, metric) - schema.value(a, metric)));
    const mean = gains.reduce((sum, value) => sum + value, 0) / gains.length;
    const threshold = finding.kind === "efficiency" ? -(finding.settings?.tolerance || 0) : (finding.settings?.threshold || 0);
    if (finding.kind === "efficiency") {
      const cost = finding.cost;
      if (pairs.some(([a, b]) => !number(schema.value(a, cost)) || !number(schema.value(b, cost)) || schema.value(a, cost) <= 0))
        return result("insufficient", "证据不足", "配对记录缺少有效成本指标。", used);
      const saving = pairs.reduce((sum, [a, b]) => sum + (schema.value(a, cost) - schema.value(b, cost)) / schema.value(a, cost) * 100, 0) / pairs.length;
      const supported = saving >= 20 && mean >= threshold;
      return result(supported ? "supported" : "not-supported", supported ? "支持效率线索" : "未支持效率线索", `平均成本减少 ${rounded(saving)}%，指标平均变化 ${rounded(mean)}；目标为成本至少减少 20%，指标下降不超过 ${rounded(-threshold)}。这是描述性复核。`, used);
    }
    const supported = mean >= threshold;
    return result(supported ? "supported" : "not-supported", supported ? "支持原线索" : "未支持原线索", `配对 ${pairs.length} 个 seed，指标平均改善 ${rounded(mean)}；预设阈值 ${rounded(threshold)}。这是描述性复核，不等于显著性检验。`, used);
  }
  const api = { evaluate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VerificationWorkflow = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
