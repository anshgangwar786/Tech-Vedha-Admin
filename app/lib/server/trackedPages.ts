// Every website page the Page Performance report lists: the fixed pages, the built-in service pages and the pages
// of services added in the Service catalogue ("Page" on). Added services appear here the moment they go live,
// so a new service page is tracked without any setup.

import prisma from "@/app/lib/config/db";
import { FIXED_PAGES, pageLabel } from "@/utils/leadPage";
import { SITE_PAGES } from "@/app/lib/content/site-pages";
import { addedServiceSlugs } from "@/lib/sitePages/serviceSlugs";
import { normalizeSitePage } from "@/app/lib/server/jmtSitePages";

export type PageKind = "main" | "service";

export interface TrackedPage {
  path: string;
  name: string;
  kind: PageKind;
}

/** "/services/seo/" → "/services/seo"; anything that isn't a plain site path → "". */
export function cleanPath(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const path = raw.trim().split(/[?#]/)[0];
  if (!/^\/[\w\-./~%]*$/.test(path) || path.startsWith("//") || path.length > 200) return "";
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

async function readTrackedPages(): Promise<TrackedPage[]> {
  const pages: TrackedPage[] = Object.entries(FIXED_PAGES).map(([path, name]) => ({ path, name, kind: "main" }));

  const row = await prisma.jmtSitePage.findUnique({ where: { key: "services" } });
  const content = normalizeSitePage("services", row?.content ?? null) as {
    items: { id: string; slug: string; title: string }[];
    added: { title: string; slug: string; page: boolean }[];
  };
  // Built-in services that have their own page (an editor in SITE_PAGES, e.g. "service-apps").
  for (const item of content.items) {
    if (`service-${item.id}` in SITE_PAGES) {
      const path = `/services/${item.slug}`;
      pages.push({ path, name: pageLabel(path, item.title.trim()), kind: "service" });
    }
  }
  const slugs = addedServiceSlugs(
    content.items.flatMap((item) => [item.id, item.slug]),
    content.added,
  );
  content.added.forEach((item, i) => {
    const slug = slugs[i];
    if (!slug || !item.page) return;
    const path = `/services/${slug}`;
    pages.push({ path, name: pageLabel(path, item.title.trim()), kind: "service" });
  });
  return pages;
}

// Visits arrive on every page open: re-read the catalogue at most once a minute.
const TTL_MS = 60_000;
let cached: { at: number; pages: Promise<TrackedPage[]> } | null = null;

export function trackedPages(): Promise<TrackedPage[]> {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    const pages = readTrackedPages().catch((error) => {
      console.error("[page-performance] reading the page list failed:", error);
      cached = null;
      return Object.entries(FIXED_PAGES).map(([path, name]) => ({ path, name, kind: "main" as const }));
    });
    cached = { at: Date.now(), pages };
  }
  return cached.pages;
}
