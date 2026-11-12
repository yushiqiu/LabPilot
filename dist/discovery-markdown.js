(function (root) {
  "use strict";

  const escape = value => String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);

  function linkify(value) {
    const text = String(value);
    const pattern = /https?:\/\/[^\s<>"'`*，。；、）】]+/gi;
    let html = "", offset = 0;
    for (const match of text.matchAll(pattern)) {
      html += escape(text.slice(offset, match.index));
      const raw = match[0], urlText = raw.replace(/[.,;!?]+$/, "");
      try {
        const url = new URL(urlText);
        if (["http:","https:"].includes(url.protocol) && !url.username && !url.password) html += `<a href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${escape(urlText)}</a>`;
        else html += escape(urlText);
      } catch { html += escape(urlText); }
      html += escape(raw.slice(urlText.length));
      offset = match.index + raw.length;
    }
    return html + escape(text.slice(offset));
  }

  function inline(value) {
    return linkify(value)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function render(markdown) {
    const lines = String(markdown || "").replace(/\r\n?/g, "\n").split("\n");
    const blocks = [];
    let paragraph = [], list = [], listType = "", table = [];
    const flushParagraph = () => {
      if (paragraph.length) blocks.push(`<p>${inline(paragraph.join(" "))}</p>`);
      paragraph = [];
    };
    const flushList = () => {
      if (list.length) blocks.push(`<${listType}>${list.map(item => `<li>${inline(item)}</li>`).join("")}</${listType}>`);
      list = []; listType = "";
    };
    const flushTable = () => {
      if (!table.length) return;
      const cells = row => row.replace(/^\||\|$/g, "").split("|").map(cell => cell.trim());
      const [header, ...body] = table;
      const rows = body.filter(row => !/^\|[\s:|\-]+\|$/.test(row));
      blocks.push(`<div class="markdown-table-wrap"><table><thead><tr>${cells(header).map(cell => `<th>${inline(cell)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${cells(row).map(cell => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      table = [];
    };
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.startsWith("|") && line.endsWith("|")) { flushParagraph(); flushList(); table.push(line); continue; }
      flushTable();
      if (!line) { flushParagraph(); flushList(); continue; }
      const heading = line.match(/^(#{1,4})\s+(.+)$/);
      const unordered = line.match(/^[-*•]\s+(.+)$/);
      const ordered = line.match(/^\d+[.、)]\s+(.+)$/);
      if (heading) {
        flushParagraph(); flushList();
        const level = heading[1].length <= 3 ? 3 : 4;
        blocks.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      } else if (/^(---+|___+|\*\*\*+)\s*$/.test(line)) {
        flushParagraph(); flushList(); blocks.push("<hr>");
      } else if (line.startsWith(">")) {
        flushParagraph(); flushList();
        blocks.push(`<blockquote>${inline(line.replace(/^>\s*/, ""))}</blockquote>`);
      } else if (unordered || ordered) {
        flushParagraph();
        const nextType = ordered ? "ol" : "ul";
        if (listType && listType !== nextType) flushList();
        listType = nextType;
        list.push((ordered || unordered)[1]);
      } else {
        flushList(); paragraph.push(line);
      }
    }
    flushParagraph(); flushList(); flushTable();
    return blocks.join("\n");
  }

  const api = { render, linkify };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DiscoveryMarkdown = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
