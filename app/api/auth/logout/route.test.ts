import { beforeEach, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { NextRequest } from "next/server";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: { user: { updateMany: vi.fn() } },
}));
vi.mock("@/app/lib/config/db", () => ({ default: prismaMock, prisma: prismaMock }));

import { POST } from "./route";

const request = (token?: string) =>
  new NextRequest("https://admin.example.com/api/auth/logout", {
    method: "POST",
    headers: token ? { cookie: `authToken=${token}` } : {},
  });

beforeEach(() => {
  prismaMock.user.updateMany.mockReset().mockResolvedValue({ count: 1 });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/auth/logout", () => {
  it("should expire the auth, logged-in and session-end cookies", async () => {
    const res = await POST(request());

    expect(res.status).toBe(200);
    for (const name of ["authToken", "loggedIn", "sessionEndsAt"]) {
      const cookie = res.cookies.get(name);
      expect(cookie?.value).toBe("");
      expect(cookie?.expires).toEqual(new Date(0));
      expect(cookie).toMatchObject({ path: "/", sameSite: "strict" });
    }
    expect(res.cookies.get("authToken")?.httpOnly).toBe(true);
  });

  it("should end the session on the server by raising the user's session version", async () => {
    const token = jwt.sign({ id: "u1", pwv: "abc" }, process.env.JWT_SECRET!);
    const res = await POST(request(token));

    expect(res.status).toBe(200);
    expect(prismaMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { sessionVersion: { increment: 1 } },
    });
  });

  it("should not touch the database for a missing or forged token", async () => {
    await POST(request());
    await POST(request(jwt.sign({ id: "u1" }, "wrong-secret")));

    expect(prismaMock.user.updateMany).not.toHaveBeenCalled();
  });

  it("should still clear the cookies when the database is down", async () => {
    prismaMock.user.updateMany.mockRejectedValue(new Error("db down"));
    const res = await POST(request(jwt.sign({ id: "u1" }, process.env.JWT_SECRET!)));

    expect(res.status).toBe(200);
    expect(res.cookies.get("authToken")?.value).toBe("");
  });
});
