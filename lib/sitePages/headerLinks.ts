// Finds header menu links that point at a page the website doesn't have.

import { isPlainObject } from "./mergeContent";

/** Fixed addresses of the website (Tech-Vedha-frontend/app). Service pages are passed in separately. */
const FIXED_PATHS = new Set(["/", "/about", "/contact", "/services", "/site-map", "/sitemap.xml", "/robots.txt"]);

/** Every link address in a Site document's header, trimmed, without empty ones. */
export function headerHrefs(site: unknown): string[] {
  const walk = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.flatMap(walk);
    if (!isPlainObject(value)) return [];
    return Object.entries(value).flatMap(([key, v]) =>
      typeof v === "string" ? (/^(href|[a-z]\w*Href)$/.test(key) && v.trim() ? [v.trim()] : []) : walk(v),
    );
  };
  return isPlainObject(site) ? walk(site.header) : [];
}

/** True when a link is external, an #anchor, a file, or a page that exists. `serviceSlugs` are the live service pages. */
export function isKnownHref(href: string, serviceSlugs: ReadonlySet<string>): boolean {
  if (!href.startsWith("/")) return true; // #anchor, https:, mailto:, tel:
  let path: string;
  try {
    path = new URL(href, "https://site.invalid").pathname.replace(/\/+$/, "") || "/";
  } catch {
    return false;
  }
  if (FIXED_PATHS.has(path)) return true;
  const service = /^\/services\/([^/]+)$/.exec(path);
  if (service) return serviceSlugs.has(service[1]);
  // Files in the website's public folder, such as /brand/brochure.pdf.
  return /^\/(?:brand|home|services|tools)\/.+\.[a-z0-9]+$/i.test(path);
}

/** Header links in `next` to a missing page. Links already saved in `current` are left alone, so old data can still be edited. */
export function findNewMissingHeaderLinks(current: unknown, next: unknown, serviceSlugs: ReadonlySet<string>): string[] {
  const saved = new Set(headerHrefs(current));
  return headerHrefs(next).filter((href) => !saved.has(href) && !isKnownHref(href, serviceSlugs));
}
