import webPush from "npm:web-push@3.6.7";

const project = Deno.env.get("SUPABASE_URL");
const apikey = Deno.env.get("SUPABASE_ANON_KEY");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const endpointHosts = new Set(["fcm.googleapis.com", "updates.push.services.mozilla.com"]);
const messages = {
  lejos: { body: "Te guardaron algo para cuando se vean. ♡", path: "/mari/lejos" },
  bitacora: { body: "Te dejaron algo bonito en la Bitácora.", path: "/mari/bitacora" },
  reply: { body: "Hay una respuesta para ti en la Bitácora.", path: "/mari/bitacora" },
};

function validEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash &&
      (endpointHosts.has(url.hostname) || url.hostname.endsWith(".push.apple.com"));
  } catch { return false; }
}

async function control(actor, command, data = {}) {
  const response = await fetch(project + "/rest/v1/rpc/mari_push_control", {
    method: "POST",
    headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
    body: JSON.stringify({ actor, command, data }),
  });
  if (!response.ok) throw new Error("Database response " + response.status, { cause: response.status });
  return response.json();
}

async function keys(actor) {
  return await control(actor, "keys") ?? await control(actor, "keys", webPush.generateVAPIDKeys());
}

async function send(actor, delivery, vapidDetails) {
  const message = messages[delivery.topic];
  if (!message || !validEndpoint(delivery.endpoint)) return;
  try {
    await webPush.sendNotification({
      endpoint: delivery.endpoint,
      keys: { p256dh: delivery.p256dh, auth: delivery.auth },
    }, JSON.stringify({ ...message, topic: delivery.topic }), { vapidDetails, TTL: 3600, timeout: 3500 });
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) {
      await control(actor, "expire", { endpoint: delivery.endpoint });
    } else {
      console.warn("Mari push delivery failed", error.statusCode ?? "network");
    }
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const Authorization = request.headers.get("Authorization");
  if (!Authorization?.startsWith("Bearer ")) return Response.json({ error: "Sign in" }, { status: 401 });
  try {
    const user = await fetch(project + "/auth/v1/user", { headers: { apikey, Authorization } });
    if (!user.ok) return Response.json({ error: "Sign in" }, { status: user.status >= 500 ? 503 : 401 });
    const { id: actor } = await user.json();
    const payload = await request.json();
    if (payload?.action === "config") return Response.json({ publicKey: (await keys(actor)).publicKey });
    if (payload?.action === "dispatch") {
      const deliveries = await control(actor, "dispatch");
      if (deliveries.length) {
        const vapidDetails = { subject: "https://barri.me", ...await keys(actor) };
        await Promise.all(deliveries.map((delivery) => send(actor, delivery, vapidDetails)));
      }
      return Response.json({ ok: true });
    }
    const { action, endpoint, p256dh, auth } = payload ?? {};
    if (!["enable", "disable", "status"].includes(action) || !validEndpoint(endpoint) ||
        (action === "enable" && (typeof p256dh !== "string" || !/^B[A-Za-z0-9_-]{86}$/.test(p256dh) ||
          typeof auth !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(auth)))) {
      return Response.json({ error: "Invalid subscription" }, { status: 400 });
    }
    const enabled = await control(actor, action, { endpoint, p256dh, auth });
    return Response.json({ enabled: action !== "disable" && enabled });
  } catch (error) {
    const forbidden = error.cause === 403;
    return Response.json({ error: forbidden ? "Private workspace" : "Notifications unavailable" }, { status: forbidden ? 403 : 503 });
  }
});
