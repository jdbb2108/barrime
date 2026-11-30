"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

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
  replies: { id: string; own: boolean; body: string; created: string }[];
};
type View = "loading" | "signin" | "ready" | "error";
type Draft = { id?: string; kind: Kind; title: string; note: string; url: string; date: string };
const blank: Draft = { kind: "otro", title: "", note: "", url: "", date: "" };
const day = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Bogota" });

function labelFor(kind: Kind) {
  return kinds.find(([value]) => value === kind) ?? kinds[5];
}

function displayDate(value: string) {
  return day.format(new Date(value.length === 10 ? value + "T12:00:00Z" : value));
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
  const [entries, setEntries] = useState<Entry[]>([]);
  const [filter, setFilter] = useState<Kind | "todos">("todos");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reply, setReply] = useState<{ id: string; body: string } | null>(null);
  const [deleteId, setDeleteId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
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
      setView("ready");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No pudimos abrir la bitácora.");
      setView("error");
    }
  }
  useEffect(() => { void load(); }, []);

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

  function edit(entry: Entry) {
    setDraft({ id: entry.id, kind: entry.kind, title: entry.title, note: entry.note, url: entry.url, date: entry.date ?? "" });
    window.requestAnimationFrame(() => document.getElementById("bit-title")?.focus());
  }

  const pending = entries.filter((entry) => !entry.own && !entry.seen);
  const visible = (pendingOnly ? pending : entries).filter((entry) => filter === "todos" || entry.kind === filter);

  return <main className="bit-site">
    <div className="bit-shell">
      <header className="bit-top">
        <span className="bit-mark">Mari</span>
        <nav aria-label="Cuaderno de Mari">
          <Link href="/mari/nutricion">Nutrición</Link>
          <Link href="/mari/ejercicio">Ejercicio</Link>
          <Link href="/mari/bitacora" aria-current="page">Bitácora</Link>
        </nav>
      </header>
      <section className="bit-hero">
        <div><h1>Bitácora</h1><p>Un lugar para compartir lo que nos mueve y volver a lo que queremos recordar.</p></div>
        {view === "ready" && <button className="bit-primary" disabled={busy} onClick={() => {
          setDraft({ ...blank });
          window.requestAnimationFrame(() => document.getElementById("bit-title")?.focus());
        }}>Compartir algo <span aria-hidden="true">+</span></button>}
      </section>
      <div className="bit-status" role="status">{message}</div>
      {view === "loading" && <p>Cargando la bitácora…</p>}
      {view === "error" && <button className="bit-soft" onClick={() => { setMessage(""); setView("loading"); void load(); }}>Reintentar</button>}
      {view === "signin" && <form className="bit-panel bit-form" onSubmit={signIn}>
        <h2>Iniciar sesión</h2>
        <label>Correo <input name="email" type="email" autoComplete="username" required /></label>
        <label>Contraseña <input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="bit-primary" disabled={busy}>Entrar a la bitácora</button>
      </form>}
      {view === "ready" && <>
        {draft && <form className="bit-panel bit-form" onSubmit={async (event) => {
          event.preventDefault();
          if (await write({ ...draft, action: draft.id ? "edit" : "create", date: draft.date || null }, draft.id ? "Cambios guardados." : "Ya está en la bitácora.")) setDraft(null);
        }}>
          <h2>{draft.id ? "Editar entrada" : "Compartir algo"}</h2>
          <fieldset disabled={busy}>
            <div className="bit-grid">
              <label>Tipo <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}>{kinds.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label>Fecha del recuerdo <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
            </div>
            <label>Título <input id="bit-title" required maxLength={160} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <label>Enlace <input type="url" maxLength={2048} value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://" /></label>
            <label>{draft.kind === "carta" ? "Tu carta" : "Tu nota"} <textarea rows={draft.kind === "carta" ? 9 : 4} maxLength={10000} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>
            <div className="bit-actions"><button className="bit-primary">{draft.id ? "Guardar cambios" : "Compartir"}</button><button type="button" className="bit-soft" onClick={() => setDraft(null)}>Cancelar</button></div>
          </fieldset>
        </form>}
        <section className="bit-timeline" aria-labelledby="bit-history">
          <div className="bit-toolbar">
            <h2 id="bit-history">Nuestra historia</h2>
            <div className="bit-actions">
              <button className="bit-soft" aria-pressed={pendingOnly} onClick={() => setPendingOnly(!pendingOnly)}>Para descubrir ({pending.length})</button>
              <label className="bit-filter">Filtrar <select value={filter} onChange={(e) => setFilter(e.target.value as Kind | "todos")}><option value="todos">Todos</option>{kinds.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <button className="bit-soft" disabled={busy} onClick={async () => { setBusy(true); setMessage(""); await load(); setBusy(false); }}>Actualizar</button>
            </div>
          </div>
          {visible.length === 0 && <p className="bit-empty">{entries.length === 0 ? "Todavía no hay entradas. Comparte la primera." : "No hay entradas con estos filtros."}</p>}
          {visible.map((entry) => {
            const [, label, seenLabel] = labelFor(entry.kind);
            return <article className="bit-panel bit-entry" key={entry.id}>
              <div className="bit-meta"><span>{label}</span><time dateTime={entry.date ?? entry.created}>{displayDate(entry.date ?? entry.created)}</time><span>{entry.own ? "Tú" : "Para ti"}</span></div>
              <h3>{entry.title}</h3>
              {entry.note && <p className="bit-note">{entry.note}</p>}
              <ShareLink url={entry.url} />
              {entry.replies.length > 0 && <div className="bit-replies">
                <h4>Lo que nos dejó</h4>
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
                {entry.own && <><button className="bit-soft" disabled={busy} onClick={() => edit(entry)}>Editar</button><button className="bit-soft" disabled={busy} onClick={() => setDeleteId(entry.id)}>Borrar</button></>}
              </div>
              {deleteId === entry.id && <div className="bit-confirm">
                <p>¿Borrar esta entrada y sus respuestas?</p>
                <div className="bit-actions"><button className="bit-primary" disabled={busy} onClick={async () => { if (await write({ action: "delete", id: entry.id }, "Entrada borrada.")) setDeleteId(""); }}>Sí, borrar</button><button className="bit-soft" onClick={() => setDeleteId("")}>Cancelar</button></div>
              </div>}
            </article>;
          })}
        </section>
        <footer><button className="bit-soft" disabled={busy} onClick={() => void signOut()}>Cerrar sesión</button></footer>
      </>}
    </div>
  </main>;
}
