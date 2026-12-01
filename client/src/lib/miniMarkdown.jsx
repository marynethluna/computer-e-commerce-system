import { Fragment } from "react";
import { Link } from "react-router-dom";

/**
 * Minimal, SAFE Markdown → React renderer for AI-assistant replies (no HTML is ever injected – everything becomes
 * React text nodes, so a reply can't run scripts). Supports what the assistant uses:
 * paragraphs, "- " / "* " / "1." lists, ### headings, **bold**, *italic*, `code` and [links](/product/…) – links
 * are limited to this site's paths and https URLs.
 */
const INLINE =
  /(\*\*[^*\n]+\*\*|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|\*[^*\n]+\*|_[^_\n]+_)/g;

function inline(text, keyBase) {
  const out = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const key = `${keyBase}-${i++}`;
    if (t.startsWith("**"))
      out.push(
        <strong key={key} className="font-semibold">
          {t.slice(2, -2)}
        </strong>,
      );
    else if (t.startsWith("`"))
      out.push(<code key={key}>{t.slice(1, -1)}</code>);
    else if (t.startsWith("[")) {
      const [, label, href] = t.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/) || [];
      if (href?.startsWith("/") && !href.startsWith("//"))
        out.push(
          <Link key={key} to={href}>
            {label}
          </Link>,
        );
      else if (/^https:\/\//i.test(href || ""))
        out.push(
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow"
          >
            {label}
          </a>,
        );
      else out.push(label || t);
    } else out.push(<em key={key}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function MiniMarkdown({ text = "", className = "" }) {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const blocks = [];
  let list = null; // { ordered, items: [] }
  let para = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", text: para.join(" ") });
    para = [];
  };
  const flushList = () => {
    if (list)
      blocks.push({ type: list.ordered ? "ol" : "ul", items: list.items });
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const num = line.match(/^\d+[.)]\s+(.*)$/);
    const head = line.match(/^#{1,6}\s+(.*)$/);
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    if (bullet || num) {
      flushPara();
      const ordered = Boolean(num);
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((bullet || num)[1]);
      continue;
    }
    if (head) {
      flushPara();
      flushList();
      blocks.push({ type: "h", text: head[1] });
      continue;
    }
    if (list && /^\s{2,}/.test(raw)) {
      list.items[list.items.length - 1] += ` ${line}`;
      continue;
    } // wrapped list item
    flushList();
    para.push(line);
  }
  flushPara();
  flushList();

  return (
    <div className={`hx-ai__md ${className}`}>
      {blocks.map((b, i) => {
        if (b.type === "p") return <p key={i}>{inline(b.text, i)}</p>;
        if (b.type === "h")
          return (
            <p key={i} className="font-semibold">
              {inline(b.text.replace(/\*\*/g, ""), i)}
            </p>
          );
        const Tag = b.type;
        return (
          <Tag key={i}>
            {b.items.map((it, j) => (
              <li key={j}>
                <Fragment>{inline(it, `${i}-${j}`)}</Fragment>
              </li>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}
