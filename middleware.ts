import { NextRequest, NextResponse } from "next/server";

const availablePages = new Set(["/", "/matcha", "/mari/nutricion", "/mari/ejercicio", "/mari/bitacora", "/mari/lejos", "/mari/cita"]);

const mariAppAssets = new Set(["/mari-push.js", "/mari.webmanifest", "/mari-push-192.png", "/mari-push-512.png"]);

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (availablePages.has(pathname) || mariAppAssets.has(pathname) || pathname.startsWith("/_next")) {
    return NextResponse.next();
  }

  const url = request.nextUrl.clone();
  url.pathname = "/";
  url.search = "";
  return NextResponse.redirect(url, 307);
}

export const config = {
  matcher: ["/((?!api|_next).*)"],
};
