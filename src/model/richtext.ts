// The small markup the text fields accept: `code`, **bold**, [link](https://...),
// and a blank line between paragraphs. Everything else is shown as typed.

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Only http and https, for links that go out of the page
export function webUrl(url: string): string | null {
  const u = url.trim();
  return /^https?:\/\/[^\s"'<>`]+$/i.test(u) ? u : null;
}

function safeUrl(url: string): string | null {
  const u = url.trim();
  if (/^(https?:|mailto:)/i.test(u) || u.startsWith("#") || u.startsWith("/")) return u;
  return null;
}

// One paragraph's worth of markup to HTML
export function inline(src: string): string {
  let out = "";
  let i = 0;
  let bold = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i) {
        out += `<code>${escapeHtml(src.slice(i + 1, end))}</code>`;
        i = end + 1;
        continue;
      }
    }
    if (ch === "*" && src[i + 1] === "*") {
      if (bold || src.indexOf("**", i + 2) > i) {
        out += bold ? "</strong>" : "<strong>";
        bold = !bold;
        i += 2;
        continue;
      }
    }
    if (ch === "[") {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(src.slice(i));
      if (m) {
        const href = safeUrl(m[2]);
        if (href) {
          out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${inline(m[1])}</a>`;
          i += m[0].length;
          continue;
        }
      }
    }
    out += escapeHtml(ch);
    i++;
  }
  if (bold) out += "</strong>";
  return out;
}

// Paragraph text to HTML. Single line breaks stay as spaces, blank lines start a new paragraph.
export function paragraphs(src: string): string[] {
  return src
    .split(/\n\s*\n/)
    .map(p => p.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .map(inline);
}

// The page puts this inside one <p>, so paragraphs are kept apart with a blank line instead
export function toHtml(src: string | undefined): string {
  return paragraphs(src || "").join("<br><br>");
}

export function plain(src: string): string {
  return src.replace(/\*\*/g, "").replace(/`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

// For pages written before this markup existed: <code>, <strong> and links back to markup
export function fromHtml(html: string): string {
  return html
    .replace(/<code>(.*?)<\/code>/g, "`$1`")
    .replace(/<strong>(.*?)<\/strong>/g, "**$1**")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g, "[$2]($1)")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&times;/g, "×")
    .replace(/&amp;/g, "&");
}
