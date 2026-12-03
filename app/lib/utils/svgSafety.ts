/**
 * An SVG is a document, not just a picture: opened directly from the media
 * folder it can run script on that domain. Returns why the file is unsafe,
 * or null when nothing active was found.
 */
export function findUnsafeSvgContent(buffer: Buffer): string | null {
  // UTF-16/32 text would slip past the plain-text checks below
  if (buffer.includes(0)) return "it is not UTF-8 text";
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return "it is not UTF-8 text";
  }
  // ISO-2022-JP hides markup behind escape bytes
  if (text.includes("\u001b")) return "it is not UTF-8 text";
  if (!/<svg[\s>]/i.test(text)) return "it is not an SVG document";
  if (/<!DOCTYPE/i.test(text) || /<!ENTITY/i.test(text)) return "it contains a DOCTYPE or entity declaration";
  // The only processing instruction allowed is an opening <?xml … ?> that says UTF-8.
  // Others, such as <?xml-stylesheet … ?>, can load an XSLT file that runs script.
  const declaration = /^\s*<\?xml\s([^?]*)\?>/i.exec(text);
  if (declaration) {
    const encoding = /encoding\s*=\s*["']([^"']*)["']/i.exec(declaration[1]);
    if (encoding ? !/^(?:utf-?8|us-ascii)$/i.test(encoding[1].trim()) : /encoding/i.test(declaration[1])) {
      return "its declared text encoding is not UTF-8";
    }
  }
  if (text.slice(declaration?.[0].length ?? 0).includes("<?")) return "it contains a processing instruction (such as a stylesheet)";
  // The namespace prefix is matched loosely: XML allows "." and non-ASCII
  // letters in it (<a.b:script>), not just [\w-]
  if (/<\s*(?:[^\s<>/:="']+:)?script/i.test(text)) return "it contains a <script> element";
  if (/<\s*(?:[^\s<>/:="']+:)?(?:foreignObject|iframe|embed|object|handler|listener)[\s/>]/i.test(text)) {
    return "it contains a <foreignObject>, <iframe>, <embed>, <object> or event element";
  }
  if (/[\s"'/]on[a-z]+\s*=/i.test(text)) return "it contains an on* event-handler attribute";
  // "javascript:" can be hidden with character references or whitespace
  const decoded = text
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(Math.min(parseInt(dec, 10), 0x10ffff)))
    .replace(/&colon;/gi, ":")
    .replace(/&(?:Tab|NewLine);/g, "")
    .replace(/[\s\u0000-\u001f]+/g, "");
  if (/(?:java|vb)script:/i.test(decoded)) return "it contains a javascript: URL";
  // Embedded pictures and fonts are fine; embedded HTML, XML or SVG is not.
  if (/data:(?!image\/(?:png|jpe?g|gif|webp|avif)[;,]|font\/|application\/(?:x-)?font)[a-z0-9.+-]+\/[a-z0-9.+-]+/i.test(decoded)) {
    return "it embeds a data: URL that is not a picture or font";
  }
  // <set>/<animate> can add an event handler after the page loads
  if (/attributeName=["']?on/i.test(decoded)) return "it animates an event-handler attribute";
  return null;
}
