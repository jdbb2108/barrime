"use client";

import Image from "next/image";
import Link from "next/link";
import MariNotifications from "../MariNotifications";
import baliAmanecer from "./bali-amanecer.png";
import { useCallback, useEffect, useState, type FormEvent } from "react";

const kinds = [
  ["cancion", "Canción", "Ya la escuché"],
  ["podcast", "Podcast", "Ya lo escuché"],
  ["libro", "Libro", "Ya lo leí"],
  ["carta", "Carta", "Ya la leí"],
  ["recuerdo", "Recuerdo", "Ya lo vi"],
  ["otro", "Otro", "Ya lo vi"],
] as const;
type Kind = typeof kinds[number][0];
type Entry = {
  id: string; kind: Kind; title: string; note: string; url: string; date: string | null;
  created: string; seen: boolean; own: boolean;
  photo?: string | null;
  replies: { id: string; own: boolean; body: string; created: string }[];
};
type View = "loading" | "signin" | "ready" | "error";
type Draft = { id?: string; kind: Kind; title: string; note: string; url: string; date: string; photo?: string | null; savedPhoto?: string };
const blank: Draft = { kind: "otro", title: "", note: "", url: "", date: "" };
const day = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });
const month = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "America/Bogota" });
const monthKey = new Intl.DateTimeFormat("en-CA", { month: "2-digit", year: "numeric", timeZone: "America/Bogota" });
const symbols: Record<Kind, string> = { cancion: "♫", podcast: "◉", libro: "▤", carta: "✉", recuerdo: "✦", otro: "◇" };

function dateValue(value: string) {
  return new Date(value.length === 10 ? value + "T12:00:00Z" : value);
}

function searchable(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();
}

function groupByMonth(entries: Entry[]) {
  const byKey = new Map<string, { key: string; label: string; entries: Entry[] }>();
  for (const entry of entries) {
    const date = dateValue(entry.date ?? entry.created);
    const parts = monthKey.formatToParts(date);
    const key = parts.find((part) => part.type === "year")?.value + "-" + parts.find((part) => part.type === "month")?.value;
    const group = byKey.get(key) ?? { key, label: month.format(date), entries: [] };
    group.entries.push(entry);
    byKey.set(key, group);
  }
  return Array.from(byKey.values());
}

function photoUrl(id: string, version: string) {
  return "/api/mari/bitacora?photo=" + encodeURIComponent(id) + "&v=" + encodeURIComponent(version);
}

