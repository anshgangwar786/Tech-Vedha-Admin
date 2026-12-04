import { NextRequest, NextResponse } from "next/server";
import prisma from "@/app/lib/config/db";
import { hasSharedSecret, requestIp } from "@/app/lib/utils/leadThrottle";
import { cleanPath, trackedPages } from "@/app/lib/server/trackedPages";
import { istDay } from "@/app/lib/utils/istDay";

// Website page visits, for Leads → Page performance.
//
// POST — Tech-Vedha-frontend (app/api/page-view/route.ts) forwards each visit here, proven by the shared
//        REVALIDATE_SECRET. Browsers never call this directly. Only the site's real pages are counted
//        (fixed pages and live service pages), so 404s and made-up paths never fill the table.

const noStore = { "Cache-Control": "no-store" };

/** Per-IP cap: generous for a real visitor clicking around, low enough to blunt someone inflating counts. */
const WINDOW_MS = 10 * 60 * 1000;
const IP_MAX = 120;
const hitsByIp = new Map<string, number[]>();

function overLimit(ip: string): boolean {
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

export async function POST(req: NextRequest) {
  if (!hasSharedSecret(req)) {
    return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  }
  const ip = req.headers.get("x-site-client-ip")?.trim() || requestIp(req);
  // Over the limit: answer OK so the site doesn't retry, but don't count it.
  if (overLimit(ip)) return NextResponse.json({ ok: true }, { headers: noStore });

  const body = (await req.json().catch(() => null)) as { page?: unknown } | null;
  const path = cleanPath(body?.page);
  if (!path) return NextResponse.json({ ok: false }, { status: 400, headers: noStore });

  const known = (await trackedPages()).some((page) => page.path === path);
  if (!known) return NextResponse.json({ ok: true, counted: false }, { headers: noStore });

  try {
    await prisma.$executeRaw`
      INSERT INTO page_views (path, day, views) VALUES (${path}, ${istDay(new Date())}, 1)
      ON DUPLICATE KEY UPDATE views = views + 1`;
    return NextResponse.json({ ok: true, counted: true }, { headers: noStore });
  } catch (err) {
    console.error("[page-view] Failed to count visit:", err);
    return NextResponse.json({ ok: false }, { status: 500, headers: noStore });
  }
}
