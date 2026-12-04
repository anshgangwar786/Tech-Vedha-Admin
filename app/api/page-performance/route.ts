import { NextRequest, NextResponse } from "next/server";
import prisma from "@/app/lib/config/db";
import { requirePermission } from "@/app/lib/utils/authorization";
import { PERMISSIONS } from "@/app/lib/constants/permissions";
import { JOIN_LEAD_SOURCE } from "@/utils/joinForm";
import { pageLabel } from "@/utils/leadPage";
import { cleanPath, trackedPages, type PageKind } from "@/app/lib/server/trackedPages";
import { istDay, istStartOfDay } from "@/app/lib/utils/istDay";

// GET — Leads → Page performance (leads.view): for every website page, its visits, enquiries, WhatsApp clicks and
// how those enquiries ended up (won / lost / service not providing) over a date range.
//   ?range=7 | 30 | 90 | all   (days, India time; default 30)

const noStore = { "Cache-Control": "no-store" };
const RANGES = { "7": 7, "30": 30, "90": 90, all: null } as const;

export interface PagePerformanceRow {
  path: string;
  name: string;
  kind: PageKind | "other";
  /** False for a page that is no longer on the site (a service page switched off or renamed). */
  live: boolean;
  visits: number;
  leads: number;
  whatsapp: number;
  won: number;
  lost: number;
  notProviding: number;
}

export async function GET(req: NextRequest) {
  const user = await requirePermission(req, PERMISSIONS.LEADS_VIEW);
  if (user instanceof NextResponse) return user;

  const rangeParam = req.nextUrl.searchParams.get("range") ?? "30";
  const range = rangeParam in RANGES ? (rangeParam as keyof typeof RANGES) : "30";
  const days = RANGES[range];
  const since = days === null ? new Date(0) : istStartOfDay(days - 1);

  try {
    const [pages, leadRows, clickRows, viewRows, firstView] = await Promise.all([
      trackedPages(),
      // Newer leads keep the path in "Page URL"; older ones saved the bare path in "Page".
      prisma.$queryRaw<{ page: string | null; status: string; count: bigint }[]>`
        SELECT NULLIF(COALESCE(
                 NULLIF(JSON_UNQUOTE(JSON_EXTRACT(form_data, '$."Page URL"')), ''),
                 JSON_UNQUOTE(JSON_EXTRACT(form_data, '$."Page"'))
               ), '') AS page,
               status, COUNT(*) AS count
        FROM leads
        WHERE leadSource <> ${JOIN_LEAD_SOURCE} AND createdAt >= ${since}
        GROUP BY page, status`,
      prisma.whatsappClick.groupBy({
        by: ["page"],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
      // Visits need the page_views table (prisma/sql/2026-12-04-page-views.sql); without it the rest still loads.
      prisma.pageView
        .groupBy({
          by: ["path"],
          where: days === null ? {} : { day: { gte: new Date(istDay(since) + "T00:00:00Z") } },
          _sum: { views: true },
        })
        .catch((error: unknown) => {
          console.error("[page-performance] reading visits failed:", error);
          return null;
        }),
      prisma.pageView
        .findFirst({ orderBy: { day: "asc" }, select: { day: true } })
        .catch(() => null),
    ]);

    const rows = new Map<string, PagePerformanceRow>();
    const blank = (path: string, name: string, kind: PagePerformanceRow["kind"], live: boolean): PagePerformanceRow => ({
      path, name, kind, live, visits: 0, leads: 0, whatsapp: 0, won: 0, lost: 0, notProviding: 0,
    });
    for (const page of pages) rows.set(page.path, blank(page.path, page.name, page.kind, true));
    // A page with activity that isn't on the site any more (switched off, renamed) still gets a row.
    const rowFor = (path: string) => {
      let row = rows.get(path);
      if (!row) {
        row = blank(path, pageLabel(path), path.startsWith("/services/") ? "service" : "other", false);
        rows.set(path, row);
      }
      return row;
    };

    // Enquiries added by hand in the admin, or sent before pages were recorded.
    const unattributed = { leads: 0, won: 0 };
    for (const { page, status, count } of leadRows) {
      const n = Number(count);
      const path = cleanPath(page);
      if (!path) {
        unattributed.leads += n;
        if (status === "won") unattributed.won += n;
        continue;
      }
      const row = rowFor(path);
      row.leads += n;
      if (status === "won") row.won += n;
      else if (status === "lost") row.lost += n;
      else if (status === "service_not_providing") row.notProviding += n;
    }
    for (const group of clickRows) {
      const path = cleanPath(group.page);
      if (path) rowFor(path).whatsapp += group._count._all;
    }
    for (const group of viewRows ?? []) {
      const path = cleanPath(group.path);
      if (path) rowFor(path).visits += group._sum.views ?? 0;
    }

    return NextResponse.json(
      {
        success: true,
        range,
        pages: [...rows.values()],
        unattributed,
        visitsAvailable: viewRows !== null,
        trackingSince: firstView ? firstView.day.toISOString().slice(0, 10) : null,
      },
      { headers: noStore },
    );
  } catch (err) {
    console.error("[page-performance] Failed to build report:", err);
    return NextResponse.json(
      { success: false, message: "Couldn't load page performance." },
      { status: 500, headers: noStore },
    );
  }
}
