import { NextResponse, type NextRequest } from "next/server";
import prisma from "@/app/lib/config/db";
import { isSitePageKey, normalizeSitePage } from "@/app/lib/server/jmtSitePages";
import { addedServiceSlugOf } from "@/app/lib/content/site-pages";
import { publicServicesCatalogue, publishedServiceSlugs } from "@/app/lib/server/servicePublishing";
import { hasSharedSecret } from "@/app/lib/utils/leadThrottle";

// Public: one JMT site page for jmt-frontend (server/sitePages.ts).
// Answers 200 with { page: null } when nothing is saved, so the frontend can
// cache that answer too (tagged) and show its bundled copy.
//
// Draft (unpublished) added services are never served here: they are removed
// from "services", and their own page ("service-<slug>") answers { page: null }.
// Only jmt-frontend's server, proving the shared REVALIDATE_SECRET, gets them —
// it asks for that while an editor previews a draft page (never cached there).
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const headers = { "Cache-Control": "no-store" };
  if (!isSitePageKey(key)) return NextResponse.json({ page: null }, { headers });

  try {
    const withDrafts = req.headers.has("x-revalidate-secret") && hasSharedSecret(req);
    const addedSlug = addedServiceSlugOf(key);
    if (addedSlug && !withDrafts && !(await isPublished(addedSlug))) {
      return NextResponse.json({ page: null }, { headers });
    }

    const row = await prisma.jmtSitePage.findUnique({ where: { key }, select: { content: true, updatedAt: true } });
    if (!row) return NextResponse.json({ page: null }, { headers });
    const content = normalizeSitePage(key, row.content);
    const page = {
      content: key === "services" && !withDrafts ? publicServicesCatalogue(content) : content,
      updatedAt: row.updatedAt,
    };
    return NextResponse.json({ page }, { headers });
  } catch (error) {
    console.error(`[site-pages] reading "${key}" failed:`, error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}

/** True when the added service with this address has its page live. */
async function isPublished(slug: string): Promise<boolean> {
  const row = await prisma.jmtSitePage.findUnique({ where: { key: "services" }, select: { content: true } });
  return publishedServiceSlugs(normalizeSitePage("services", row?.content ?? null)).has(slug);
}
