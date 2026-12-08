"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Drawing from "./Canvas";
import RoundPhoto from "./RoundPhoto";
import ThemeDeck from "./ThemeDeck";
import { rounds } from "./rounds";

type Entry = { own: boolean; title: string; url: string; drawing: string | null; callPhoto: string | null; songPhoto: string | null };
type Snapshot = { nickname: string | null; round: number; entries: Entry[] };
const endpoint = "/api/mari/cita";
function photoSource(round: number, side: "mine" | "other", slot: "call" | "song", version?: string | null) {
  return version ? endpoint + "?round=" + round + "&photo=" + side + "-" + slot + "&v=" + encodeURIComponent(version) : null;
}

const stages = ["Canciones", "Dibujo", "Recuerdos"] as const;
type Stage = 0 | 1 | 2;

const roundNumber = (round: number) => String(round).padStart(2, "0");

function Music({ mine, other, busy, round, partner, save, savePhoto }: {
  mine?: Entry; other?: Entry; busy: boolean; round: number; partner: string | null;
  save: (title: string, url: string) => Promise<boolean>; savePhoto: (photo: string | null) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  return <section className="date-paper date-music" aria-labelledby="date-music-title">
    <h2 id="date-music-title">¿Qué va a sonar mientras dibujan?</h2>
    <p>Pongan una canción cada uno. Si ya tienen una sonando, pueden dejarla aquí para después.</p>
    <div className="date-records">
      {[{ label: "Tu canción", entry: mine }, { label: partner ? "La de " + partner : "Su canción", entry: other }].map(({ label, entry }) => <div key={label}>
        <span className="date-record" aria-hidden="true">♪</span>
        <div><h3>{label}</h3>{entry?.title ? <strong>{entry.title}</strong> : <span>Todavía por elegir</span>}
          {entry?.url && /^https:\/\//.test(entry.url) && <a href={entry.url} target="_blank" rel="noopener noreferrer">Abrir canción <span aria-hidden="true">↗</span></a>}</div>
      </div>)}
    </div>
    {editing ? <form className="date-song-form" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (await save(String(fields.get("title")), String(fields.get("url")))) setEditing(false);
    }}>
      <label>Nombre de la canción y artista<input name="title" defaultValue={mine?.title} maxLength={140} required /></label>
      <label>Enlace para escucharla (opcional)<input name="url" type="url" defaultValue={mine?.url} maxLength={2048} /></label>
      <div className="date-actions"><button className="date-primary" disabled={busy}>Guardar canción</button>
        <button type="button" className="date-text" onClick={() => setEditing(false)}>Cancelar</button></div>
    </form> : <button type="button" className="date-text" onClick={() => setEditing(true)}>{mine?.title ? "Cambiar mi canción" : "Elegir mi canción"}</button>}
    <div className="date-round-photos">
      <RoundPhoto label="Foto de tu canción" source={photoSource(round, "mine", "song", mine?.songPhoto)} save={savePhoto} busy={busy} />
      <RoundPhoto label={partner ? "Foto de la canción de " + partner : "Foto de su canción"} source={photoSource(round, "other", "song", other?.songPhoto)} />
    </div>
  </section>;
}

