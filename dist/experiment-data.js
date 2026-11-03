(function (root) {
  "use strict";
  const metricSchema = typeof module !== "undefined" && module.exports ? require("./metric-schema") : root.MetricSchema;
  const fields = {
    id: ["id", "run_id", "记录id"],
    experiment: ["experiment", "exp", "name", "实验名称", "实验"],
    group: ["group", "type", "category", "实验类型", "分组", "类型"],
    model: ["model", "method", "模型", "方法"],
    lr: ["lr", "learning_rate", "学习率"],
    batch: ["batch", "batch_size", "批大小"],
    seed: ["seed", "随机种子"],
    accuracy: ["accuracy", "acc", "准确率"],
    f1: ["f1", "f1_score"], loss: ["loss", "损失"],
    params: ["params", "parameters", "参数量"],
    note: ["note", "notes", "备注"],
    dataset: ["dataset", "数据集"], split: ["split", "data_split", "数据划分"],
    config_id: ["config_id", "training_config", "训练配置", "配置id"],
    baseline_id: ["baseline_id", "对照id", "基线id"], variant: ["variant", "干预因素", "变体"],
    hardware: ["hardware", "device", "硬件"], latency: ["latency", "latency_ms", "延迟"],
    flops: ["flops", "gflops", "计算量"],
    version_id: ["version_id", "version", "version_path", "版本", "版本路径"],
    baseline_version_id: ["baseline_version_id", "baseline_version", "对照版本"],
    code_ref: ["code_ref", "commit", "git_commit", "代码版本"],
    data_ref: ["data_ref", "dataset_version", "数据版本"],
    eval_ref: ["eval_ref", "evaluation_script", "评估脚本"],
    command: ["command", "run_command", "运行命令"],
    log_url: ["log_url", "log_path", "日志链接"],
  };
  function parse(text, filename = "data.csv") {
    text = text.replace(/^\uFEFF/, "");
    if (/\.json$/i.test(filename)) {
      const data = JSON.parse(text);
      const rows = Array.isArray(data) ? data : data.runs;
      if (!Array.isArray(rows) || !rows.length || rows.some(r => !r || typeof r !== "object" || Array.isArray(r))) {
        throw new Error("JSON 应为记录对象数组，或包含 runs 数组。");
      }
      return { headers: [...new Set(rows.flatMap(Object.keys))], rows };
    }
    const firstLine = text.split(/\r?\n/, 1)[0];
    const separator = /\.tsv$/i.test(filename) || firstLine.includes("\t") ? "\t" : ",";
    const matrix = [];
    let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
        else if (quoted || !cell) quoted = !quoted;
        else throw new Error("CSV 引号格式有误。");
      } else if (!quoted && (char === separator || char === "\n" || char === "\r")) {
        row.push(cell.trim()); cell = "";
        if (char !== separator) {
          if (row.some(Boolean)) matrix.push(row);
          row = [];
          if (char === "\r" && text[i + 1] === "\n") i++;
        }
      } else cell += char;
    }
    if (quoted) throw new Error("CSV 含有未闭合的引号，请等待文件写入完成后重试。");
    row.push(cell.trim());
    if (row.some(Boolean)) matrix.push(row);
    const headers = matrix.shift() || [];
    if (!headers.length || new Set(headers.map(h => h.toLowerCase())).size !== headers.length || headers.some(h => !h)) {
      throw new Error("表头不能为空或重复。");
    }
    if (!matrix.length) throw new Error("文件中没有实验记录。");
    return { headers, rows: matrix.map((values, i) => {
      if (values.length !== headers.length) throw new Error(`第 ${i + 2} 行列数与表头不一致。`);
      return Object.fromEntries(headers.map((h, j) => [h, values[j]]));
    }) };
  }
  function autoMap(headers) {
    return Object.fromEntries(Object.entries(fields).map(([field, aliases]) =>
      [field, headers.find(h => aliases.includes(h.trim().toLowerCase())) || ""]));
  }
  function normalize(table, mapping, options = {}) {
    if (!mapping.experiment && !mapping.model) throw new Error("请至少映射实验名称或模型列。");
    const custom = options.customMetrics || [];
    metricSchema.validate(custom);
    const claimed = [...Object.values(mapping).filter(Boolean), ...custom.map(d => d.column).filter(Boolean)];
    if (new Set(claimed).size !== claimed.length) throw new Error("同一源列不能同时映射到多个字段或指标。");
    for (const column of claimed) if (!table.headers.includes(column)) throw new Error(`源文件缺少已映射列：${column}`);
    return table.rows.map((row, index) => {
      const get = f => String(row[mapping[f]] ?? "").trim();
      const run = {};
      for (const key of Object.keys(fields)) run[key] = get(key);
      run.experiment ||= run.model;
      run.model ||= run.experiment;
      if (!run.experiment) throw new Error(`第 ${index + 2} 行缺少实验名称和模型。`);
      run.group = options.group || run.group || "custom";
      run.version_id = options.version || run.version_id;
      for (const key of ["accuracy", "f1", "loss", "params", "latency", "flops"]) {
        run[key] = metricSchema.parseNumber(get(key), metricSchema.defaults.find(d => d.id === key), !!options.fraction && ["accuracy", "f1"].includes(key), `第 ${index + 2} 行`);
      }
      for (const key of ["lr", "batch", "seed"]) run[key] ||= "-";
      run.metrics = Object.fromEntries(custom.filter(d => d.column).map(d => [d.id, metricSchema.parseNumber(row[d.column], d, !!d.fraction, `第 ${index + 2} 行`)]));
      run.extraFields = Object.fromEntries(table.headers.filter(h => !claimed.includes(h)).map(h => [h, row[h]]));
      return run;
    });
  }
  function key(run) {
    return run.id ? JSON.stringify(["id", run.version_id || "", run.id]) : JSON.stringify([run.version_id || "", run.experiment, run.model, run.group, String(run.lr), String(run.batch), String(run.seed)]);
  }
  function merge(existing, incoming, replace = false, mappedColumns = []) {
    const map = new Map((replace ? [] : existing).map(r => [key(r), r]));
    let added = 0, updated = 0;
    for (const run of incoming) {
      if (map.has(key(run))) updated++; else added++;
      const previous = map.get(key(run));
      const previousExtra = Object.fromEntries(Object.entries(previous?.extraFields || {}).filter(([column]) => !mappedColumns.includes(column)));
      map.set(key(run), { ...run, uid: run.uid || previous?.uid || "", metrics: { ...previous?.metrics, ...run.metrics }, extraFields: { ...previousExtra, ...run.extraFields } });
    }
    return { runs: [...map.values()], added, updated };
  }
  const api = { fields, parse, autoMap, normalize, merge, key };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExperimentData = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
