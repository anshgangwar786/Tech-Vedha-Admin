import { NextRequest, NextResponse } from "next/server";
import prisma from "@/app/lib/config/db";
import { intParam } from "@/app/lib/utils/pagination";
import { requirePermission } from "@/app/lib/utils/authorization";
import { PERMISSIONS } from "@/app/lib/constants/permissions";
import { hasSharedSecret, requestIp } from "@/app/lib/utils/leadThrottle";

// WhatsApp button clicks on the public website.
//
// POST — Tech-Vedha-frontend (app/api/whatsapp-click/route.ts) forwards each click here, proven by the shared
//        REVALIDATE_SECRET. Browsers never call this directly.
// GET  — the dashboard's WhatsApp clicks page (leads.view): totals, top pages/buttons/sources, recent clicks.

const noStore = { "Cache-Control": "no-store" };

// ── POST ─────────────────────────────────────────────────────────────────────

/** Per-IP cap, separate from the enquiry-form limiter so clicks never block a real enquiry. */
const WINDOW_MS = 10 * 60 * 1000;
const IP_MAX = 30;
const hitsByIp = new Map<string, number[]>();

function clickOverLimit(ip: string): boolean {
  const now = Date.now();
  const hits = (hitsByIp.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  const limited = hits.length >= IP_MAX;
  if (!limited) hits.push(now);
  hitsByIp.set(ip, hits);
  if (hitsByIp.size > 5000) {
    for (const [key, times] of hitsByIp) if (times.every((t) => now - t >= WINDOW_MS)) hitsByIp.delete(key);
  }
  return limited;
}

/** Trimmed, single-line string capped at `max`, or "" when missing. */
function field(body: Record<string, unknown>, key: string, max: number): string {
  const raw = body[key];
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** A plain site path ("/services/seo"), or "/" when missing or not a path. */
function sitePath(raw: string): string {
  const path = raw.split(/[?#]/)[0];
  return /^\/[\w\-./~%]*$/.test(path) && !path.startsWith("//") ? path : "/";
}

export async function POST(req: NextRequest) {
  if (!hasSharedSecret(req)) {
    return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  }
  const ip = req.headers.get("x-site-client-ip")?.trim() || requestIp(req);
  // Over the limit: answer OK so the site doesn't retry, but don't record it.
  if (clickOverLimit(ip)) return NextResponse.json({ ok: true }, { headers: noStore });

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false }, { status: 400, headers: noStore });
  }

  try {
    await prisma.whatsappClick.create({
      data: {
        page: sitePath(field(body, "page", 200)),
        button: field(body, "button", 120) || "WhatsApp",
        utmSource: field(body, "utmSource", 100) || null,
        utmMedium: field(body, "utmMedium", 100) || null,
        utmCampaign: field(body, "utmCampaign", 150) || null,
        referrer: field(body, "referrer", 191) || null,
      },
    });
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (err) {
    console.error("[whatsapp-click] Failed to save click:", err);
    return NextResponse.json({ ok: false }, { status: 500, headers: noStore });
  }
}

// ── GET ──────────────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;
/** India Standard Time (UTC+5:30, no daylight saving): "today" means the team's day, not the server's. */
const IST_OFFSET_MS = 330 * 60 * 1000;

function startOfTodayIst(now: number): Date {
  const ist = now + IST_OFFSET_MS;
  return new Date(ist - (ist % DAY_MS) - IST_OFFSET_MS);
}

type Ranked = { label: string; count: number }[];

async function topBy(column: "page" | "button" | "utmSource" | "referrer", since: Date, take = 8): Promise<Ranked> {
  const rows = await prisma.whatsappClick.groupBy({
    by: [column],
    where: { createdAt: { gte: since }, ...(column === "page" || column === "button" ? {} : { [column]: { not: null } }) },
    _count: { _all: true },
    orderBy: { _count: { [column]: "desc" } },
    take,
  });
  return rows.map((row) => ({ label: String(row[column] ?? ""), count: row._count._all }));
}

export async function GET(req: NextRequest) {
  const user = await requirePermission(req, PERMISSIONS.LEADS_VIEW);
  if (user instanceof NextResponse) return user;

  const params = req.nextUrl.searchParams;
  const page = Math.max(1, intParam(params.get("page"), 1));
  const limit = Math.min(100, Math.max(1, intParam(params.get("limit"), 20)));

  const now = Date.now();
  const today = startOfTodayIst(now);
  const last7 = new Date(today.getTime() - 6 * DAY_MS);
  const last30 = new Date(today.getTime() - 29 * DAY_MS);
  const count = (since?: Date) => prisma.whatsappClick.count(since ? { where: { createdAt: { gte: since } } } : undefined);

  try {
    const [todayCount, weekCount, monthCount, total, pages, buttons, sources, referrers, recent] = await Promise.all([
      count(today),
      count(last7),
      count(last30),
      count(),
      topBy("page", last30),
      topBy("button", last30),
      topBy("utmSource", last30),
      topBy("referrer", last30),
      prisma.whatsappClick.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return NextResponse.json(
      {
        success: true,
        totals: { today: todayCount, last7Days: weekCount, last30Days: monthCount, allTime: total },
        top: { pages, buttons, sources, referrers },
        clicks: recent,
        pagination: {
          currentPage: page,
          totalPages,
          totalCount: total,
          limit,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
        },
      },
      { headers: noStore },
    );
  } catch (err) {
    console.error("[whatsapp-click] Failed to load clicks:", err);
    return NextResponse.json({ success: false, message: "Couldn't load WhatsApp clicks." }, { status: 500, headers: noStore });
  }
}
