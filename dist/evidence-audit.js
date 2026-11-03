(function (root) {
  "use strict";
  const Review = typeof module !== "undefined" && module.exports ? require("./research-review") : root.ResearchReview;
  const valid = value => typeof value === "number" && Number.isFinite(value);
  const same = (a, b) => String(a ?? "") === String(b ?? "");
  const ref = run => run?.id || run?.uid || "未设置 ID";
  const baseFor = (run, runs) => run.baseline_id ? runs.find(item => item !== run && same(item.id, run.baseline_id) && same(item.version_id, run.baseline_version_id || run.version_id)) : null;
  const claim = (name, evidence, gap, next, supported = false, refs = []) => ({ claim: name, evidence, gap, next, strength: supported ? "中" : "弱", refs });
  function audit(project, runs, images = []) {
    const review = Review.review(project, runs, images);
    const { best, baseline, comparison } = review;
    const performance = claim(
      "方法能提升分类性能",
      best && baseline ? `${ref(best)} ${best.model} Accuracy ${best.accuracy.toFixed(1)}%，${ref(baseline)} ${baseline.model} ${valid(baseline.accuracy) ? baseline.accuracy.toFixed(1) + "%" : "未记录"}；单次差值 ${comparison.delta === null ? "待计算" : comparison.delta.toFixed(1) + " 个百分点"}` : "缺少带 Accuracy 的方案记录或指定基线",
      comparison.comparable ? "单次结果仍需多 Seed 复现并报告均值与波动" : comparison.issues.join("、"),
      "固定数据划分，为方案和基线补相同的多个 Seed",
      comparison.comparable && comparison.delta > 0,
      best && baseline ? [ref(best), ref(baseline)] : [],
    );
    const ablations = runs.filter(run => run.group === "ablation" && valid(run.accuracy)).map(run => {
      const base = baseFor(run, runs);
      return { run, base, check: Review.compare(run, base, project) };
    });
    const ablationClaim = (name, pattern, next) => {
      const matches = ablations.filter(({ run }) => pattern.test(`${run.variant || ""} ${run.experiment || ""}`));
      const confirmed = matches.find(({ base, check }) => base && check.comparable && check.delta < 0);
      const observed = matches[0];
      return claim(name,
        confirmed ? `${ref(confirmed.run)} 相对 ${ref(confirmed.base)} 的 Accuracy 下降 ${Math.abs(confirmed.check.delta).toFixed(1)} 个百分点（单次对照）` : observed ? `${ref(observed.run)} 已记录，但对照关系或条件不足以确认贡献` : "缺少明确标注的消融记录",
        confirmed ? "需复现多个 Seed，并核对消融只改变一个因素" : observed?.check.issues.join("、") || "需要填写 variant、baseline_id 和可比训练设置",
        next,
        Boolean(confirmed), confirmed ? [ref(confirmed.run), ref(confirmed.base)] : observed ? [ref(observed.run)] : []);
    };
    const text = ablationClaim("文本先验带来有效增益", /文本|text|prompt/i, "固定其余配置，比较原始类名、标签重排序和上下文描述");
    const fusion = ablationClaim("融合模块是主要贡献点", /融合|fusion|gate|门控/i, "建立明确基线，逐项移除模块并复现多个 Seed");
    const hardwareMatches = best && baseline && best.hardware && baseline.hardware && same(best.hardware, baseline.hardware) && same(best.batch, baseline.batch);
    const costsPresent = best && baseline && [best, baseline].every(run => ["params", "flops", "latency"].every(key => valid(run[key])));
    const costWins = costsPresent && ["params", "flops", "latency"].every(key => best[key] < baseline[key]);
    const efficiency = claim("方法具备轻量化优势",
      costsPresent ? `${ref(best)} / ${ref(baseline)}：Params ${best.params}/${baseline.params}，FLOPs ${best.flops}/${baseline.flops}，Latency ${best.latency}/${baseline.latency}` : "尚缺同一组对照的完整 Params、FLOPs、Latency",
      costsPresent && hardwareMatches && comparison.comparable ? "需注明测量脚本、设备、精度和推理协议" : "需补齐三个成本指标，并核对数据划分、Seed、硬件和 Batch",
      "同设备、同 Batch 测量参数量、FLOPs 与推理延迟",
      Boolean(costWins && hardwareMatches && comparison.comparable), best && baseline ? [ref(best), ref(baseline)] : []);
    const degraded = runs.filter(run => /blur|模糊|jpeg|遮挡|occlusion/i.test(`${run.variant || ""} ${run.experiment || ""}`));
    const robustness = claim("方法具备鲁棒性",
      degraded.length ? `已归档 ${degraded.length} 条标注退化类型的记录` : "尚无明确退化类型与强度的评测记录",
      "缺少与干净测试集及基线方法在相同退化条件下的 Acc/F1 下降幅度",
      "分别评测高斯模糊、JPEG 压缩和随机遮挡，并记录强度与下降幅度",
      false, degraded.map(ref));
    return { claims: [performance, text, fusion, efficiency, robustness], review };
  }
  const api = { audit };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EvidenceAudit = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
