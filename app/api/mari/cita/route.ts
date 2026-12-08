import { rounds } from "../../../mari/cita/rounds";
import { NextRequest, NextResponse } from "next/server";
import { config, response, sameOrigin, supabase, withUser } from "../supabase";

export const dynamic = "force-dynamic";
const limit = 600_000;

function validRound(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= rounds.length;
}

function failure(status: number) {
  if (status === 401) return response({ mode: "signin" }, 401);
  if (status === 403) return response({ error: "Esta cita se abre con una cuenta de Mari." }, 403);
  return response({ error: "No pudimos conectar con la cita. Intenta de nuevo." }, 503);
}

function songUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  if (!value.trim()) return "";
  try {
    const link = new URL(value.trim());
    return link.protocol === "https:" && !link.username && !link.password ? link.href : null;
  } catch { return null; }
}

export async function GET(request: NextRequest) {
  const cfg = config();
  if (!cfg) return failure(503);
  const round = Number(request.nextUrl.searchParams.get("round"));
  const drawing = request.nextUrl.searchParams.get("drawing");
  const photo = request.nextUrl.searchParams.get("photo");
  if (!validRound(round) || (drawing !== null && !["mine", "other"].includes(drawing)) ||
      (photo !== null && !["mine-call", "other-call", "mine-song", "other-song"].includes(photo)) ||
      (drawing !== null && photo !== null)) return response({ error: "Ronda inválida." }, 400);
  const side = photo ?? drawing;
  try {
    return await withUser(request, cfg, async (token) => {
      const result = await supabase(cfg, token, "/rest/v1/rpc/mari_date_read", {
        method: "POST", body: JSON.stringify({ target_round: round, drawing_side: side }),
      });
      if (!result.ok) return failure(result.status);
      const data = await result.json();
      if (!side) return data ? response(data) : failure(403);
      if (typeof data !== "string") return response({ error: "Imagen no disponible." }, 404);
      return new NextResponse(Uint8Array.from(Buffer.from(data, "base64")), {
        headers: { "Content-Type": photo ? "image/jpeg" : "image/png", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    });
  } catch { return failure(503); }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return failure(403);
  const cfg = config();
  if (!cfg) return failure(503);
  try {
    const raw = await request.text();
    if (raw.length > limit + 200) return response({ error: "La imagen es demasiado grande para compartirla." }, 413);
    const data = JSON.parse(raw);
    if (!validRound(data?.round)) return response({ error: "Ronda inválida." }, 400);
    let payload;
    if (data.action === "song") {
      const url = songUrl(data.url);
      if (typeof data.title !== "string" || !data.title.trim() || data.title.length > 140 || url === null) {
        return response({ error: "Escribe el nombre de la canción y, si quieres, pega un enlace HTTPS." }, 400);
      }
      payload = { action: "song", title: data.title.trim(), url };
    } else if (data.action === "drawing") {
      if (typeof data.drawing !== "string" || data.drawing.length > limit ||
          !/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(data.drawing) || data.drawing.length % 4 !== 0) {
        return response({ error: "No pudimos leer el dibujo." }, 400);
      }
      payload = { action: "drawing", drawing: data.drawing };
    } else if (data.action === "photo") {
      const { slot, photo } = data;
      if (!["call", "song"].includes(slot) || (photo !== null &&
          (typeof photo !== "string" || photo.length > limit || photo.length % 4 !== 0 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo)))) {
        return response({ error: "No pudimos leer la foto." }, 400);
      }
      payload = { action: "photo", slot, photo };
    } else return response({ error: "Acción inválida." }, 400);
    return await withUser(request, cfg, async (token) => {
      const result = await supabase(cfg, token, "/rest/v1/rpc/mari_date_write", {
        method: "POST", body: JSON.stringify({ target_round: data.round, payload }),
      });
      return result.ok ? response({ ok: true }) : failure(result.status);
    });
  } catch { return response({ error: "No pudimos guardar el cambio." }, 400); }
}
