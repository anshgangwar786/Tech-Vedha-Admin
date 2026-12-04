// Which Tech Vedha website page a lead came from, as a name people can read.
// The website sends the path ("/services/app-development") and, when the page has a breadcrumb,
// its name ("App Development"). Saved in the lead's form details as "Page" (this label) and
// "Page URL" (the path); older leads only have "Page" holding the bare path.

export const PAGE_LABEL = "Page";
export const PAGE_URL_LABEL = "Page URL";

export const FIXED_PAGES: Record<string, string> = {
  "/": "Home page",
  "/about": "About page",
  "/contact": "Contact page",
  "/services": "Services page",
  "/site-map": "Site map page",
};

const titleCase = (slug: string) =>
  decodeURIComponent(slug)
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

/** "/" → "Home page", "/services/seo" → "Service page: SEO" (with the page's own name when known). */
export function pageLabel(path: string, name = ""): string {
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (FIXED_PAGES[clean]) return FIXED_PAGES[clean];
  const service = clean.match(/^\/services\/([^/]+)$/);
  if (service) {
    let fallback = service[1];
    try {
      fallback = titleCase(service[1]);
    } catch {}
    return `Service page: ${name || fallback}`;
  }
  return name ? `${name} (${clean})` : clean;
}

/** The page flag of a saved lead, or "" if it has none (e.g. added by hand). Handles older leads that saved the bare path. */
export function leadPage(formData: Record<string, unknown> | null | undefined): string {
  const raw = String(formData?.[PAGE_LABEL] ?? "").trim();
  return raw.startsWith("/") ? pageLabel(raw) : raw;
}
