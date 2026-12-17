import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/constants";
import { hashSessionToken } from "@/lib/auth/session-token";
import { getDb } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { safeErrorMessage } from "@/lib/errors";

function originOf(request: NextRequest): string {
  const forwardedHost =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const host = forwardedHost?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto =
    forwardedProto ||
    (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  if (!host) return new URL(request.url).origin;
  return `${proto}://${host}`;
}

async function signOut(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (request.method === "GET" && site && site !== "same-origin" && site !== "none") {
    return NextResponse.redirect(new URL("/", originOf(request)));
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await getDb()
        .delete(sessions)
        .where(eq(sessions.tokenHash, hashSessionToken(token)));
    } catch (error) {
      console.error(safeErrorMessage(error));
    }
  }

  const response = NextResponse.redirect(new URL("/sign-in", originOf(request)));
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return response;
}

export const dynamic = "force-dynamic";
export const GET = signOut;
export const POST = signOut;
