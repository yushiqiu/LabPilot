(function (root) {
  "use strict";

  const present = value => value !== undefined && value !== null && String(value).trim() !== "" && String(value).trim() !== "-";
  const context = (run, project) => ({
    dataset: present(run?.dataset) ? String(run.dataset).trim() : String(project?.dataset || "").trim(),
    split: present(run?.split) ? String(run.split).trim() : "",
  });
  function compare(candidate, baseline, project) {
    if (!candidate || !baseline || candidate === baseline) return { delta: null, issues: ["请选择两条不同的实验记录。"], comparable: false };
    const a = context(candidate, project), b = context(baseline, project);
    const issues = [];
    if (!a.dataset || !b.dataset) issues.push("缺少数据集信息");
    else if (a.dataset !== b.dataset) issues.push("数据集不同");
    if (!a.split || !b.split) issues.push("缺少数据划分信息");
    else if (a.split !== b.split) issues.push("数据划分不同");
    if (!present(candidate.seed) || !present(baseline.seed)) issues.push("缺少随机种子信息");
    else if (String(candidate.seed) !== String(baseline.seed)) issues.push("随机种子不同");
    if (!Number.isFinite(candidate.accuracy) || !Number.isFinite(baseline.accuracy)) issues.push("缺少 Accuracy 指标");
    return {
      delta: Number.isFinite(candidate.accuracy) && Number.isFinite(baseline.accuracy) ? candidate.accuracy - baseline.accuracy : null,
      issues,
      comparable: issues.length === 0,
    };
  }
  function review(project, runs, images = []) {
    const measured = runs.filter(run => Number.isFinite(run.accuracy));
    const baseline = runs.find(run => run.uid === project?.baselineUid) || null;
    const candidates = measured.filter(run => run !== baseline && run.group !== "ablation");
    const best = candidates.length ? candidates.reduce((winner, run) => run.accuracy > winner.accuracy ? run : winner) : null;
    const comparison = compare(best, baseline, project);
    const tasks = [];
    const add = (id, title, detail, target) => tasks.push({ id, title, detail, target });
    if (!runs.length) add("records", "导入第一批实验记录", "先记录模型、指标和训练配置。", "runs");
    if (runs.length && !baseline) add("baseline", "指定对照基线", "选定一条基线后才能计算可比提升。", "overview");
    if (runs.length && !best) add("result", "补充有效的主实验结果", "需要至少一条带 Accuracy 的非消融记录。", "runs");
    if (best && baseline && comparison.issues.length) add("comparison", "核验对照条件", comparison.issues.join("、") + "。", "runs");
    if (best) {
      const seeds = new Set(runs.filter(run => run.model === best.model && run.version_id === best.version_id && run.config_id === best.config_id && Number.isFinite(run.accuracy) && present(run.seed)).map(run => String(run.seed)));
      if (seeds.size < 3) add("seeds", "补充多随机种子复现", `当前最佳方案有 ${seeds.size} 个不同 Seed；建议至少记录 3 个。`, "runs");
      if (!["params", "flops", "latency"].every(key => Number.isFinite(best[key]))) add("cost", "补齐效率指标", "同一硬件下记录参数量、FLOPs 与单张推理延迟。", "runs");
      if (!["code_ref","data_ref","eval_ref"].every(key => present(best[key]))) add("provenance", "补齐运行来源", "记录代码 Commit、数据版本和评估脚本，确保结果可复盘。", "runs");
      if (!images.some(image => image.runUid === best.uid)) add("artifact", "关联结果图像", "把训练曲线、混淆矩阵或错误样例关联到最佳记录。", "images");
    }
    return { best, baseline, comparison, tasks };
  }
  const api = { compare, review };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ResearchReview = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
