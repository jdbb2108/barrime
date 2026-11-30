import { NextRequest } from "next/server";
import { authToken, clearCookies, config, response, sameOrigin, supabase, workspacePath, writeCookies } from "../supabase";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return response({ error: "Solicitud no permitida." }, 403);
  const cfg = config();
  if (!cfg) return response({ error: "El guardado en línea aún no está activado." }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 4096) return response({ error: "Datos de acceso inválidos." }, 400);
    const body = JSON.parse(raw) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === "string" ? body.email.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || email.length > 254 || !password || password.length > 256) return response({ error: "Datos de acceso inválidos." }, 400);

    const { session, status } = await authToken(cfg, "password", { email, password });
    if (!session) return status === 429 || status >= 500
      ? response({ error: "El acceso no está disponible ahora. Intenta más tarde." }, 503)
      : response({ error: "Correo o contraseña incorrectos." }, 401);

    const check = await supabase(cfg, session.access_token, workspacePath);
    if (!check.ok) return response({ error: "No pudimos verificar tu acceso al cuaderno." }, 503);
    const rows: unknown = await check.json();
    if (!Array.isArray(rows) || rows.length !== 1) return response({ error: "Tu cuenta todavía no tiene acceso al cuaderno." }, 403);
    return writeCookies(response({ ok: true }), session);
  } catch {
    return response({ error: "No se pudo iniciar sesión. Intenta de nuevo." }, 503);
  }
}

export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return response({ error: "Solicitud no permitida." }, 403);
  return clearCookies(response({ ok: true }));
}
