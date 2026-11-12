const test = require("node:test");
const assert = require("node:assert/strict");
const { collectQwenStream } = require("../qwen-stream");

async function* chunks(parts) { for (const part of parts) yield Buffer.from(part); }

test("Qwen streaming chunks join across packet boundaries", async () => {
  const parts = [
    'data: {"choices":[{"delta":{"content":"参考"},"finish_reason":null}]}\n',
    '\ndata: {"choices":[{"delta":{"content":"论文"},"finish_reason":"stop"}]}\n\n',
    'data: [DONE]\n\n',
  ];
  const updates = [];
  assert.equal(await collectQwenStream(chunks(parts),part => updates.push(part)),"参考论文");
  assert.deepEqual(updates,["参考","论文"]);
});

test("Qwen streaming rejects truncated answers", async () => {
  await assert.rejects(collectQwenStream(chunks(['data: {"choices":[{"delta":{"content":"partial"},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n'])),/长度上限/);
});
