"use strict";

async function collectQwenStream(body, onDelta = () => {}) {
  if (!body) throw new Error("模型未返回流式内容。");
  const decoder = new TextDecoder();
  let buffer = "", text = "", finished = false, finishReason = "";
  function consume(block) {
    const data = block.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
    if (!data) return;
    if (data === "[DONE]") { finished = true; return; }
    const parsed = JSON.parse(data);
    const choice = parsed.choices?.[0];
    const delta = choice?.delta?.content;
    if (typeof delta === "string" && delta) { text += delta; onDelta(delta); }
    if (choice?.finish_reason) finishReason = choice.finish_reason;
  }
  for await (const chunk of body) {
    buffer += decoder.decode(chunk,{stream:true});
    buffer = buffer.replace(/\r\n/g,"\n");
    let end;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      consume(buffer.slice(0,end));
      buffer = buffer.slice(end+2);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) consume(buffer);
  if (finishReason === "length") throw new Error("模型输出达到长度上限，请改用快速判断或缩小分析范围。");
  if (!finished && !finishReason) throw new Error("模型流式响应中断，请重试。");
  if (!text) throw new Error("Qwen returned an empty response");
  return text;
}

module.exports = { collectQwenStream };
