import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { returnPath } from "@/lib/return-path";

export function proxy(request: NextRequest) {
  if (request.method !== "GET" || getSessionCookie(request)) return NextResponse.next();
  const url = request.nextUrl.clone();
  const destination = returnPath(url.pathname + url.search);
  url.pathname = "/login";
  url.search = "";
  if (destination !== "/") url.searchParams.set("next", destination);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/", "/communities/:path*", "/explore", "/notifications", "/profile", "/settings"] };
