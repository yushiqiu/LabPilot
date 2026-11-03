(function (root) {
  "use strict";
  const defaults = [
    { id: "accuracy", name: "Accuracy", unit: "%", direction: 1, role: "performance" },
    { id: "f1", name: "F1", unit: "%", direction: 1, role: "performance" },
    { id: "loss", name: "Loss", unit: "", direction: -1, role: "performance" },
    { id: "params", name: "Params", unit: "M", direction: -1, role: "cost" },
    { id: "latency", name: "Latency", unit: "ms", direction: -1, role: "cost" },
    { id: "flops", name: "FLOPs", unit: "GFLOPs", direction: -1, role: "cost" },
  ];
  function validate(custom = []) {
    const ids = new Set(defaults.map(d => d.id)), names = new Set(defaults.map(d => d.name.toLowerCase()));
    for (const name of ["id", "run_id", "experiment", "exp", "model", "method", "group", "category", "type", "name", "lr", "learning_rate", "batch", "batch_size", "seed", "dataset", "split", "data_split", "config_id", "training_config", "baseline_id", "version_id", "version", "version_path", "baseline_version_id", "baseline_version", "variant", "hardware", "device", "note", "notes", "acc", "f1_score", "parameters", "latency_ms", "gflops", "模型", "方法", "实验", "实验名称", "版本", "备注", "数据集", "随机种子", "分组", "类型", "学习率", "准确率", "损失", "参数量", "延迟", "计算量"]) names.add(name);
    return custom.map(d => {
      const name = String(d.name || "").trim(), unit = String(d.unit || "").trim();
      if (!/^m_[a-zA-Z0-9_-]+$/.test(d.id) || ids.has(d.id) || !name || name.length > 60 || unit.length > 24 || names.has(name.toLowerCase())) throw new Error("指标名称不能为空或重复，指标标识需唯一。");
      if (![1, -1].includes(d.direction) || !["performance", "cost"].includes(d.role) || (d.role === "cost" && d.direction !== -1)) throw new Error("请设置指标方向；成本指标应越小越好。");
      ids.add(d.id); names.add(name.toLowerCase());
      return { id: d.id, name, unit, direction: d.direction, role: d.role, aliases: [...new Set([...(Array.isArray(d.aliases) ? d.aliases : []), d.column].filter(v => typeof v === "string" && v.trim()).map(v => v.trim()))] };
    });
  }
  function definitions(project = {}) { return [...defaults, ...validate(project.metricDefinitions || [])]; }
  function definition(project, id) { return definitions(project).find(d => d.id === id); }
  function value(run, id) { return defaults.some(d => d.id === id) ? run[id] : run.metrics?.[id]; }
  function format(value, definition) {
    if (typeof value !== "number" || !Number.isFinite(value)) return "—";
    const number = Math.abs(value) > 0 && Math.abs(value) < .001 ? value.toExponential(2) : String(Number(value.toFixed(3)));
    return number + (definition?.unit ? (definition.unit === "%" ? "%" : " " + definition.unit) : "");
  }
  function parseNumber(raw, definition, fraction = false, location = "") {
    if (raw === null || raw === undefined || String(raw).trim() === "") return null;
    const text = String(raw).trim(), percent = text.endsWith("%");
    if (percent && definition.unit !== "%") throw new Error(`${location} ${definition.name} 含百分号，请将单位设为 % 或修正源数据。`);
    const number = Number(percent ? text.slice(0, -1) : text);
    if (!Number.isFinite(number)) throw new Error(`${location} ${definition.name} 不是有效数字。`);
    return definition.unit === "%" && fraction && !percent ? number * 100 : number;
  }
  function snapshot(definition) { return JSON.stringify({ id: definition.id, name: definition.name, unit: definition.unit, direction: definition.direction, role: definition.role }); }
  const api = { defaults, validate, definitions, definition, value, format, parseNumber, snapshot };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MetricSchema = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
