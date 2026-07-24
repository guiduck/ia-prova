type RichTextProps = {
  html?: string | null;
  fallback: string;
  className?: string;
};

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "sup",
  "sub",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td"
]);

export function RichText({ html, fallback, className }: RichTextProps) {
  if (!html) {
    return <span className={className}>{fallback}</span>;
  }

  return <span className={className} dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(html) }} />;
}

export function sanitizeRichTextHtml(html: string) {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, (tag) => {
      const closing = /^<\s*\//.test(tag);
      const name = tag.match(/^<\s*\/?\s*([a-z0-9]+)/i)?.[1]?.toLowerCase();

      if (!name || !ALLOWED_TAGS.has(name)) {
        return "";
      }

      return closing ? `</${name}>` : `<${name}>`;
    });
}
