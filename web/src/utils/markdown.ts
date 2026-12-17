import { Marked } from "marked";

const escapeHtml = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Allow only http(s), mailto, in-page and relative links; anything else
// (javascript:, data:, vbscript: ...) is dropped.
const isSafeUrl = (href: string): boolean => {
  // eslint-disable-next-line no-control-regex
  const url = href.trim().replace(/[\u0000-\u001F\u007F\s]+/g, "").toLowerCase();
  if (/^(https?:|mailto:)/.test(url)) return true;
  return !/^[a-z][a-z0-9+.-]*:/.test(url);
};

// Checklist content comes from a remote repo and is injected as HTML, so raw
// HTML in markdown is escaped and link/image URLs are restricted.
const md = new Marked({
  async: false,
  renderer: {
    html(html: string) {
      return escapeHtml(html);
    },
    link(href: string, title: string | null | undefined, text: string) {
      if (!isSafeUrl(href)) return text;
      const t = title ? ` title="${escapeHtml(title)}"` : "";
      return `<a href="${escapeHtml(href)}"${t}>${text}</a>`;
    },
    image(href: string, title: string | null, text: string) {
      if (!isSafeUrl(href)) return escapeHtml(text);
      const t = title ? ` title="${escapeHtml(title)}"` : "";
      return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${t}>`;
    },
  },
});

export const parseMarkdown = (text: string | undefined): string =>
  (md.parse(text || "") as string) || "";
