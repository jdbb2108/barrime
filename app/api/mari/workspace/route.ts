import { NextRequest } from "next/server";
import { parseWorkspace } from "../../../mari/data";
import { config, response, sameOrigin, supabase, withUser, workspacePath, type Config } from "../supabase";

export const dynamic = "force-dynamic";

async function read(cfg: Config, token: string) {
  const result = await supabase(cfg, token, workspacePath);
  if (result.status === 401) return response({ mode: "signin" }, 401);
  if (!result.ok) return response({ error: "No se pudo abrir el cuaderno en línea." }, 503);
  const rows: unknown = await result.json();
  if (!Array.isArray(rows) || rows.length !== 1) return response({ error: "Esta cuenta no tiene acceso al cuaderno." }, 403);
  const row = rows[0];
  if (!Number.isInteger(row.revision) || !parseWorkspace(JSON.stringify(row.document))) {
    return response({ error: "El cuaderno guardado necesita revisión." }, 503);
  }
  return response({ mode: "cloud", revision: row.revision, workspace: row.document });
}

export async function GET(request: NextRequest) {
  const cfg = config();
  if (!cfg) return response({ mode: "local" });
  try {
    return await withUser(request, cfg, (token) => read(cfg, token));
  } catch {
    return response({ error: "No se pudo abrir el cuaderno en línea." }, 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return response({ error: "Solicitud no permitida." }, 403);
  const cfg = config();
  if (!cfg) return response({ error: "El guardado en línea aún no está activado." }, 503);
  let expected: number;
  let document: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 3_500_000) return response({ error: "El cuaderno supera el tamaño permitido." }, 413);
    const body = JSON.parse(raw);
    if (!body || typeof body.revision !== "number" || !Number.isInteger(body.revision) || body.revision < 0 || body.revision > 2147483646 ||
      !parseWorkspace(JSON.stringify(body.workspace))) return response({ error: "Datos del cuaderno inválidos." }, 400);
    expected = body.revision;
    document = body.workspace;
  } catch {
    return response({ error: "Datos del cuaderno inválidos." }, 400);
  }

  try {
    return await withUser(request, cfg, async (token) => {
      const result = await supabase(cfg, token, "/rest/v1/rpc/mari_save_workspace", {
        method: "POST", body: JSON.stringify({ expected_revision: expected, new_document: document }),
      });
      if (result.status === 401) return response({ mode: "signin" }, 401);
      if (result.status === 403) return response({ error: "Esta cuenta no tiene permiso para editar el cuaderno." }, 403);
      if (!result.ok) return response({ error: "No se pudieron guardar tus cambios." }, 503);
      const rows: unknown = await result.json();
      if (!Array.isArray(rows)) return response({ error: "No se pudo confirmar el guardado." }, 503);
      if (rows.length === 0) {
        const latest = await read(cfg, token);
        return latest.ok ? response(await latest.json(), 409) : latest;
      }
      return response({ mode: "cloud", revision: rows[0].revision, workspace: rows[0].document });
    });
  } catch {
    return response({ error: "No se pudo confirmar el guardado." }, 503);
  }
}
