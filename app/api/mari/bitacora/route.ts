import { notifyMari } from "../push/client";
import { NextRequest, NextResponse } from "next/server";
import { config, response, sameOrigin, supabase, withUser } from "../supabase";

export const dynamic = "force-dynamic";

const photoLimit = 800_000;
const kinds = ["cancion", "podcast", "libro", "carta", "recuerdo", "otro"];
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function validateEntry(body: Record<string, unknown>) {
  const { kind, title, note, url, date } = body;
  if (typeof kind !== "string" || !kinds.includes(kind) ||
      typeof title !== "string" || !title.trim() || title.length > 160 ||
      typeof note !== "string" || note.length > 10000 ||
      typeof url !== "string" || url.length > 2048 ||
      (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)))) return null;
  const link = url.trim();
  if (link) {
    try {
      const target = new URL(link);
      if (!["https:", "http:"].includes(target.protocol) || target.username || target.password) return null;
    } catch { return null; }
  }
  return { kind, title: title.trim(), note: note.trim(), url: link, occurred_on: date };
}

function failure(status: number) {
  if (status === 401) return response({ mode: "signin" }, 401);
  if (status === 403) return response({ error: "Esta cuenta no tiene permiso para esta acción." }, 403);
  return response({ error: "No pudimos completar la acción. Intenta de nuevo." }, 503);
}

export async function GET(request: NextRequest) {
  const cfg = config();
  if (!cfg) return response({ error: "La bitácora todavía no está conectada." }, 503);
  const photoId = request.nextUrl.searchParams.get("photo");
  if (photoId !== null && !uuid.test(photoId)) return response({ error: "Foto inválida." }, 400);
  try {
    return await withUser(request, cfg, async (token) => {
      if (photoId) {
        const result = await supabase(cfg, token, "/rest/v1/mari_bitacora_entries?select=photo_jpeg&id=eq." + photoId);
        if (!result.ok) return failure(result.status);
        const rows = await result.json() as { photo_jpeg: string | null }[];
        if (!rows[0]?.photo_jpeg) return response({ error: "Foto no disponible." }, 404);
        return new NextResponse(Uint8Array.from(Buffer.from(rows[0].photo_jpeg, "base64")), {
          headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
        });
      }
      const result = await supabase(cfg, token, "/rest/v1/rpc/mari_bitacora_snapshot");
      if (!result.ok) return failure(result.status);
      const snapshot = await result.json();
      return snapshot ? response(snapshot) : failure(403);
    });
  } catch { return failure(503); }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return failure(403);
  const cfg = config();
  if (!cfg) return failure(503);
  try {
    const raw = await request.text();
    if (raw.length > photoLimit + 80_000) return response({ error: "La entrada supera el tamaño permitido." }, 413);
    const body = JSON.parse(raw) as Record<string, unknown> | null;
    if (!body) return response({ error: "Acción inválida." }, 400);
    const { action, id } = body;
    const entry = "/rest/v1/mari_bitacora_entries";
    let path: string;
    let method: string;
    let data: unknown;
    if (action === "create" || action === "edit") {
      const values = validateEntry(body);
      if (!values) return response({ error: "Revisa el título, el texto, la fecha y el enlace." }, 400);
      const photo = body.photo;
      if (photo !== undefined && photo !== null &&
          (values.kind !== "recuerdo" || typeof photo !== "string" || photo.length > photoLimit ||
            photo.length % 4 !== 0 || !photo.startsWith("/9j/") || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo))) {
        return response({ error: "La foto debe ser JPEG y pesar menos de 600 KB una vez preparada." }, 400);
      }
      data = values.kind === "recuerdo" && photo === undefined ? values : { ...values, photo_jpeg: values.kind === "recuerdo" ? photo : null };
      path = entry;
      method = "POST";
      if (action === "edit") {
        if (typeof id !== "string" || !uuid.test(id)) return response({ error: "Entrada inválida." }, 400);
        path += "?id=eq." + id;
        method = "PATCH";
      }
    } else {
      if (typeof id !== "string" || !uuid.test(id)) return response({ error: "Entrada inválida." }, 400);
      switch (action) {
        case "delete":
          path = entry + "?id=eq." + id;
          method = "DELETE";
          break;
        case "reply":
          if (typeof body.body !== "string" || !body.body.trim() || body.body.length > 1400) {
            return response({ error: "Escribe una respuesta de hasta 1400 caracteres." }, 400);
          }
          path = "/rest/v1/mari_bitacora_replies";
          method = "POST";
          data = { entry_id: id, body: body.body.trim() };
          break;
        case "seen":
          if (typeof body.seen !== "boolean") return response({ error: "Acción inválida." }, 400);
          path = "/rest/v1/mari_bitacora_seen" + (body.seen ? "" : "?entry_id=eq." + id);
          method = body.seen ? "POST" : "DELETE";
          if (body.seen) data = { entry_id: id };
          break;
        default:
          return response({ error: "Acción inválida." }, 400);
      }
    }
    return await withUser(request, cfg, async (token) => {
      const result = await supabase(cfg, token, path, { method, body: data ? JSON.stringify(data) : undefined });
      if (action === "seen" && method === "POST" && result.status === 409) return response({ ok: true });
      if (!result.ok) return failure(result.status);
      if (action === "create" || action === "reply") await notifyMari(cfg, token);
      return response({ ok: true });
    });
  } catch { return failure(503); }
}
