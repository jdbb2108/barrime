"use client";

import Link from "next/link";
import MariNotifications from "../MariNotifications";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

const gestures = [
  { id: "pensamiento", label: "Pensé en ti", plural: "Pensamientos", icon: "✦" },
  { id: "beso", label: "Guardar un beso", plural: "Besos", icon: "♡" },
  { id: "abrazo", label: "Guardar un abrazo", plural: "Abrazos", icon: "∞" },
  { id: "carino", label: "Dejar un cariño", plural: "Cariños", icon: "❋" },
  { id: "afirmacion", label: "Dejar unas palabras", plural: "Palabras", icon: "“" },
] as const;
type Kind = typeof gestures[number]["id"];
type Gesture = { id: string; kind: Kind; note: string; createdAt: string; openedAt: string | null; receivedAt: string | null; own: boolean };
type Trip = { id: string; title: string; startedOn: string; closedAt: string | null; gestures: Gesture[] };
type View = "loading" | "signin" | "ready" | "error";
const receivedLabels: Record<Kind, string> = {
  pensamiento: "Pensó en ti",
  beso: "Te guardó un beso",
  abrazo: "Te guardó un abrazo",
  carino: "Te dejó un cariño",
  afirmacion: "Te escribió unas palabras",
};
const endpoint = "/api/mari/lejos";
const dateLabel = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });

function dateText(value: string) {
  return dateLabel.format(new Date(value.length === 10 ? value + "T12:00:00Z" : value));
}

function today() {
  const pieces = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Bogota" }).formatToParts(new Date());
  const part = (type: string) => pieces.find((piece) => piece.type === type)?.value ?? "";
  return [part("year"), part("month").padStart(2, "0"), part("day").padStart(2, "0")].join("-");
}

