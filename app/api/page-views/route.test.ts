import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prismaMock, secret } = vi.hoisted(() => ({
  prismaMock: { $executeRaw: vi.fn() },
  secret: { ok: true },
}));
vi.mock("@/app/lib/config/db", () => ({ default: prismaMock }));
vi.mock("@/app/lib/utils/leadThrottle", () => ({ hasSharedSecret: () => secret.ok, requestIp: () => "1.1.1.1" }));
vi.mock("@/app/lib/server/trackedPages", async (original) => ({
  ...(await original<typeof import("@/app/lib/server/trackedPages")>()),
  trackedPages: async () => [
    { path: "/", name: "Home page", kind: "main" },
    { path: "/services/seo", name: "Service page: SEO", kind: "service" },
  ],
}));
import { POST } from "./route";

let ip = 0;
const post = (body: unknown) =>
  POST(
    new NextRequest("https://admin.example.com/api/page-views", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "x-site-client-ip": `10.0.0.${++ip}` },
    }),
  );

beforeEach(() => {
  secret.ok = true;
  prismaMock.$executeRaw.mockReset().mockResolvedValue(1);
});

describe("POST /api/page-views", () => {
  it("should reject calls without the shared secret", async () => {
    secret.ok = false;
    expect((await post({ page: "/" })).status).toBe(401);
    expect(prismaMock.$executeRaw).not.toHaveBeenCalled();
  });

  it.each([null, {}, { page: 5 }, { page: "https://evil.example/" }, { page: "//evil" }])("should return 400 for %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(prismaMock.$executeRaw).not.toHaveBeenCalled();
  });

  it("should count a live page, ignoring a trailing slash and query", async () => {
    const res = await post({ page: "/services/seo/?utm_source=x" });
    expect(await res.json()).toMatchObject({ ok: true, counted: true });
    expect(prismaMock.$executeRaw.mock.calls[0]).toContain("/services/seo");
  });

  it("should not count pages that aren't on the site", async () => {
    const res = await post({ page: "/services/made-up" });
    expect(await res.json()).toMatchObject({ ok: true, counted: false });
    expect(prismaMock.$executeRaw).not.toHaveBeenCalled();
  });
});
