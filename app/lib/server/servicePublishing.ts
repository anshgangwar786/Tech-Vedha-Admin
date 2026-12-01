// Publishing of the service pages added in the Service catalogue ("services" → added[].page).
//
// A new service's page starts as a DRAFT: anyone who may edit pages can build it and check it with Preview, but only
// a user holding PERMISSIONS.PAGES_PUBLISH (the Super Admin, or a role they ticked it for) can put it live, take it
// offline, or change the address / remove a page that is live. Enforced here on the server, not only in the editor.

import { addedServiceSlugs } from "@/lib/sitePages/serviceSlugs";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The addresses (slugs) of the added services whose page is live, from a (normalized) catalogue document. */
export function publishedServiceSlugs(content: unknown): Set<string> {
  const doc = isObject(content) ? content : {};
  const items = Array.isArray(doc.items) ? doc.items.filter(isObject) : [];
  const added = Array.isArray(doc.added) ? doc.added.filter(isObject) : [];
  const slugs = addedServiceSlugs(
    items.flatMap((item) => [str(item.id), str(item.slug)]),
    added.map((item) => ({ title: str(item.title), slug: str(item.slug) })),
  );
  return new Set(added.flatMap((item, i) => (item.page === true && slugs[i] ? [slugs[i] as string] : [])));
}

/** True when the two catalogue versions have exactly the same live service pages. */
export function samePublishedPages(before: unknown, after: unknown): boolean {
  const a = publishedServiceSlugs(before);
  const b = publishedServiceSlugs(after);
  return a.size === b.size && [...a].every((slug) => b.has(slug));
}

/**
 * True when the two catalogue versions look the same to the public: the same built-in services and the same live
 * added services, with the same names, summaries and addresses (the header menu, homepage, footer and structured
 * data are built from these). Edits to draft services don't count.
 */
export function sameLiveCatalogue(before: unknown, after: unknown): boolean {
  return JSON.stringify(publicServicesCatalogue(before)) === JSON.stringify(publicServicesCatalogue(after));
}

export const PUBLISH_DENIED_MESSAGE =
  "Only the Super Admin (or someone they allow) can change what visitors see in the service catalogue: publish a new service page, take one offline, or rename, edit or remove a live service. Undo that change (edits to draft services are fine) and save again — or ask the Super Admin to make it.";

/**
 * The catalogue with one added service's page switched live (`publish: true`) or back to draft. Null when no added
 * service has that address.
 */
export function withPagePublished(content: unknown, slug: string, publish: boolean): Record<string, unknown> | null {
  const doc = isObject(content) ? content : {};
  const items = Array.isArray(doc.items) ? doc.items.filter(isObject) : [];
  const added = Array.isArray(doc.added) ? doc.added.filter(isObject) : [];
  const slugs = addedServiceSlugs(
    items.flatMap((item) => [str(item.id), str(item.slug)]),
    added.map((item) => ({ title: str(item.title), slug: str(item.slug) })),
  );
  const index = slugs.indexOf(slug);
  if (index === -1) return null;
  return { ...doc, added: added.map((item, i) => (i === index ? { ...item, page: publish } : item)) };
}

/**
 * The catalogue as the public site may see it: added services whose page is still a draft (`page !== true`) are
 * removed, so their names and summaries never reach a visitor (structured data, page source, the public API).
 *
 * An added service's slug is made unique against the services listed BEFORE it ("apps" → "apps-2"), so dropping a
 * draft could shift the address of a live service after it. Each live service therefore keeps the slug it has in the
 * full catalogue, written into its `slug` field, which the website then reads back unchanged.
 */
export function publicServicesCatalogue(content: unknown): Record<string, unknown> {
  const doc = isObject(content) ? content : {};
  const items = Array.isArray(doc.items) ? doc.items.filter(isObject) : [];
  const added = Array.isArray(doc.added) ? doc.added.filter(isObject) : [];
  const slugs = addedServiceSlugs(
    items.flatMap((item) => [str(item.id), str(item.slug)]),
    added.map((item) => ({ title: str(item.title), slug: str(item.slug) })),
  );
  return {
    ...doc,
    added: added.flatMap((item, i) => (item.page === true && slugs[i] ? [{ ...item, slug: slugs[i] }] : [])),
  };
}
