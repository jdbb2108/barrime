import { notifyMari } from "../push/client";
import { NextRequest } from "next/server";
import { config, response, sameOrigin, supabase, withUser, type Config } from "../supabase";

export const dynamic = "force-dynamic";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const kinds = ["pensamiento", "beso", "abrazo", "carino", "afirmacion"];

function failure(status: number) {
  if (status === 401) return response({ mode: "signin" }, 401);
  if (status === 403) return response({ error: "Este espacio es privado para las dos cuentas de Mari." }, 403);
  return response({ error: "No pudimos conectar con el registro. Intenta de nuevo." }, 503);
}

async function read(cfg: Config, token: string) {
  const result = await supabase(cfg, token, "/rest/v1/rpc/mari_lejos_feed");
  if (!result.ok) return failure(result.status);
  const data = await result.json();
  return data ? response(data) : failure(403);
}

function validate(body: Record<string, unknown> | null) {
  if (!body || typeof body.id !== "string" || !uuid.test(body.id)) return null;
  const { action, id, title, date, trip, kind, note } = body;
  if (action === "create" && typeof title === "string" && title.trim() && title.length <= 96 &&
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const parsed = new Date(date + "T00:00:00Z");
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date) return { action, id, title, date };
  }
  if (action === "send" && typeof trip === "string" && uuid.test(trip) &&
      typeof kind === "string" && kinds.includes(kind) && typeof note === "string" && note.length <= 280 &&
      (kind === "afirmacion" || kind === "pensamiento" || !note.trim())) return { action, id, trip, kind, note };
  if (action === "annotate" && typeof note === "string" && note.trim() && note.length <= 280) return { action, id, note };
  if (action === "close" || action === "receive" || action === "open") return { action, id };
  return null;
}

export async function GET(request: NextRequest) {
  const cfg = config();
  if (!cfg) return failure(503);
  try { return await withUser(request, cfg, (token) => read(cfg, token)); }
  catch { return failure(503); }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return failure(403);
  const cfg = config();
  if (!cfg) return failure(503);
  let payload;
  try {
    const raw = await request.text();
    if (raw.length > 3000) return response({ error: "El mensaje es demasiado largo." }, 413);
    payload = validate(JSON.parse(raw));
    if (!payload) return response({ error: "Revisa los datos e intenta otra vez." }, 400);
  } catch { return response({ error: "Revisa los datos e intenta otra vez." }, 400); }
  try {
    return await withUser(request, cfg, async (token) => {
      const result = await supabase(cfg, token, "/rest/v1/rpc/mari_lejos_write", {
        method: "POST", body: JSON.stringify({ payload }),
      });
      if (!result.ok) return failure(result.status);
      if (await result.json() !== true) {
        return response({ error: "Este gesto ya cambió o el viaje está cerrado. Actualiza el registro." }, 409);
      }
      if (payload.action === "send") await notifyMari(cfg, token);
      return response({ ok: true });
    });
  } catch { return failure(503); }
}
