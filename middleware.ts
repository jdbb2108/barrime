import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname === "/matcha" || pathname.startsWith("/_next")) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/matcha";
  url.search = "";
  return NextResponse.redirect(url, 307);
}

export const config = {
  matcher: ["/((?!api|_next).*)"],
};