async function preparePhoto(file: File) {
  if (!file.type.startsWith("image/") || file.size > 20_000_000) {
    throw new Error("Elige una imagen de hasta 20 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const source = new window.Image();
    source.src = url;
    await source.decode();
    const scale = Math.min(1, 1400 / Math.max(source.naturalWidth, source.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("No pudimos preparar la foto.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.66, 0.48]) {
      const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (data?.startsWith("/9j/") && data.length <= 800_000) return data;
    }
    throw new Error("La foto es demasiado pesada. Prueba con una más pequeña.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function labelFor(kind: Kind) {
  return kinds.find(([value]) => value === kind) ?? kinds[5];
}

function displayDate(value: string) {
  return day.format(dateValue(value));
}

function ShareLink({ url }: { url: string }) {
  if (!url) return null;
  try {
    const link = new URL(url);
    if (!["http:", "https:"].includes(link.protocol)) return null;
    return <a className="bit-link" href={link.href} target="_blank" rel="noopener noreferrer">Abrir enlace ↗ <small>{link.hostname.replace(/^www\./, "")}</small></a>;
  } catch { return null; }
}

export default function Bitacora() {
  const [view, setView] = useState<View>("loading");
  const [nickname, setNickname] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [filter, setFilter] = useState<Kind | "todos">("todos");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [destination, setDestination] = useState("");
  const [expandedEntry, setExpandedEntry] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reply, setReply] = useState<{ id: string; body: string } | null>(null);
  const [deleteId, setDeleteId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const load = useCallback(async (background = false) => {
    try {
      const result = await fetch("/api/mari/bitacora", { cache: "no-store" });
      const body = await result.json();
      if (result.status === 401) {
        setEntries([]);
        setView("signin");
        return;
      }
      if (!result.ok || !Array.isArray(body.entries)) throw new Error(body.error || "No pudimos abrir la bitácora.");
      setEntries(body.entries);
      setNickname(body.nickname ?? "");
      setView("ready");
    } catch (error) {
      if (background) return;
      setMessage(error instanceof Error ? error.message : "No pudimos abrir la bitácora.");
      setView("error");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (view !== "ready" || busy) return;
    const onFocus = () => { void load(true); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [busy, load, view]);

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
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos iniciar sesión.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    try {
      const result = await fetch("/api/mari/session", { method: "DELETE" });
      if (!result.ok) throw new Error();
      setEntries([]);
      setSearch("");
      setFilter("todos");
      setPendingOnly(false);
      setExpandedEntry("");
      setDraft(null);
      setReply(null);
      setDeleteId("");
      setMessage("");
      setView("signin");
    } catch { setMessage("No pudimos cerrar sesión. Intenta de nuevo."); }
    finally { setBusy(false); }
  }

  async function write(data: Record<string, unknown>, success: string) {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    try {
      const result = await fetch("/api/mari/bitacora", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      if (result.status === 401) {
        setEntries([]);
        setView("signin");
        setMessage("Vuelve a iniciar sesión para guardar tus cambios.");
        return false;
      }
      if (!result.ok) throw new Error((await result.json()).error);
      setMessage(success);
      await load();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos guardar el cambio.");
      return false;
    } finally { setBusy(false); }
  }

  async function attachPhoto(file: File) {
    setPreparingPhoto(true);
    setPhotoError("");
    try {
      const photo = await preparePhoto(file);
      setDraft((current) => current?.kind === "recuerdo" ? { ...current, photo } : current);
    } catch (error) {
      setPhotoError(error instanceof Error && !(error instanceof DOMException) ? error.message : "No pudimos abrir la imagen. Prueba con JPG, PNG o WebP.");
    } finally {
      setPreparingPhoto(false);
    }
  }

  function edit(entry: Entry) {
    setPhotoError("");
    setDraft({ id: entry.id, kind: entry.kind, title: entry.title, note: entry.note, url: entry.url, date: entry.date ?? "", savedPhoto: entry.photo ?? undefined });
    window.requestAnimationFrame(() => document.getElementById("bit-title")?.focus());
  }

  function compose(kind: Kind = "otro") {
    setPhotoError("");
    setDraft({ ...blank, kind });
    window.requestAnimationFrame(() => document.getElementById("bit-title")?.focus());
  }

  useEffect(() => {
    if (!destination) return;
    const target = document.getElementById(destination);
    if (target) {
      target.focus({ preventScroll: true });
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
    }
    setDestination("");
  }, [destination]);

  const pending = entries.filter((entry) => !entry.own && !entry.seen);
  const query = searchable(search);
  const visible = (pendingOnly ? pending : entries).filter((entry) =>
    (filter === "todos" || entry.kind === filter) &&
    (!query || searchable([entry.title, entry.note, labelFor(entry.kind)[1], ...entry.replies.map((item) => item.body)].join(" ")).includes(query)),
  );
  const groups = groupByMonth(visible);
  const forYou = [...entries].filter((entry) => !entry.own).sort((a, b) => Date.parse(b.created) - Date.parse(a.created));
  const next = forYou.find((entry) => !entry.seen) ?? forYou[0];
  const previewUrl = draft?.photo ? "data:image/jpeg;base64," + draft.photo
    : draft?.photo === undefined && draft?.id && draft.savedPhoto ? photoUrl(draft.id, draft.savedPhoto) : "";

  function openNext(entry: Entry) {
    setSearch("");
    setFilter("todos");
    setPendingOnly(false);
    setExpandedEntry(entry.id);
    setDestination("bit-entry-" + entry.id);
  }

  return <main className="bit-site">
    <div className="bit-shell">
      <section className="bit-hero" aria-labelledby="bit-hero-title">
        <Image className="bit-hero-image" src={baliAmanecer} alt="" fill priority sizes="(max-width: 80rem) 100vw, 76rem" />
        <header className="bit-top">
          <span className="bit-mark"><span aria-hidden="true">✦</span> Mari</span>
          <nav aria-label="Cuaderno de Mari">
            <Link href="/mari/nutricion">Nutrición</Link>
            <Link href="/mari/ejercicio">Ejercicio</Link>
            <Link href="/mari/bitacora" aria-current="page">Bitácora</Link>
            <Link href="/mari/lejos">Lejos</Link>
          <Link href="/mari/cita">La cita</Link>
          </nav>
        </header>
        <div className="bit-hero-content">
          <h1 id="bit-hero-title">Bitácora<span aria-hidden="true">✦</span></h1>
          <div className="bit-hero-intro">
            <p className="bit-hero-line">Creamos camino juntos.</p>
            <p>Un espacio para volver a ti, compartir lo que te da luz y cuidar lo que vamos creando.</p>
            <div className="bit-hero-actions">
              {view === "ready" && <>
                <button className="bit-primary" disabled={busy || !!draft} onClick={() => compose()}>Compartir algo <span aria-hidden="true">↗</span></button>
                <button className="bit-hero-path" onClick={() => setDestination("bit-history")}>Nuestro camino <span aria-hidden="true">↓</span></button>
              </>}
              {view === "signin" && <button className="bit-primary" onClick={() => setDestination("bit-signin")}>Entrar <span aria-hidden="true">↓</span></button>}
            </div>
          </div>
        </div>
      </section>
      <div className="bit-status" role="status">{message}</div>
      {view === "loading" && <p className="bit-state">Cargando la bitácora…</p>}
      {view === "error" && <button className="bit-soft bit-state" onClick={() => { setMessage(""); setView("loading"); void load(); }}>Reintentar</button>}
      {view === "signin" && <form className="bit-panel bit-form bit-signin" onSubmit={signIn}>
        <h2 id="bit-signin" tabIndex={-1}>Iniciar sesión</h2>
        <p>Tu cuenta de Mari también abre este espacio.</p>
        <label>Correo <input name="email" type="email" autoComplete="username" required /></label>
        <label>Contraseña <input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="bit-primary" disabled={busy}>Entrar a la bitácora</button>
      </form>}
      {view === "ready" && <>
        <section className="bit-next bit-welcome" aria-labelledby="bit-next-title">
          {next?.photo ? <div className="bit-welcome-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(next.id, next.photo)} alt="" decoding="async" />
          </div> : <span className="bit-next-icon" aria-hidden="true">{next ? symbols[next.kind] : "♡"}</span>}
          <div>
            <h2 id="bit-next-title">{nickname ? "Hola, " + nickname : "Qué bonito que estés aquí"} <span aria-hidden="true">♡</span></h2>
            <p>{next ? pending.length ? pending.length === 1 ? "Hay algo nuevo para ti" : pending.length + " cosas nuevas para ti" : "Algo bonito para volver a ver" : "Una canción, una carta o una foto pueden guardar un pedacito del día."}</p>
            {next && <strong>{next.title}</strong>}
          </div>
          {next && <button className="bit-primary" onClick={() => openNext(next)}>{next.kind === "recuerdo" ? "Abrir recuerdo" : next.kind === "carta" ? "Abrir carta" : "Abrir entrada"} <span aria-hidden="true">↘</span></button>}
        </section>
        <MariNotifications />
        {draft && <form className="bit-panel bit-form bit-compose" onSubmit={async (event) => {
          event.preventDefault();
          if (preparingPhoto) return;
          if (await write({ ...draft, action: draft.id ? "edit" : "create", date: draft.date || null }, draft.id ? "Cambios guardados." : "Ya está en la bitácora.")) {
            setDraft(null);
            setSearch("");
            setFilter("todos");
            setPendingOnly(false);
            setDestination("bit-history");
          }
        }}>
          <h2>{draft.id ? "Editar entrada" : "Compartir algo"}</h2>
          <fieldset disabled={busy || preparingPhoto}>
            <fieldset className="bit-types">
              <legend>Tipo de entrada</legend>
              <div className="bit-chips">
                {kinds.map(([id, label]) => <label className="bit-type" key={id}>
                  <input type="radio" name="kind" value={id} checked={draft.kind === id} onChange={() => { setPhotoError(""); setDraft({ ...draft, kind: id }); }} />
                  <span><b aria-hidden="true">{symbols[id]}</b> {label}</span>
                </label>)}
              </div>
            </fieldset>
            <label>Título <input id="bit-title" required maxLength={160} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <div className="bit-grid">
              <label>Enlace (opcional) <input type="url" maxLength={2048} value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://" /></label>
              <label>Fecha del recuerdo (opcional) <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
            </div>
            <label>{draft.kind === "carta" ? "Tu carta" : "Tu nota"} <textarea rows={draft.kind === "carta" ? 9 : 4} maxLength={10000} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>
            {draft.kind === "recuerdo" && <div className="bit-photo-picker">
              <label>Foto del recuerdo (opcional)
                <input type="file" accept="image/*" onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void attachPhoto(file);
                }} />
              </label>
              {preparingPhoto && <p role="status">Preparando la foto…</p>}
              {photoError && <p role="alert">{photoError}</p>}
              {previewUrl && <div className="bit-photo-preview">
                {/* The preview can be a local data URL or a private authenticated image. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="Vista previa de la foto del recuerdo" />
                <button type="button" className="bit-soft" onClick={() => { setPhotoError(""); setDraft({ ...draft, photo: null }); }}>Quitar foto</button>
              </div>}
            </div>}
            <div className="bit-actions"><button className="bit-primary">{draft.id ? "Guardar cambios" : "Compartir"}</button><button type="button" className="bit-soft" onClick={() => setDraft(null)}>Cancelar</button></div>
          </fieldset>
        </form>}
        <section className="bit-timeline" aria-labelledby="bit-history">
          <div className="bit-toolbar">
            <h2 id="bit-history" tabIndex={-1}>Nuestro camino</h2>
            <button className="bit-soft" disabled={busy} onClick={async () => { setBusy(true); setMessage(""); await load(); setBusy(false); }}>Actualizar</button>
          </div>
          <div className="bit-route-layout">
            <aside className="bit-controls" aria-label="Explorar el camino">
              <div className="bit-segment" role="group" aria-label="Entradas visibles">
                <button type="button" aria-pressed={!pendingOnly} onClick={() => setPendingOnly(false)}>Todas</button>
                <button type="button" aria-pressed={pendingOnly} onClick={() => setPendingOnly(true)}>Para descubrir <span>{pending.length}</span></button>
              </div>
              <label>Buscar en el camino<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Una canción, un recuerdo…" /></label>
              <label>Tipo<select value={filter} onChange={(e) => setFilter(e.target.value as Kind | "todos")}><option value="todos">Todos los tipos</option>{kinds.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              {groups.length > 1 && <label>Saltar a un mes <select value="" onChange={(e) => setDestination(e.target.value)}>
                <option value="" disabled>Elige un mes</option>
                {groups.map((group) => <option key={group.key} value={"bit-month-" + group.key}>{group.label}</option>)}
              </select></label>}
            </aside>
            <div className="bit-route">
              {visible.length === 0 && <div className="bit-empty">
                <h3>{entries.length === 0 ? "Aquí empieza el camino" : pendingOnly && !pending.length ? "Estás al día" : "No encontramos entradas"}</h3>
                <p>{entries.length === 0 ? "Deja una canción, una carta o algo que quieras recordar." : pendingOnly && !pending.length ? "Lo que ya descubriste sigue en Todas." : "Prueba con otra búsqueda o tipo."}</p>
                {entries.length === 0 ? <button className="bit-primary" disabled={!!draft || busy} onClick={() => compose()}>Compartir la primera</button>
                  : <button className="bit-soft" onClick={() => { setSearch(""); setFilter("todos"); setPendingOnly(false); }}>Ver todo el camino</button>}
              </div>}
              {groups.map((group) => <section className="bit-month" key={group.key} aria-labelledby={"bit-month-" + group.key}>
                <h3 className="bit-month-title" tabIndex={-1} id={"bit-month-" + group.key}>{group.label}</h3>
                <ol>
                  {group.entries.map((entry) => {
                    const [, label, seenLabel] = labelFor(entry.kind);
                    const expanded = expandedEntry === entry.id;
                    const preview = entry.note.split("\n").slice(0, 4).join("\n").slice(0, 300).trimEnd();
                    const longNote = preview !== entry.note.trimEnd();
                    const newForYou = !entry.own && !entry.seen;
                    return <li className="bit-stop" key={entry.id}>
                      <span className="bit-stop-icon" data-kind={entry.kind} aria-hidden="true">{symbols[entry.kind]}</span>
                      <article id={"bit-entry-" + entry.id} tabIndex={-1} data-kind={entry.kind} data-pending={newForYou} className="bit-panel bit-entry">
                        <div className="bit-meta"><span>{label}</span><time dateTime={entry.date ?? entry.created}>{displayDate(entry.date ?? entry.created)}</time><span>{entry.own ? "Lo compartiste tú" : newForYou ? "Por descubrir" : "Compartido contigo"}</span></div>
                        <h4>{entry.title}</h4>
                        {entry.note && <p id={"bit-note-" + entry.id} className="bit-note">{longNote && !expanded ? preview + "…" : entry.note}</p>}
                        {longNote && <button className="bit-text-button" aria-expanded={expanded} aria-controls={"bit-note-" + entry.id} onClick={() => setExpandedEntry(expanded ? "" : entry.id)}>
                          {expanded ? "Ver menos" : entry.kind === "carta" ? "Leer la carta" : "Leer la nota completa"}
                        </button>}
                        {entry.photo && <a className="bit-memory-photo" href={photoUrl(entry.id, entry.photo)} target="_blank" rel="noopener" aria-label={"Abrir foto de " + entry.title}>
                          {/* The browser must send Mari’s session cookie when fetching the photo. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={photoUrl(entry.id, entry.photo)} alt={"Foto del recuerdo: " + entry.title} loading="lazy" decoding="async" />
                        </a>}
                        <ShareLink url={entry.url} />
                        {entry.replies.length > 0 && <div className="bit-replies">
                          <h5>Lo que nos dejó</h5>
                          {entry.replies.map((item) => <div key={item.id}><strong>{item.own ? "Tú" : "Tu compañero de bitácora"}</strong><p className="bit-note">{item.body}</p></div>)}
                        </div>}
                        {reply?.id === entry.id && <form className="bit-form" onSubmit={async (event) => {
                          event.preventDefault();
                          if (await write({ action: "reply", id: entry.id, body: reply.body }, "Respuesta guardada.")) setReply(null);
                        }}>
                          <label>Tu respuesta <textarea rows={3} value={reply.body} required maxLength={1400} onChange={(e) => setReply({ id: entry.id, body: e.target.value })} /></label>
                          <div className="bit-actions"><button className="bit-primary" disabled={busy}>Guardar respuesta</button><button type="button" className="bit-soft" onClick={() => setReply(null)}>Cancelar</button></div>
                        </form>}
                        <div className="bit-actions bit-entry-actions">
                          {!entry.own && <button className="bit-soft" disabled={busy} aria-pressed={entry.seen} onClick={() => void write({ action: "seen", id: entry.id, seen: !entry.seen }, entry.seen ? "Quedó pendiente." : "Marcada como descubierta.")}>{entry.seen ? "Marcar como pendiente" : seenLabel}</button>}
                          {reply?.id !== entry.id && <button className="bit-soft" disabled={busy} onClick={() => setReply({ id: entry.id, body: "" })}>Responder</button>}
                          {entry.own && <><button className="bit-soft" disabled={busy || !!draft} onClick={() => edit(entry)}>Editar</button><button className="bit-soft" disabled={busy} onClick={() => setDeleteId(entry.id)}>Borrar</button></>}
                        </div>
                        {deleteId === entry.id && <div className="bit-confirm">
                          <p>¿Borrar esta entrada y sus respuestas?</p>
                          <div className="bit-actions"><button className="bit-primary" disabled={busy} onClick={async () => { if (await write({ action: "delete", id: entry.id }, "Entrada borrada.")) setDeleteId(""); }}>Sí, borrar</button><button className="bit-soft" onClick={() => setDeleteId("")}>Cancelar</button></div>
                        </div>}
                      </article>
                    </li>;
                  })}
                </ol>
              </section>)}
            </div>
          </div>
        </section>
        <footer><button className="bit-soft" disabled={busy} onClick={() => void signOut()}>Cerrar sesión</button></footer>
      </>}
    </div>
  </main>;
}
