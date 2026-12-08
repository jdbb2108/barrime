"use client";

import { useId, useRef, useState } from "react";
import { preparePhoto } from "../preparePhoto";

type PhotoProps = {
  label: string;
  source: string | null;
  save?: (photo: string | null) => Promise<boolean>;
  busy?: boolean;
};

export default function RoundPhoto({ label, source, save, busy }: PhotoProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
    if (!save || busy || working) return;
    setWorking(true);
    setError("");
    setConfirm(false);
    try {
      const jpeg = await preparePhoto(file, 600_000);
      await save(jpeg);
    } catch (caught) {
      setError(caught instanceof Error && !(caught instanceof DOMException) ? caught.message : "Esta imagen no se pudo abrir. Prueba con una foto JPG, PNG o WebP.");
    } finally { setWorking(false); }
  }

  async function remove() {
    if (!save || busy || working) return;
    setWorking(true);
    try { if (await save(null)) setConfirm(false); }
    finally { setWorking(false); }
  }

  return <figure className="date-round-photo">
    <figcaption id={id}>{label}</figcaption>
    {source ? <a href={source} target="_blank" rel="noopener noreferrer" aria-label={"Ampliar " + label.toLowerCase()}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={source} alt={label} loading="lazy" decoding="async" />
    </a> : !save && <p>Todavía no hay foto aquí.</p>}
    {save && <div className="date-photo-actions" aria-labelledby={id}>
      <input ref={input} type="file" accept="image/*" hidden aria-label={"Seleccionar " + label.toLowerCase()} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void upload(file);
      }} />
      <button type="button" className="date-text" disabled={busy || working} onClick={() => input.current?.click()}>
        {working ? "Guardando…" : source ? "Cambiar foto" : "Subir foto"}
      </button>
      {source && !confirm && <button type="button" className="date-text" disabled={busy || working} onClick={() => setConfirm(true)}>Quitar foto</button>}
      {confirm && <>
        <span>¿Quitar la foto de esta ronda?</span>
        <button type="button" className="date-text" disabled={busy || working} onClick={() => void remove()}>Sí, quitar</button>
        <button type="button" className="date-text" disabled={working} onClick={() => setConfirm(false)}>Cancelar</button>
      </>}
    </div>}
    {error && <p role="alert">{error}</p>}
  </figure>;
}
