import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prismaMock } = vi.hoisted(() => ({ prismaMock: { lead: { findFirst: vi.fn(), update: vi.fn() } } }));
vi.mock("@/app/lib/config/db", () => ({ default: prismaMock }));
vi.mock("@/app/lib/utils/authorization", () => ({ requirePermission: vi.fn(async () => ({ id: "admin" })) }));
import { PUT } from "./route";

const put = (body: unknown) =>
  PUT(new NextRequest("https://admin.example.com/api/lead/1", { method: "PUT", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: "1" }),
  });

beforeEach(() => {
  prismaMock.lead.findFirst.mockReset().mockResolvedValue({ id: "1", leadSource: "Join" });
  prismaMock.lead.update.mockReset().mockImplementation(async ({ data }) => ({ id: "1", ...data }));
});

describe("PUT /api/lead/[id]", () => {
  it.each([null, [], { leadSource: "Join us" }, { leadSource: "x".repeat(300) }, { leadSource: 5 }, { leadSource: null }, { formData: [] }])(
    "should return 400 for %j",
    async (body) => {
      expect((await put(body)).status).toBe(400);
      expect(prismaMock.lead.update).not.toHaveBeenCalled();
    },
  );
  it("should save a normal source and keep one saved earlier", async () => {
    expect((await put({ leadSource: " Referral " })).status).toBe(200);
    expect(prismaMock.lead.update.mock.calls[0][0].data.leadSource).toBe("Referral");
    expect((await put({ leadSource: "Join", status: "call_answered" })).status).toBe(200);
  });
});
