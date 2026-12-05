"use client";

import { useEffect, useState } from "react";
import styles from "./notifications.module.css";

async function requestPush(action: string, subscription?: PushSubscription) {
  const { endpoint, keys } = subscription?.toJSON() ?? {};
  const result = await fetch("/api/mari/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, endpoint, ...keys }),
  });
  const data = await result.json();
  if (!result.ok) throw new Error(data.error ?? "Vuelve a iniciar sesión.");
  return data;
}

function applicationKey(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

export default function MariNotifications() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function prepare() {
      const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (appleMobile && !matchMedia("(display-mode: standalone)").matches &&
          !(navigator as Navigator & { standalone?: boolean }).standalone) {
        setMessage("En iPhone, toca Compartir → Añadir a pantalla de inicio. Abre Mari desde el ícono para activar los avisos.");
        return;
      }
      if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
        setMessage("Este navegador no admite avisos de Mari.");
        return;
      }
      await navigator.serviceWorker.register("/mari-push.js", { scope: "/mari/" });
      const worker = await navigator.serviceWorker.ready;
      const subscription = await worker.pushManager.getSubscription();
      if (!active) return;
      setRegistration(worker);
      if (subscription) {
        const status = await requestPush("status", subscription);
        if (active) setEnabled(status.enabled === true && Notification.permission === "granted");
      }
      const config = await requestPush("config");
      if (typeof config.publicKey !== "string") throw new Error("Invalid key");
      if (active) setPublicKey(config.publicKey);
    }
    void prepare().catch(() => { if (active) { setMessage("No pudimos comprobar los avisos. Vuelve a abrir la página."); } });
    return () => { active = false; };
  }, []);

  async function toggle() {
    if (!registration || !publicKey || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (enabled) {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await requestPush("disable", subscription);
          await subscription.unsubscribe().catch(() => false);
        }
        setEnabled(false);
        setMessage("Avisos desactivados en este dispositivo.");
        return;
      }
      if (Notification.permission === "denied") {
        setMessage("Permite los avisos de Mari en los ajustes del navegador o del celular.");
        return;
      }
      // Subscribe directly from the click so browsers can grant permission.
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationKey(publicKey),
      });
      await requestPush("enable", subscription);
      setEnabled(true);
      setMessage("Recibirás avisos de Lejos y de la Bitácora en este dispositivo.");
    } catch (error) {
      setMessage(Notification.permission === "denied"
        ? "Permite los avisos de Mari en los ajustes del navegador o del celular."
        : error instanceof Error ? error.message : "No pudimos cambiar los avisos.");
    } finally { setBusy(false); }
  }

  return <div className={styles.controls}>
    {publicKey && <button type="button" disabled={busy} onClick={() => void toggle()}>
      {busy ? "Un momento…" : enabled ? "Desactivar avisos" : "Activar avisos"}
    </button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
