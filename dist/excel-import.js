(function (root) {
  "use strict";
  const library = typeof module !== "undefined" && module.exports ? require("./vendor/xlsx.full.min.js") : root.XLSX;
  function isExcel(filename) { return /\.(xlsx|xls)$/i.test(filename); }
  function read(content, encoding = "array") {
    if (!library) throw new Error("Excel 解析组件未加载，请刷新页面重试。");
    const bytes = encoding === "base64" ? Uint8Array.from(atob(content), c => c.charCodeAt(0)) : new Uint8Array(content);
    const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
    if (!zip && !ole) throw new Error("文件不是有效的 Excel 工作簿，请选择 .xlsx 或 .xls 文件。");
    try {
      const workbook = library.read(bytes, { type: "array", cellStyles: true, cellFormula: true, sheetRows: 50002 });
      if (!workbook.SheetNames.length) throw new Error("没有工作表");
      return workbook;
    } catch { throw new Error("无法读取 Excel 文件，请检查文件是否损坏或已加密；加密文件需先解除密码保护。"); }
  }
  function table(workbook, sheetName) {
    if (!workbook.SheetNames.includes(sheetName)) throw new Error("原工作表已不存在，请重新选择工作表。");
    const sheet = workbook.Sheets[sheetName];
    if (!sheet || !sheet["!ref"]) throw new Error("该工作表为空，请选择其他工作表。");
    const range = library.utils.decode_range(sheet["!fullref"] || sheet["!ref"]);
    if (range.e.r - range.s.r > 50000 || range.e.c - range.s.c >= 256) throw new Error("单个工作表最多支持 50,000 条记录、256 列，请拆分后导入。");
    const matrix = [];
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row = [];
      for (let c = range.s.c; c <= range.e.c; c++) {
        const address = library.utils.encode_cell({ r, c });
        const cell = sheet[address];
        if (cell?.t === "e") throw new Error(`单元格 ${address} 包含 Excel 错误，请修正后导入。`);
        if (cell?.f && (cell.v === undefined || cell.v === null)) throw new Error(`公式 ${address} 没有已保存的计算结果，请在 Excel 中重新计算并保存。`);
        // Preserve raw numeric precision; mark percentage cells explicitly for the shared normalizer.
        row.push(cell && typeof cell.v === "number" && /%/.test(cell.z || "") ? `${cell.v * 100}%` : cell?.v ?? "");
      }
      if (row.some(value => String(value).trim() !== "")) matrix.push(row);
    }
    if (matrix.length < 2) throw new Error("该工作表没有实验记录，请选择其他工作表。第一行需为列名。");
    // Ignore trailing columns that only have formatting, without discarding unnamed data columns.
    while (matrix[0].length && matrix.every(row => String(row[row.length - 1]).trim() === "")) matrix.forEach(row => row.pop());
    const headers = matrix.shift().map(value => String(value).trim());
    if (headers.some(h => !h) || new Set(headers.map(h => h.toLowerCase())).size !== headers.length) throw new Error("Excel 表头不能为空或重复，请检查首个非空行。");
    return { headers, rows: matrix.map(row => Object.fromEntries(headers.map((h, i) => [h, row[i]]))) };
  }
  const api = { isExcel, read, table };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ExcelImport = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
