const { test } = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("../dist/vendor/xlsx.full.min.js");
const excel = require("../dist/excel-import");
const data = require("../dist/experiment-data");

function fixture(bookType) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "空表");
  const sheet = XLSX.utils.aoa_to_sheet([
    ["id", "实验名称", "模型", "准确率", "F1", "loss", "备注"],
    ["001", "注意力消融", "ResNet", 0.9425, 0, 0.25, "含逗号,和换行\n第二行"],
  ]);
  sheet.D2.z = "0.00%";
  XLSX.utils.book_append_sheet(book, sheet, "消融结果");
  return Buffer.from(XLSX.write(book, { type: "buffer", bookType }));
}
for (const type of ["xlsx", "xls"]) {
  test(`${type} keeps sheet names, Chinese headers, IDs, percentages and zeros`, () => {
    const book = excel.read(fixture(type));
    assert.deepEqual(book.SheetNames, ["空表", "消融结果"]);
    assert.throws(() => excel.table(book, "空表"), /空|没有实验记录/);
    const table = excel.table(book, "消融结果");
    const [run] = data.normalize(table, data.autoMap(table.headers), { fraction: true });
    assert.equal(run.id, "001"); assert.equal(run.accuracy, 94.25);
    assert.equal(run.f1, 0); assert.equal(run.loss, 0.25);
    assert.equal(run.note, "含逗号,和换行\n第二行");
  });
}
test("binary synchronization decodes base64 and preserves workbook data", () => {
  const book = excel.read(fixture("xlsx").toString("base64"), "base64");
  assert.equal(excel.table(book, "消融结果").rows.length, 1);
  assert.throws(() => excel.table(book, "已删除的表"), /不存在/);
});
test("rejects fake workbooks, duplicate headers and uncached formulas", () => {
  assert.throws(() => excel.read(Buffer.from("model,accuracy\nA,90")), /不是有效/);
  const duplicate = { SheetNames: ["S"], Sheets: { S: XLSX.utils.aoa_to_sheet([["model", "model"], ["A", 1]]) } };
  assert.throws(() => excel.table(duplicate, "S"), /重复/);
  const sheet = XLSX.utils.aoa_to_sheet([["model", "accuracy"], ["A", 90]]);
  sheet.B2 = { t: "n", f: "1+1" };
  const book = { SheetNames: ["S"], Sheets: { S: sheet } };
  assert.throws(() => excel.table(book, "S"), /计算结果/);
  sheet.B2.v = 2;
  assert.equal(excel.table(book, "S").rows[0].accuracy, 2);
});
