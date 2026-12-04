import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $queryRaw: vi.fn(),
    whatsappClick: { groupBy: vi.fn() },
    pageView: { groupBy: vi.fn(), findFirst: vi.fn() },
  },
}));
vi.mock("@/app/lib/config/db", () => ({ default: prismaMock }));
vi.mock("@/app/lib/utils/authorization", () => ({ requirePermission: vi.fn(async () => ({ id: "admin" })) }));
vi.mock("@/app/lib/server/trackedPages", async (original) => ({
  ...(await original<typeof import("@/app/lib/server/trackedPages")>()),
  trackedPages: async () => [
    { path: "/", name: "Home page", kind: "main" },
    { path: "/about", name: "About page", kind: "main" },
    { path: "/services/seo", name: "Service page: SEO", kind: "service" },
  ],
}));
import { GET } from "./route";

const get = async (query = "") => (await GET(new NextRequest(`https://admin.example.com/api/page-performance${query}`))).json();

beforeEach(() => {
  prismaMock.$queryRaw.mockReset().mockResolvedValue([
    { page: "/", status: "new", count: BigInt(3) },
    { page: "/", status: "won", count: BigInt(1) },
    { page: "/services/seo/", status: "service_not_providing", count: BigInt(2) },
    { page: "/services/old-page", status: "lost", count: BigInt(1) },
    { page: "Home page", status: "won", count: BigInt(4) }, // label only: can't be tied to a path
    { page: null, status: "new", count: BigInt(5) },
  ]);
  prismaMock.whatsappClick.groupBy.mockReset().mockResolvedValue([{ page: "/services/seo", _count: { _all: 7 } }]);
  prismaMock.pageView.groupBy.mockReset().mockResolvedValue([
    { path: "/", _sum: { views: 400 } },
    { path: "/services/seo", _sum: { views: 90 } },
  ]);
  prismaMock.pageView.findFirst.mockReset().mockResolvedValue({ day: new Date("2026-12-04T00:00:00Z") });
});

describe("GET /api/page-performance", () => {
  it("should total visits, leads, WhatsApp clicks and outcomes per page", async () => {
    const body = await get();
    const byPath = Object.fromEntries(body.pages.map((p: { path: string }) => [p.path, p]));
    expect(byPath["/"]).toMatchObject({ visits: 400, leads: 4, won: 1, whatsapp: 0, live: true });
    expect(byPath["/services/seo"]).toMatchObject({ visits: 90, leads: 2, notProviding: 2, whatsapp: 7, live: true });
    expect(byPath["/about"]).toMatchObject({ visits: 0, leads: 0 }); // listed with no activity
    expect(byPath["/services/old-page"]).toMatchObject({ leads: 1, lost: 1, live: false });
    expect(body.unattributed).toEqual({ leads: 9, won: 4 });
    expect(body.visitsAvailable).toBe(true);
    expect(body.trackingSince).toBe("2026-12-04");
  });

  it("should still answer when the visits table is missing", async () => {
    prismaMock.pageView.groupBy.mockRejectedValue(new Error("Table 'page_views' doesn't exist"));
    prismaMock.pageView.findFirst.mockRejectedValue(new Error("Table 'page_views' doesn't exist"));
    const body = await get("?range=7");
    expect(body.success).toBe(true);
    expect(body.visitsAvailable).toBe(false);
    expect(body.pages.find((p: { path: string }) => p.path === "/").leads).toBe(4);
  });

  it("should fall back to 30 days for an unknown range", async () => {
    expect((await get("?range=abc")).range).toBe("30");
  });
});
