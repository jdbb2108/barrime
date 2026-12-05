"use client";

import Image from "next/image";
import Link from "next/link";
import nutritionCover from "./nutricion/portada.png";
import trainingCover from "./ejercicio/portada.png";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Nutrition from "./Nutrition";
import FlexibleMenu from "./FlexibleMenu";
import Training from "./Training";
import { blankWorkspace, mergeWorkspace, parseWorkspace, storageKey, today, type Workspace } from "./data";

type Area = "nutricion" | "ejercicio";
const migrationKey = storageKey + ".uploaded";
type Mode = "loading" | "local" | "signin" | "cloud" | "unavailable";
type Snapshot = { mode?: Mode; revision?: number; workspace?: unknown; error?: string };

function readLocal(): Workspace | null {
  const raw = window.localStorage.getItem(storageKey);
  return raw === null ? blankWorkspace : parseWorkspace(raw);
}

export default function MariWorkspace({ area }: { area: Area }) {
  const [mode, setMode] = useState<Mode>("loading");
  const [busy, setBusy] = useState(false);
  const [needsSignin, setNeedsSignin] = useState(false);
  const [hasLocal, setHasLocal] = useState(false);
  const revision = useRef<number | null>(null);
  const inFlight = useRef(false);
  const [data, setData] = useState<Workspace | null>(null);
  const [notice, setNotice] = useState("");
  const [canPersist, setCanPersist] = useState(true);
  const current = useRef<Workspace>(blankWorkspace);
  const editorArea = area === "nutricion";

  function setWorkspace(value: Workspace) {
    current.current = value;
    setData(value);
  }

  function acceptSnapshot(body: Snapshot) {
    if (typeof body.revision !== "number" || !Number.isInteger(body.revision)) return false;
    const workspace = parseWorkspace(JSON.stringify(body.workspace ?? null));
    if (!workspace) return false;
    revision.current = body.revision;
    setWorkspace(workspace);
    setMode("cloud");
    setNeedsSignin(false);
    try { setHasLocal(window.localStorage.getItem(storageKey) !== null && window.localStorage.getItem(migrationKey) === null); } catch { setHasLocal(false); }
    return true;
  }

  async function loadWorkspace() {
    try {
      const result = await fetch("/api/mari/workspace", { cache: "no-store" });
      const body: Snapshot = await result.json();
      if (result.ok && body.mode === "cloud" && acceptSnapshot(body)) return;
      if (result.ok && body.mode === "local") {
        setMode("local");
        return;
      }
      if (result.status === 401) {
        setMode("signin");
        return;
      }
      setNotice(body.error ?? "No se pudo abrir el cuaderno.");
    } catch {
      setNotice("No pudimos conectar con el cuaderno. Revisa tu conexión e inténtalo de nuevo.");
    }
    setMode("unavailable");
  }

  useEffect(() => { void loadWorkspace(); }, []);

  useEffect(() => {
    if (mode !== "local") return;
    function load() {
      try {
        const stored = readLocal();
        if (stored === null) {
          setNotice("No se pudo leer el historial guardado. Puedes recuperar tus datos con una copia.");
          setCanPersist(false);
          return;
        }
        current.current = stored;
        setCanPersist(true);
      } catch {
        setCanPersist(false);
        setNotice("El navegador no permite guardar datos. Puedes exportar una copia antes de cerrar.");
      } finally {
        setData(current.current);
      }
    }
    load();
    const synchronize = (event: StorageEvent) => { if (event.key === storageKey) load(); };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, [mode]);

  async function update(actions: (previous: Workspace) => Workspace | null, message: string, recovery = false) {
    if (mode === "cloud") {
      if (inFlight.current || revision.current === null || needsSignin) return false;
      const next = actions(current.current);
      if (!next) {
        setNotice("El plan cambió mientras lo editabas. Abre la versión actual para aplicar tus cambios.");
        return false;
      }
      const payload = JSON.stringify({ revision: revision.current, workspace: next });
      if (new Blob([payload]).size > 3_500_000 || !parseWorkspace(JSON.stringify(next))) {
        setNotice("El cuaderno supera el espacio disponible. Exporta una copia antes de guardar más datos.");
        return false;
      }
      inFlight.current = true;
      setBusy(true);
      try {
        const result = await fetch("/api/mari/workspace", {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: payload,
        });
        const body: Snapshot = await result.json();
        if (result.ok && acceptSnapshot(body)) {
          setNotice(message);
          return true;
        }
        if (result.status === 409 && acceptSnapshot(body)) {
          setNotice("El cuaderno cambió en otro dispositivo. Ya tienes la última versión guardada. Revisa tus cambios antes de volver a guardar.");
        } else if (result.status === 401) {
          setNeedsSignin(true);
          setNotice("Vuelve a iniciar sesión para conservar y guardar los cambios que tienes abiertos.");
        } else {
          setNotice(body.error ?? "No pudimos confirmar el guardado. Intenta de nuevo.");
        }
      } catch {
        setNotice("Se perdió la conexión. Tus cambios siguen abiertos en esta pestaña.");
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
      return false;
    }
    if (mode !== "local") return false;
    let latest = current.current;
    if (canPersist) {
      try {
        const stored = readLocal();
        if (stored) latest = stored;
      } catch { /* Keep the current session if storage is blocked. */ }
    }
    const next = actions(latest);
    if (!next) {
      current.current = latest;
      setData(latest);
      setNotice("El plan se actualizó en otra pestaña. Descarta el borrador para abrir la versión más reciente.");
      return false;
    }
    const serialized = JSON.stringify(next);
    if (!parseWorkspace(serialized)) {
      setNotice("Los cambios superan el espacio del cuaderno. Exporta una copia antes de guardar más datos.");
      return false;
    }
    current.current = next;
    setData(next);
    if (!canPersist && !recovery) {
      setNotice("Cambios disponibles en esta pestaña. Exporta una copia para conservarlos.");
      return true;
    }
    try {
      window.localStorage.setItem(storageKey, serialized);
      setCanPersist(true);
      setNotice(message);
    } catch {
      setCanPersist(false);
      setNotice("No se pudo guardar en el navegador. Exporta una copia para conservar los cambios.");
    }
    return true;
  }

  async function importFile(file: File) {
    try {
      if (file.size > 4_000_000) throw new Error("Too large");
      const imported = parseWorkspace(await file.text());
      if (!imported) throw new Error("Invalid workspace");
      await update((previous) => mergeWorkspace(previous, imported), "Copia importada. Se conservaron los datos que ya tenías.", true);
    } catch {
      setNotice("No se pudo importar. Elige un archivo JSON de Mari válido, de hasta 4 MB.");
    }
  }

  async function migrateLocal() {
    try {
      const local = readLocal();
      if (!local) throw new Error("Invalid workspace");
      if (await update((previous) => mergeWorkspace(previous, local), "Datos de este navegador guardados en el cuaderno en línea.")) {
        setHasLocal(false);
        try { window.localStorage.setItem(migrationKey, "true"); } catch { /* Already saved online. */ }
      }
    } catch {
      setNotice("No pudimos leer los datos de este navegador. Puedes importar una copia JSON.");
    }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    inFlight.current = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await fetch("/api/mari/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      if (!result.ok) {
        const body: Snapshot = await result.json();
        setNotice(body.error ?? "No se pudo iniciar sesión.");
        return;
      }
      form.reset();
      await loadWorkspace();
    } catch {
      setNotice("No se pudo iniciar sesión. Intenta de nuevo.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function signOut() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await fetch("/api/mari/session", { method: "DELETE" });
      if (!result.ok) throw new Error("Sign-out failed");
      current.current = blankWorkspace;
      revision.current = null;
      setData(null);
      setNotice("");
      setNeedsSignin(false);
      setMode("signin");
    } catch {
      setNotice("No se pudo cerrar sesión. Intenta de nuevo.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function refresh() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await fetch("/api/mari/workspace", { cache: "no-store" });
      const body: Snapshot = await result.json();
      if (result.ok && acceptSnapshot(body)) {
        setNotice("Cuaderno actualizado.");
      } else if (result.status === 401) {
        setNeedsSignin(true);
        setNotice("Vuelve a iniciar sesión para actualizar el cuaderno.");
      } else {
        setNotice(body.error ?? "No pudimos actualizar el cuaderno.");
      }
    } catch {
      setNotice("No pudimos actualizar el cuaderno. Intenta de nuevo.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function exportFile() {
    const file = new Blob([JSON.stringify(current.current, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mari-registro-" + today() + ".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Copia descargada.");
  }

  const canOpen = !!data && (mode === "cloud" || mode === "local");
  const hasTrainingHistory = !!data?.sessions.length;
  const showSignin = mode === "signin" || needsSignin;
  const storageControls = canOpen && (
    <div className="mari-storage">
      <div className="mari-storage-main">
        <p><span className="mari-storage-dot" aria-hidden="true" />{mode === "cloud" ? "Cuaderno en línea" : "Guardado en este navegador"}</p>
        <div className="mari-backup">
          {mode === "cloud" && hasLocal && <button className="mari-soft" type="button" disabled={busy || needsSignin} onClick={migrateLocal}>Subir datos de este navegador</button>}
          <details className="mari-settings">
            <summary className="mari-soft">Datos y copias</summary>
            <div className="mari-settings-menu">
              <label className="mari-soft mari-upload">Importar plan o copia<input type="file" accept=".json,application/json" disabled={busy || needsSignin} onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void importFile(file);
              }} /></label>
              <button className="mari-soft" type="button" onClick={exportFile}>Exportar copia</button>
              {mode === "cloud" && <>
                <button className="mari-soft" type="button" disabled={busy || needsSignin} onClick={refresh}>Actualizar datos</button>
                <button className="mari-soft" type="button" disabled={busy} onClick={signOut}>Cerrar sesión</button>
              </>}
            </div>
          </details>
        </div>
      </div>
    </div>
  );

  return (
    <main className="mari-site" data-area={area}>
      <div className="mari-shell">
        <header className="mari-header">
          <span className="mari-wordmark"><span aria-hidden="true">✦</span> Mari</span>
          <nav aria-label="Cuaderno de Mari">
            <Link href="/mari/nutricion" aria-current={editorArea ? "page" : undefined}>Nutrición</Link>
            <Link href="/mari/ejercicio" aria-current={!editorArea ? "page" : undefined}>Ejercicio</Link>
            <Link href="/mari/bitacora">Bitácora</Link>
            <Link href="/mari/lejos">Lejos</Link>
          </nav>
        </header>
        <section className={editorArea && canOpen && !showSignin ? "mari-hero mari-hero-compact" : "mari-hero"} aria-labelledby="mari-title">
          <Image className="mari-hero-image" src={editorArea ? nutritionCover : trainingCover} alt="" fill priority sizes="(max-width: 76rem) 100vw, 72rem" />
          <div className="mari-hero-copy">
            <h1 id="mari-title">{editorArea ? "Nutrición" : "Ejercicio"}</h1>
            <p>{editorArea ? "Organiza tus comidas, cambia porciones y ajusta los días con comida libre." : "Consulta tu rutina, registra cómo te fue y vuelve a tus sesiones anteriores."}</p>
            <div className="mari-hero-actions">
              {showSignin ? <a className="mari-primary" href="#mari-signin">Iniciar sesión <span aria-hidden="true">↓</span></a> : canOpen && <>
                <a className="mari-primary" href={editorArea ? "#mari-flex" : "#mari-content"}>{editorArea ? "Abrir mi menú" : "Ver mi rutina"} <span aria-hidden="true">↓</span></a>
                {!editorArea && hasTrainingHistory && <a className="mari-hero-link" href="#mari-history">Historial de sesiones</a>}
              </>}
            </div>
          </div>
        </section>
        {!editorArea && storageControls}
        <p className="mari-notice" role="status">{notice}</p>
        {showSignin && <form id="mari-signin" className="mari-panel mari-signin" onSubmit={signIn}>
          <h2>Entra a tu cuaderno</h2>
          <label>Correo electrónico<input type="email" name="email" autoComplete="username" required maxLength={254} /></label>
          <label>Contraseña<input type="password" name="password" autoComplete="current-password" required maxLength={256} /></label>
          <button className="mari-primary" type="submit" disabled={busy}>Iniciar sesión</button>
        </form>}
        {mode === "unavailable" && <button className="mari-soft mari-retry" type="button" onClick={() => { setMode("loading"); void loadWorkspace(); }}>Reintentar</button>}
        {mode === "loading" && <p className="mari-notice">Cargando tu cuaderno…</p>}
        {data && (mode === "local" || mode === "cloud") && (
          <fieldset id="mari-content" className="mari-content" disabled={busy || needsSignin}>
            {editorArea ? <FlexibleMenu /> : <Training data={data} update={update} />}
          </fieldset>
        )}
        {editorArea && storageControls}
        {editorArea && data && canOpen && <details className="mari-panel mari-nutrition-archive">
          <summary>Planes guardados y versiones</summary>
          <fieldset className="mari-content" disabled={busy || needsSignin}>
            <Nutrition data={data} update={update} />
          </fieldset>
        </details>}
      </div>
    </main>
  );
}
