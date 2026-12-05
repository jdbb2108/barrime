import { type Config } from "../supabase";

export function pushRequest(cfg: Config, token: string, payload: unknown, timeout = 5500) {
  return fetch(cfg.url + "/functions/v1/mari-push", {
    method: "POST",
    headers: { apikey: cfg.key, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
  });
}

export async function notifyMari(cfg: Config, token: string) {
  try {
    const result = await pushRequest(cfg, token, { action: "dispatch" });
    if (!result.ok) console.warn("Mari notification dispatch failed", result.status);
  } catch {
    console.warn("Mari notification dispatch unavailable");
  }
}
