import { NextRequest } from "next/server";
import { config, response, sameOrigin, withUser } from "../supabase";
import { pushRequest } from "./client";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return response({ error: "Solicitud inválida." }, 403);
  const cfg = config();
  if (!cfg) return response({ error: "Los avisos no están disponibles." }, 503);
  try {
    const raw = await request.text();
    if (raw.length > 3000) return response({ error: "Solicitud inválida." }, 400);
    let payload;
    try { payload = JSON.parse(raw); }
    catch { return response({ error: "Solicitud inválida." }, 400); }
    if (!["config", "enable", "disable", "status"].includes(payload?.action)) {
      return response({ error: "Solicitud inválida." }, 400);
    }
    return await withUser(request, cfg, async (token) => {
      const result = await pushRequest(cfg, token, payload);
      if (result.ok) return response(await result.json());
      if (result.status === 401) return response({ mode: "signin" }, 401);
      if (result.status === 403) return response({ error: "Los avisos son privados para las cuentas de Mari." }, 403);
      if (result.status === 400) return response({ error: "Este navegador no pudo registrar el dispositivo." }, 400);
      return response({ error: "No pudimos conectar con los avisos. Intenta de nuevo." }, 503);
    });
  } catch {
    return response({ error: "No pudimos conectar con los avisos. Intenta de nuevo." }, 503);
  }
}
