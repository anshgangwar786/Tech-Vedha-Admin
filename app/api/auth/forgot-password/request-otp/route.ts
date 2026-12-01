import { randomInt } from "crypto";
import prisma from "@/app/lib/config/db";
import { NextRequest, NextResponse, after } from "next/server";
import { sendOTP } from "@/app/lib/config/email";
import { errorFields } from "@/app/lib/utils/errorFields";
import { hashOtp, reserveOtpIssue, resetOtpAttempts } from "@/app/lib/utils/otpGuard";

const GENERIC_REPLY = { success: true, message: "If the email exists, an OTP has been sent." };
const RESEND_COOLDOWN_MS = 60 * 1000;

/**
 * Creates a code for an existing account and emails it. Runs after the reply has been sent (see POST), so a
 * registered email answers as fast as an unknown one and its failures can't reveal that the account exists.
 */
async function issueOtp(email: string) {
    try {
        // Server-side resend cooldown. The UI waits 60s, but without this an
        // attacker could call the API directly to get a fresh code (and a fresh
        // set of verify attempts) as often as they like.
        const recentOtp = await prisma.otp.findFirst({
            where: {
                email,
                verified: false,
                createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
            },
            select: { id: true },
        });
        // Hourly cap on new codes (otpGuard.ts): each code brings fresh guesses.
        if (recentOtp || !reserveOtpIssue(email)) return;

        const otpCode = randomInt(100000, 1000000).toString(); // CSPRNG, not Math.random

        // Opportunistic cleanup of expired OTPs, then any unverified code for this email.
        await prisma.otp.deleteMany({ where: { expiresAt: { lt: new Date() } } });
        await prisma.otp.deleteMany({ where: { email, verified: false } });

        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        // Stored as an HMAC: reading the table doesn't reveal the code.
        await prisma.otp.create({ data: { email, otp: hashOtp(email, otpCode), expiresAt, verified: false } });

        // A new code gets a fresh set of guesses (verify-otp → otpGuard.ts).
        resetOtpAttempts(email);

        try {
            await sendOTP(email, otpCode);
        } catch (error) {
            console.error("Error sending OTP email:", error);
            // No email went out: remove the code so the user can ask again straight away.
            await prisma.otp.deleteMany({ where: { email, otp: hashOtp(email, otpCode) } });
        }
    } catch (error) {
        console.error("Issue OTP error:", errorFields(error).message);
    }
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json().catch(() => null);
        const email = body && typeof body === "object" && typeof body.email === "string" ? body.email.trim() : "";

        if (!email) {
            return NextResponse.json({ success: false, message: "Email is required" }, { status: 400 });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (email.length > 191 || !emailRegex.test(email)) {
            return NextResponse.json(
                { success: false, message: "Please provide a valid email address" },
                { status: 400 }
            );
        }

        const normalized = email.toLowerCase();
        const user = await prisma.user.findUnique({
            where: { email: normalized },
            select: { id: true },
        });

        // Known or unknown, the reply is the same and is sent after the same single lookup. The code is created
        // and emailed afterwards, so the response time can't be used to discover which emails have accounts.
        if (user) after(() => issueOtp(normalized));
        return NextResponse.json(GENERIC_REPLY);
    } catch (error) {
        console.error("Request OTP error:", error);
        return NextResponse.json(
            {
                success: false,
                message: "Internal server error",
                error: process.env.NODE_ENV === "development" ? errorFields(error).message : undefined,
            },
            { status: 500 }
        );
    }
}
