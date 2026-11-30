import { NextRequest, NextResponse } from "next/server";

export type Config = { url: string; key: string };
type Session = { access_token: string; refresh_token: string; expires_in: number };

const accessName = "mari-access";
const refreshName = "mari-refresh";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/api/mari",
};

export function config(): Config | null {
  return validatedConfig(process.env.MARI_SUPABASE_URL, process.env.MARI_SUPABASE_PUBLISHABLE_KEY)
    ?? validatedConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

function validatedConfig(projectUrl?: string, publishableKey?: string): Config | null {
  const url = projectUrl?.trim().replace(/\/$/, "");
  const key = publishableKey?.trim();
  return url && /^https:\/\/[a-z0-9.-]+$/i.test(url) && key ? { url, key } : null;
}

export function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return origin === request.nextUrl.origin || origin === "https://barri.me";
}

export function writeCookies(result: NextResponse, session: Session) {
  result.cookies.set(accessName, session.access_token, { ...cookieOptions, maxAge: Math.max(1, Math.min(3600, session.expires_in - 15)) });
  result.cookies.set(refreshName, session.refresh_token, { ...cookieOptions, maxAge: 30 * 86400 });
  return result;
}

export function clearCookies(result: NextResponse) {
  result.cookies.set(accessName, "", { ...cookieOptions, maxAge: 0 });
  result.cookies.set(refreshName, "", { ...cookieOptions, maxAge: 0 });
  return result;
}

export async function authToken(cfg: Config, grant: "password" | "refresh_token", body: Record<string, string>) {
  const result = await fetch(cfg.url + "/auth/v1/token?grant_type=" + grant, {
    method: "POST",
    headers: { apikey: cfg.key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!result.ok) return { session: null, status: result.status };
  const session = await result.json() as Partial<Session>;
  return {
    session: typeof session.access_token === "string" && typeof session.refresh_token === "string" &&
      typeof session.expires_in === "number" ? session as Session : null,
    status: result.status,
  };
}

export async function withUser(request: NextRequest, cfg: Config, action: (token: string) => Promise<NextResponse>) {
  const access = request.cookies.get(accessName)?.value;
  const refresh = request.cookies.get(refreshName)?.value;
  if (access) {
    const result = await action(access);
    if (result.status !== 401) return result;
  }
  if (refresh) {
    const { session, status } = await authToken(cfg, "refresh_token", { refresh_token: refresh });
    if (session) {
      const result = await action(session.access_token);
      return result.status === 401 ? clearCookies(result) : writeCookies(result, session);
    }
    if (status === 429 || status >= 500) return response({ error: "No se pudo renovar la sesión. Intenta de nuevo." }, 503);
  }
  return clearCookies(response({ mode: "signin" }, 401));
}

export function supabase(cfg: Config, token: string, path: string, options?: RequestInit) {
  return fetch(cfg.url + path, {
    ...options,
    headers: { apikey: cfg.key, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    cache: "no-store",
  });
}

export const workspacePath = "/rest/v1/mari_workspace?id=eq.mari&select=revision,document";