export default function Lejos() {
  const [view, setView] = useState<View>("loading");
  const [nickname, setNickname] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selected, setSelected] = useState("");
  const [addingTrip, setAddingTrip] = useState(false);
  const [writing, setWriting] = useState(false);
  const [thought, setThought] = useState<{ id: string; tripId: string } | null>(null);
  const [addingNote, setAddingNote] = useState(false);
  const [destination, setDestination] = useState("");
  const [note, setNote] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const working = useRef(false);

  const load = useCallback(async (initial = false) => {
    try {
      const result = await fetch(endpoint, { cache: "no-store" });
      if (result.status === 401) {
        setTrips([]);
        setView("signin");
        return false;
      }
      const data = await result.json();
      if (!result.ok || !Array.isArray(data.trips)) throw new Error(data.error || "No pudimos abrir el registro.");
      setTrips(data.trips);
      setNickname(data.nickname ?? "");
      setView("ready");
      setError("");
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos actualizar el registro.");
      if (initial) setView("error");
      return false;
    }
  }, []);

  useEffect(() => {
    void load(true);
    const onFocus = () => { if (!working.current) void load(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  useEffect(() => {
    if (!destination) return;
    const target = document.getElementById(destination);
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    setDestination("");
  }, [destination]);

  async function refresh() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try { if (await load()) setStatus("Registro actualizado."); }
    finally { working.current = false; setBusy(false); }
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working.current) return;
    const form = new FormData(event.currentTarget);
    working.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/mari/session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (!result.ok) throw new Error((await result.json()).error || "No pudimos iniciar sesión.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos iniciar sesión.");
    } finally { working.current = false; setBusy(false); }
  }

  async function save(payload: Record<string, unknown>, message: string) {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const result = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await result.json();
      if (result.status === 401) {
        setView("signin");
        setTrips([]);
        throw new Error("Vuelve a iniciar sesión para guardar el gesto.");
      }
      if (!result.ok) throw new Error(data.error || "No pudimos guardar el cambio.");
      setStatus(message);
      await load();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No pudimos guardar el cambio.");
      return false;
    } finally { working.current = false; setBusy(false); }
  }

  const trip = trips.find(({ id }) => id === selected) ?? trips.find(({ closedAt }) => !closedAt) ?? trips[0];

  const incoming = trips.flatMap((item) => item.gestures.filter((gesture) => !gesture.own).map((gesture) => ({ trip: item, gesture })))
    .sort((a, b) => Date.parse(b.gesture.createdAt) - Date.parse(a.gesture.createdAt));
  const unopened = incoming.filter(({ gesture }) => !gesture.openedAt && !gesture.receivedAt);
  const featured = unopened[0] ?? incoming[0];

  function selectTrip(id: string) {
    setSelected(id);
    setConfirmClose(false);
    setWriting(false);
    setNote("");
    setAddingNote(false);
  }

  async function openGesture(item: Trip, gesture: Gesture) {
    if (!gesture.openedAt && !gesture.receivedAt && !await save({ action: "open", id: gesture.id }, "")) return;
    selectTrip(item.id);
    setDestination("gesture-" + gesture.id);
  }

  async function createTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const id = crypto.randomUUID();
    if (await save({ action: "create", id, title: values.get("title"), date: values.get("date") }, "Viaje abierto.")) {
      selectTrip(id);
      setAddingTrip(false);
    }
  }

  async function send(kind: Kind, words = "") {
    if (!trip || trip.closedAt) return;
    const id = crypto.randomUUID();
    if (await save({ action: "send", id, trip: trip.id, kind, note: words }, "Guardado para cuando se vean.")) {
      setThought(kind === "pensamiento" ? { id, tripId: trip.id } : null);
      setAddingNote(false);
      if (kind === "afirmacion") { setWriting(false); setNote(""); }
    }
  }

  return <main className="lejos-site">
    <div className="lejos-shell">
      <header className="lejos-header">
        <span>✦ Mari</span>
        <nav aria-label="Cuaderno de Mari">
          <Link href="/mari/bitacora">Bitácora</Link><Link href="/mari/nutricion">Nutrición</Link><Link href="/mari/ejercicio">Ejercicio</Link>
          <Link href="/mari/lejos" aria-current="page">Lejos</Link>
          <Link href="/mari/cita">La cita</Link>
        </nav>
      </header>
      <section className="lejos-hero" aria-labelledby="lejos-title">
        <div><h1 id="lejos-title">Cuando estamos lejos</h1>
          <p>Te guardo un beso, un abrazo o esas palabras que quiero darte cuando vuelva a verte.</p>
        </div>
        <div className="lejos-journey" aria-hidden="true"><span>✦</span><i /><span>♡</span></div>
      </section>
      <p className="lejos-status" role="status">{status}</p>
      {error && <p className="lejos-error" role="alert">{error}</p>}
      {view === "loading" && <p>Cargando sus viajes…</p>}
      {view === "error" && <button className="lejos-soft" onClick={() => void load(true)}>Reintentar</button>}
      {view === "signin" && <form className="lejos-card lejos-form" onSubmit={signIn}>
        <h2>Entra con tu cuenta de Mari</h2>
        <label>Correo <input name="email" type="email" autoComplete="username" required /></label>
        <label>Contraseña <input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="lejos-primary" disabled={busy}>Entrar</button>
      </form>}
      {view === "ready" && <>
        <section className="lejos-letter" aria-labelledby="lejos-letter-title">
          <span className="lejos-letter-mark" aria-hidden="true">{featured?.gesture.note ? "✉" : "♡"}</span>
          <div>
            <h2 id="lejos-letter-title">{nickname ? "Hola, " + nickname : "Qué bonito que estés aquí"} <span aria-hidden="true">♡</span></h2>
            {featured
              ? <><p>{unopened.length ? unopened.length === 1 ? "Hay un gesto nuevo para ti" : "Hay " + unopened.length + " gestos nuevos para ti" : "Un gesto para volver a leer"} · {featured.trip.title}</p>
                <strong>{receivedLabels[featured.gesture.kind]}</strong></>
              : <p>Lo que se dejen mientras están lejos los esperará aquí.</p>}
          </div>
          {featured && <button className="lejos-primary" disabled={busy} onClick={() => void openGesture(featured.trip, featured.gesture)}>
            {unopened.length ? featured.gesture.note ? "Abrir sobre" : "Abrir gesto" : "Volver al gesto"}
          </button>}
        </section>
        <div className="lejos-toolbar">
          <h2>Sus viajes</h2>
          <div className="lejos-actions">
            <button className="lejos-soft" disabled={busy} onClick={() => void refresh()}>Actualizar</button>
            <button className="lejos-primary" disabled={busy || addingTrip} onClick={() => setAddingTrip(true)}>+ Nuevo viaje</button>
          </div>
        </div>
        <MariNotifications />
        {addingTrip && <form className="lejos-card lejos-form" onSubmit={createTrip}>
          <h3>Nuevo viaje</h3>
          <label>Nombre o destino <input name="title" placeholder="Ej. Cartagena" maxLength={96} required /></label>
          <label>Fecha de inicio <input name="date" type="date" defaultValue={today()} required /></label>
          <div className="lejos-actions"><button className="lejos-primary" disabled={busy}>Abrir viaje</button>
            <button type="button" className="lejos-soft" disabled={busy} onClick={() => setAddingTrip(false)}>Cancelar</button></div>
        </form>}
        {!trip && !addingTrip && <div className="lejos-card lejos-empty">Abran su primer viaje para empezar a guardar lo que se quieren dar al volver.</div>}
        {trip && <div className="lejos-layout">
          <aside className="lejos-card lejos-trips" aria-label="Historial por viaje">
            {trips.map((item) => <button type="button" key={item.id} aria-pressed={item.id === trip.id} disabled={busy}
              onClick={() => selectTrip(item.id)}>
              <strong>{item.title}</strong><small>{dateText(item.startedOn)} · {item.closedAt ? "Ya se vieron" : "En curso"}</small>
            </button>)}
          </aside>
          <div className="lejos-stack">
            <section className="lejos-card lejos-trip" aria-labelledby="lejos-trip-title">
              <div className="lejos-trip-top">
                <div><p>{dateText(trip.startedOn)}{trip.closedAt && " · Reencuentro " + dateText(trip.closedAt)}</p><h2 id="lejos-trip-title">{trip.title}</h2></div>
                {!trip.closedAt && !confirmClose && <button className="lejos-soft" disabled={busy} onClick={() => setConfirmClose(true)}>Ya nos vimos</button>}
              </div>
              {confirmClose && !trip.closedAt && <div className="lejos-close">
                <p>¿Cerrar este viaje? Después podrán marcar los gestos que ya se dieron.</p>
                <div className="lejos-actions">
                  <button className="lejos-primary" disabled={busy} onClick={async () => {
                    if (await save({ action: "close", id: trip.id }, "Su postal del reencuentro ya está lista.")) { setConfirmClose(false); setWriting(false); }
                  }}>Guardar reencuentro</button>
                  <button className="lejos-soft" disabled={busy} onClick={() => setConfirmClose(false)}>Seguir anotando</button>
                </div>
              </div>}

            </section>
            {!trip.closedAt && <section className="lejos-card">
              <h3>Déjale algo para cuando se vean</h3>
              <div className="lejos-gestures">
                {gestures.map((gesture) => <button key={gesture.id} className="lejos-gesture" disabled={busy} onClick={() => {
                  if (gesture.id === "afirmacion") { setWriting(true); setAddingNote(false); setNote(""); }
                  else void send(gesture.id);
                }}><span aria-hidden="true">{gesture.icon}</span>{gesture.label}</button>)}
              </div>
              {thought?.tripId === trip.id && !writing && <div className="lejos-followup">
                {addingNote ? <form className="lejos-form lejos-note" onSubmit={async (event) => {
                  event.preventDefault();
                  if (note.trim() && await save({ action: "annotate", id: thought.id, note: note.trim() }, "Guardamos ese pedacito del día.")) {
                    setThought(null);
                    setAddingNote(false);
                    setNote("");
                  }
                }}>
                  <label>¿Qué te hizo pensar en mí? <textarea autoFocus rows={3} required maxLength={280} value={note} onChange={(event) => setNote(event.target.value)} /></label>
                  <div className="lejos-actions">
                    <button className="lejos-primary" disabled={busy || !note.trim()}>Guardar detalle</button>
                    <button type="button" className="lejos-soft" onClick={() => { setAddingNote(false); setNote(""); }}>Ahora no</button>
                  </div>
                </form> : <button className="lejos-soft" onClick={() => setAddingNote(true)}>¿Qué te hizo pensar en mí?</button>}
              </div>}
              {writing && <form className="lejos-form lejos-note" onSubmit={(event) => { event.preventDefault(); if (note.trim()) void send("afirmacion", note.trim()); }}>
                <label>Lo que quiero decirte <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={280} required /></label>
                <div className="lejos-actions">
                  <button className="lejos-primary" disabled={busy || !note.trim()}>Guardar palabras</button>
                  <button type="button" className="lejos-soft" disabled={busy} onClick={() => { setNote(""); setWriting(false); }}>Cancelar</button>
                </div>
              </form>}
            </section>}
            <details className="lejos-card lejos-totals">
              <summary>{trip.closedAt ? "Gestos que faltan por dar" : "Ver cuántos gestos se han guardado"}</summary>
              <table className="lejos-counts" aria-label="Gestos por dar y por recibir">
                <thead><tr><th scope="col">Gesto</th><th scope="col">Por dar</th><th scope="col">Por recibir</th></tr></thead>
                <tbody>{gestures.map((kind) => {
                  const pending = trip.gestures.filter((gesture) => gesture.kind === kind.id && !gesture.receivedAt);
                  return <tr key={kind.id}><th scope="row">{kind.plural}</th><td>{pending.filter((gesture) => gesture.own).length}</td><td>{pending.filter((gesture) => !gesture.own).length}</td></tr>;
                })}</tbody>
              </table>
            </details>
            <section className={trip.closedAt ? "lejos-card lejos-log lejos-postcard" : "lejos-card lejos-log"}>
              <h3>{trip.closedAt ? "Postal del reencuentro" : "Lo que se dejaron"}</h3>
              {trip.closedAt && <p>{trip.title} · {dateText(trip.startedOn)} al {dateText(trip.closedAt)} · {trip.gestures.length} {trip.gestures.length === 1 ? "gesto" : "gestos"}</p>}
              {!trip.gestures.length && <p>Todavía no hay gestos en este viaje.</p>}
              <ol>{trip.gestures.map((gesture) => {
                const kind = gestures.find(({ id }) => id === gesture.kind);
                const sealed = !gesture.own && !gesture.openedAt && !gesture.receivedAt && !!gesture.note;
                return <li key={gesture.id} id={"gesture-" + gesture.id} tabIndex={-1}>
                  <span className="lejos-log-icon" aria-hidden="true">{kind?.icon}</span>
                  <div><strong>{gesture.own ? kind?.label : receivedLabels[gesture.kind]}</strong><small>{gesture.own ? "De ti" : "Para ti"} · {dateText(gesture.createdAt)}{gesture.receivedAt ? " · Ya entregado" : ""}</small>
                  {sealed ? <button className="lejos-soft lejos-open-note" disabled={busy} onClick={() => void openGesture(trip, gesture)}>Abrir sobre</button>
                    : gesture.note && <p>{gesture.note}</p>}</div>
                  {trip.closedAt && !gesture.own && !gesture.receivedAt && <button className="lejos-soft" disabled={busy} onClick={() => void save({ action: "receive", id: gesture.id }, "Gesto marcado como recibido.")}>Ya lo recibí</button>}
                </li>;
              })}</ol>
            </section>
          </div>
        </div>}
      </>}
    </div>
  </main>;
}
