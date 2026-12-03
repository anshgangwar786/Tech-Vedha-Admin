import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import prisma from "@/app/lib/config/db";
import { syncSavedSitePage } from "@/app/lib/server/previewStore";
import { hasPermission, requirePermission } from "@/app/lib/utils/authorization";
import { PUBLISH_DENIED_MESSAGE, publishedServiceSlugs, sameLiveCatalogue } from "@/app/lib/server/servicePublishing";
import { PERMISSIONS, CONTENT_PERMISSIONS } from "@/app/lib/constants/permissions";
import {
  errorResponse,
  isSitePageKey,
  normalizeSitePage,
  revalidateSitePage,
  staleClientResponse,
} from "@/app/lib/server/jmtSitePages";
import { pushContactSettings, withContactSettings } from "@/app/lib/server/contactSettingsSync";
import { SERVICE_PAGE_KEYS, SITE_PAGES, getSitePageDefinition } from "@/app/lib/content/site-pages";
import { findFormatProblems } from "@/lib/sitePages/contactFormats";
import { findUnsafeLinks } from "@/lib/sitePages/mergeContent";
import { findNewMissingHeaderLinks } from "@/lib/sitePages/headerLinks";

/** The Contact page shows the live email / phone / WhatsApp settings in its rows; other pages as saved. */
const forEditor = (key: string, content: unknown) => (key === "contact" ? withContactSettings(content) : content);

// One JMT site page (About, Contact, Join our crew) — dashboard read / save /
// reset. The page always exists on the website: without a saved document it
// shows the bundled copy, which is also what GET returns then.

type Context = { params: Promise<{ key: string }> };

const unknownPage = () => NextResponse.json({ success: false, message: "Unknown page" }, { status: 404 });

export async function GET(req: NextRequest, { params }: Context) {
  const auth = await requirePermission(req, CONTENT_PERMISSIONS);
  if (auth instanceof NextResponse) return auth;
  const { key } = await params;
  if (!isSitePageKey(key)) return unknownPage();
  const stale = staleClientResponse();
  if (stale) return stale;

  try {
    const row = await prisma.jmtSitePage.findUnique({ where: { key } });
    return NextResponse.json({
      success: true,
      exists: Boolean(row),
      updatedAt: row?.updatedAt ?? null,
      content: await forEditor(key, normalizeSitePage(key, row?.content ?? null)),
    });
  } catch (error) {
    return errorResponse(`Loading the "${key}" page`, error);
  }
}

// PUT — save. Body: { content }.
export async function PUT(req: NextRequest, { params }: Context) {
  const auth = await requirePermission(req, PERMISSIONS.CONTENT_EDIT);
  if (auth instanceof NextResponse) return auth;
  const { key } = await params;
  if (!isSitePageKey(key)) return unknownPage();
  const stale = staleClientResponse();
  if (stale) return stale;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body.content !== "object" || body.content === null || Array.isArray(body.content)) {
      return NextResponse.json({ success: false, message: "content must be a JSON object" }, { status: 400 });
    }
    // Links must be site paths, #anchors, https://, mailto: or tel: (a `javascript:` link would break the button).
    const [badLink] = findUnsafeLinks(body.content);
    if (badLink) {
      return NextResponse.json(
        {
          success: false,
          message: `Links must start with /, #, https://, mailto: or tel: (${badLink.split(".").join(" → ")})`,
        },
        { status: 400 },
      );
    }
    // Never trust the client shape: unknown keys dropped, bad values and unsafe image URLs reverted.
    const content = normalizeSitePage(key, body.content) as Prisma.InputJsonValue;
    // Email / phone / WhatsApp fields must be usable as mailto: / tel: / wa.me links (same check as the editor).
    const [problem] = findFormatProblems(getSitePageDefinition(key).formats, content);
    if (problem) {
      return NextResponse.json(
        { success: false, message: `${problem.message} (${problem.path.join(" → ")})` },
        { status: 400 },
      );
    }
    // A header link must not lead to a "page not found". Only new or changed links are checked.
    if (key === "site") {
      const [current, catalogue] = await Promise.all([
        prisma.jmtSitePage.findUnique({ where: { key }, select: { content: true } }),
        prisma.jmtSitePage.findUnique({ where: { key: "services" }, select: { content: true } }),
      ]);
      const slugs = publishedServiceSlugs(normalizeSitePage("services", catalogue?.content ?? null));
      for (const pageKey of SERVICE_PAGE_KEYS) slugs.add(SITE_PAGES[pageKey].path.split("/").pop() ?? "");
      const [missing] = findNewMissingHeaderLinks(normalizeSitePage(key, current?.content ?? null), content, slugs);
      if (missing) {
        return NextResponse.json(
          { success: false, message: `The header links to ${missing}, but the website has no published page there.` },
          { status: 400 },
        );
      }
    }
    // Changing what visitors see in the catalogue (publishing, taking offline, renaming or editing a live service)
    // needs the publish permission. Draft services can be edited by anyone who may edit pages.
    if (key === "services" && !hasPermission(auth, PERMISSIONS.PAGES_PUBLISH)) {
      const current = await prisma.jmtSitePage.findUnique({ where: { key }, select: { content: true } });
      if (!sameLiveCatalogue(normalizeSitePage(key, current?.content ?? null), content)) {
        return NextResponse.json({ success: false, message: PUBLISH_DENIED_MESSAGE }, { status: 403 });
      }
    }
    const row = await prisma.jmtSitePage.upsert({
      where: { key },
      create: { key, content },
      update: { content },
    });
    syncSavedSitePage(key, row.content);
    // Email, phone or WhatsApp number changed on the Contact page: save it to Site & Menus too, so every
    // mailto / tel / WhatsApp link on the website uses it.
    const settingsChanged = key === "contact" ? await pushContactSettings(row.content) : [];
    await revalidateSitePage(key);
    return NextResponse.json({
      success: true,
      message: settingsChanged.length ? "Page saved · contact details updated in Site & Menus" : "Page saved",
      exists: true,
      updatedAt: row.updatedAt,
      content: await forEditor(key, normalizeSitePage(key, row.content)),
    });
  } catch (error) {
    return errorResponse(`Saving the "${key}" page`, error);
  }
}

// DELETE — reset to the bundled copy.
export async function DELETE(req: NextRequest, { params }: Context) {
  const auth = await requirePermission(req, PERMISSIONS.CONTENT_EDIT);
  if (auth instanceof NextResponse) return auth;
  const { key } = await params;
  if (!isSitePageKey(key)) return unknownPage();
  const stale = staleClientResponse();
  if (stale) return stale;

  try {
    // Resetting the catalogue would take every added service page offline.
    if (key === "services" && !hasPermission(auth, PERMISSIONS.PAGES_PUBLISH)) {
      const current = await prisma.jmtSitePage.findUnique({ where: { key }, select: { content: true } });
      if (!sameLiveCatalogue(normalizeSitePage(key, current?.content ?? null), normalizeSitePage(key, null))) {
        return NextResponse.json({ success: false, message: PUBLISH_DENIED_MESSAGE }, { status: 403 });
      }
    }
    await prisma.jmtSitePage.deleteMany({ where: { key } });
    syncSavedSitePage(key, null);
    await revalidateSitePage(key);
    return NextResponse.json({
      success: true,
      message: "Page reset to the default copy",
      exists: false,
      updatedAt: null,
      content: await forEditor(key, normalizeSitePage(key, null)),
    });
  } catch (error) {
    return errorResponse(`Resetting the "${key}" page`, error);
  }
}
