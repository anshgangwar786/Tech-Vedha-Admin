import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import prisma from "@/app/lib/config/db";
import { SESSION_END_COOKIE } from "@/app/lib/constants/session";

/**
 * Ends the session on the server, not just in this browser: raising the user's `sessionVersion` changes the
 * fingerprint every token carries (app/lib/utils/session.ts → passwordVersion), so a copied token stops working
 * at once. This signs the user out on every device.
 */
export async function POST(req: NextRequest) {
  const token = req.cookies.get("authToken")?.value;
  if (token) {
    try {
      // Expired tokens are already useless; only a still-valid one needs revoking.
      const decoded = jwt.verify(token, process.env.JWT_SECRET!, { algorithms: ["HS256"] });
      const id = decoded && typeof decoded === "object" && typeof decoded.id === "string" ? decoded.id : "";
      if (id) {
        await prisma.user.updateMany({ where: { id }, data: { sessionVersion: { increment: 1 } } });
      }
    } catch (error) {
      // An invalid token is not an error here; a database failure is, but the cookies are still cleared.
      if (!(error instanceof jwt.JsonWebTokenError)) {
        console.error("[logout] could not end the session on the server:", error);
      }
    }
  }

  const response = NextResponse.json({ message: "Logged Out Successfully" });
  // Same attributes as when set (api/auth/login), so browsers replace them.
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set("authToken", "", {
    expires: new Date(0),
    path: "/",
    httpOnly: true,
    secure,
    sameSite: "strict",
  });
  for (const name of ["loggedIn", SESSION_END_COOKIE]) {
    response.cookies.set(name, "", {
      expires: new Date(0),
      path: "/",
      secure,
      sameSite: "strict",
    });
  }

  return response;
}