export default function DateRoom() {
  const [stage, setStage] = useState<Stage | null>(null);
  const stageAnchor = useRef<HTMLDivElement>(null);
  const [round, setRound] = useState(1);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [mode, setMode] = useState<"loading" | "signin" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const activeRound = useRef(1);
  const requestSequence = useRef(0);

  const load = useCallback(async (target: number, background = false) => {
    const sequence = ++requestSequence.current;
    try {
      const result = await fetch(endpoint + "?round=" + target, { cache: "no-store" });
      const data = await result.json();
      if (activeRound.current !== target || requestSequence.current !== sequence) return;
      if (result.status === 401) { setSnapshot(null); setMode("signin"); return; }
      if (!result.ok || data.round !== target || !Array.isArray(data.entries)) throw new Error(data.error || "La ronda no cargó. Intenta abrirla de nuevo.");
      setSnapshot(data);
      setMode("ready");
    } catch (error) {
      if (!background && activeRound.current === target && requestSequence.current === sequence) {
        setMessage(error instanceof Error ? error.message : "La ronda no cargó. Intenta abrirla de nuevo.");
        setMode("error");
      }
    }
  }, []);

  useEffect(() => {
    const requested = Number(new URL(window.location.href).searchParams.get("ronda"));
    const initial = Number.isInteger(requested) && requested >= 1 && requested <= rounds.length ? requested : 1;
    activeRound.current = initial;
    setRound(initial);
    if (requested === initial) setStage(0);
    void load(initial);
  }, [load]);

  useEffect(() => {
    if (mode !== "ready" || busy || stage === null) return;
    const refresh = () => { if (!document.hidden) void load(activeRound.current, true); };
    const timer = window.setInterval(refresh, 4500);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [busy, load, mode, stage]);

  function go(target: number) {
    if (!Number.isInteger(target) || target < 1 || target > rounds.length || busy) return;
    activeRound.current = target;
    setRound(target);
    changeStage(0);
    const link = new URL(window.location.href);
    link.searchParams.set("ronda", String(target));
    window.history.replaceState(null, "", link);
    if (mode === "ready") void load(target);
  }

  function changeStage(value: Stage | null) {
    setStage(value);
    setMessage("");
    if (value === null) {
      const link = new URL(window.location.href);
      link.searchParams.delete("ronda");
      window.history.replaceState(null, "", link);
    }
    requestAnimationFrame(() => stageAnchor.current?.focus());
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const result = await fetch("/api/mari/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
      });
      if (!result.ok) throw new Error((await result.json()).error);
      await load(activeRound.current);
    } catch (error) { setMessage(error instanceof Error ? error.message : "No pudimos iniciar sesión. Intenta de nuevo."); }
    finally { setBusy(false); }
  }

  async function save(payload: object, success: string, target = activeRound.current) {
    setBusy(true);
    setMessage("");
    try {
      const result = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ round: target, ...payload }),
      });
      if (!result.ok) {
        if (result.status === 401) { setSnapshot(null); setMode("signin"); }
        throw new Error((await result.json()).error ?? "Vuelve a iniciar sesión.");
      }
      await load(activeRound.current, true);
      setMessage(success);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos compartirlo.");
      return false;
    } finally { setBusy(false); }
  }

  async function copyRound() {
    const link = new URL(window.location.href);
    link.searchParams.set("ronda", String(round));
    try { await navigator.clipboard.writeText(link.href); setMessage("Enlace copiado. Compártelo para que abran la misma tarjeta."); }
    catch { setMessage("No pudimos copiar el enlace. Puedes copiarlo desde la barra del navegador."); }
  }

  const [theme, question, prompt] = rounds[round - 1];
  const entries = snapshot?.round === round ? snapshot.entries : [];
  const mine = entries.find((entry) => entry.own);
  const other = entries.find((entry) => !entry.own);
  const partner = snapshot?.nickname === "Boo" ? "niño lindo" : snapshot?.nickname === "niño lindo" ? "Boo" : null;

  return <main className="date-site">
    <div className="date-shell">
      <header className="date-header"><span>✦ Mari</span><nav aria-label="Mari">
        <Link href="/mari/lejos">Lejos</Link><Link href="/mari/bitacora">Bitácora</Link><Link href="/mari/cita" aria-current="page">La cita</Link>
      </nav></header>
      <section className="date-hero">
        <div><h1>Dibuja conmigo<span>.</span></h1><p>Una canción tuya, una de la otra persona y una pregunta que puede terminar en cualquier historia.</p></div>
        <div className="date-hero-record" aria-hidden="true"><span>♥</span></div>
      </section>
      {message && <p className="date-status" role="status">{message}</p>}
      {mode === "loading" && <p role="status">Abriendo la cita…</p>}
      {mode === "error" && <button className="date-primary" onClick={() => { setMessage(""); void load(round); }}>Volver a intentar</button>}
      {mode === "signin" && <form className="date-paper date-signin" onSubmit={signIn}>
        <h2>Esta cita es de ustedes</h2>
        <p>Entra con tu cuenta de Mari para ver lo que guardaron juntos.</p>
        <label>Correo<input name="email" type="email" autoComplete="username" required /></label>
        <label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="date-primary" disabled={busy}>Entrar a la cita</button>
      </form>}
      {mode === "ready" && <div className="date-stage-anchor" ref={stageAnchor} tabIndex={-1}>
        {stage === null ? <ThemeDeck current={round} open={go} /> : <>
          <div className="date-stage-top">
            <button type="button" className="date-text" disabled={busy} onClick={() => changeStage(null)}>← Volver al mazo</button>
            <button type="button" className="date-text" onClick={() => void copyRound()}>Copiar enlace de esta tarjeta</button>
          </div>
          <section className="date-paper date-prompt date-round-intro" aria-labelledby="date-round-title">
            <p className="date-counter">Ronda {roundNumber(round)} de {rounds.length}</p>
            <h2 id="date-round-title">{theme}</h2>
            <nav className="date-stage-nav" aria-label="Etapas de la ronda">
              {stages.map((label, index) => <button key={label} type="button" disabled={busy} aria-current={index === stage ? "step" : undefined}
                onClick={() => changeStage(index as Stage)}><span>{index + 1}</span>{label}</button>)}
            </nav>
          </section>
          {stage === 0 && <div className="date-stage">
            <Music key={round} round={round} mine={mine} other={other} busy={busy} partner={partner}
              save={(title, url) => save({ action: "song", title, url }, "Tu canción quedó guardada en esta ronda.")}
              savePhoto={(photo) => save({ action: "photo", slot: "song", photo }, photo ? "Foto de la canción guardada." : "Foto retirada.", round)} />
            <div className="date-stage-next"><button type="button" className="date-primary" disabled={busy} onClick={() => changeStage(1)}>Empezar a dibujar →</button></div>
          </div>}
          {stage === 1 && <div className="date-stage date-draw-stage">
            <div className="date-draw-prompt date-paper">
              <p>{prompt}</p>
              <details key={round} className="date-question"><summary>Leer la pregunta</summary><p>{question}</p></details>
              {(mine?.url || other?.url) && <div className="date-actions">{[{ entry: mine, label: "Tu canción" }, { entry: other, label: "Su canción" }].map(({ entry, label }) =>
                entry?.url && /^https:\/\//.test(entry.url) && <a key={label} href={entry.url} target="_blank" rel="noopener noreferrer">♪ {entry.title || label} ↗</a>)}</div>}
            </div>
            <Drawing key={(snapshot?.nickname ?? "mari") + ":" + round} localKey={"mari.cita:" + (snapshot?.nickname ?? "mari") + ":" + round}
              busy={busy} share={(drawing) => save({ action: "drawing", drawing }, "Tu dibujo ya está en Recuerdos.")} />
            <div className="date-stage-next"><button type="button" className="date-primary" disabled={busy} onClick={() => changeStage(2)}>Ver recuerdos →</button></div>
          </div>}
          {stage === 2 && <div className="date-stage">
            <section className="date-paper date-gallery" aria-labelledby="date-gallery-title">
              <h2 id="date-gallery-title">Dos versiones de la misma tarjeta</h2>
              <div>
                {[{ label: "Tu dibujo", side: "mine", entry: mine }, { label: partner ? "El dibujo de " + partner : "Su dibujo", side: "other", entry: other }].map(({ label, side, entry }) => <figure key={side}>
                  <figcaption>{label}</figcaption>
                  {entry?.drawing ? <a href={endpoint + "?round=" + round + "&drawing=" + side + "&v=" + entry.drawing} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={endpoint + "?round=" + round + "&drawing=" + side + "&v=" + entry.drawing} alt={label + " de esta ronda"} />
                  </a> : <p>Todavía no hay dibujo aquí.</p>}
                </figure>)}
              </div>
            </section>
            <section className="date-paper date-call" aria-labelledby="date-call-title">
              <h2 id="date-call-title">Fotos de la videollamada</h2>
              <p>Si hubo un momento que quieran volver a ver, dejen aquí una captura de la llamada.</p>
              <div key={round} className="date-round-photos">
                <RoundPhoto label="Tu foto de la videollamada" source={photoSource(round, "mine", "call", mine?.callPhoto)} busy={busy}
                  save={(photo) => save({ action: "photo", slot: "call", photo }, photo ? "Foto de la videollamada guardada." : "Foto retirada.", round)} />
                <RoundPhoto label={partner ? "Foto de la llamada de " + partner : "Su foto de la videollamada"} source={photoSource(round, "other", "call", other?.callPhoto)} />
              </div>
            </section>
            <div className="date-stage-next"><button type="button" className="date-primary" disabled={busy} onClick={() => changeStage(null)}>Sacar otra tarjeta →</button></div>
          </div>}
        </>}
      </div>}
    </div>
  </main>;
}
