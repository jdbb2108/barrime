"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

const palette = [["Ciruela", "#4a2645"], ["Rosa", "#bc5062"], ["Azul", "#356779"], ["Ocre", "#aa6529"], ["Verde", "#52733d"], ["Carbón", "#25242b"], ["Violeta", "#7957b2"], ["Coral", "#d36d4d"]];
const width = 900;
const height = 780;
const pngName = "dibujo-de-la-cita.png";
type Frame = { image: ImageData; dirty: boolean };

export default function Drawing({ localKey, busy, share }: {
  localKey: string; busy: boolean; share: (drawing: string) => Promise<boolean>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const history = useRef<Frame[]>([]);
  const future = useRef<Frame[]>([]);
  const focusButton = useRef<HTMLButtonElement>(null);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const [ink, setInk] = useState(palette[0][1]);
  const [size, setSize] = useState(5);
  const [expanded, setExpanded] = useState(false);
  const [grid, setGrid] = useState(true);
  const [eraser, setEraser] = useState(false);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const [storageIssue, setStorageIssue] = useState(false);
  const [exported, setExported] = useState<{ url: string; file: File; canShare: boolean } | null>(null);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    if (!exported) return;
    return () => URL.revokeObjectURL(exported.url);
  }, [exported]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!context) return;
    let active = true;
    try {
      const previous = localStorage.getItem(localKey);
      if (previous) {
        const image = new Image();
        image.onload = () => {
          if (!active) return;
          context.drawImage(image, 0, 0);
          setDirty(true);
          setReady(true);
        };
        image.onerror = () => { if (active) setReady(true); };
        image.src = previous;
        return () => { active = false; };
      }
    } catch { setStorageIssue(true); }
    setReady(true);
  }, [localKey]);

  useEffect(() => {
    if (!expanded) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setExpanded(false); focusButton.current?.focus(); }
    };
    window.addEventListener("keydown", escape);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", escape); };
  }, [expanded]);

  function persist(hasInk = true) {
    const element = canvas.current;
    if (!element) return;
    try {
      if (hasInk) localStorage.setItem(localKey, element.toDataURL("image/png"));
      else localStorage.removeItem(localKey);
    }
    catch { setStorageIssue(true); }
  }

  function remember(context: CanvasRenderingContext2D) {
    history.current = [...history.current.slice(-11), { image: context.getImageData(0, 0, width, height), dirty }];
    future.current = [];
    setUndoCount(history.current.length);
    setRedoCount(0);
  }

  function stroke(event: PointerEvent<HTMLCanvasElement>, start: boolean) {
    const context = event.currentTarget.getContext("2d");
    if (!context || !ready || (start ? pointer.current !== null || event.button !== 0 : pointer.current?.id !== event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) * width / box.width;
    const y = (event.clientY - box.top) * height / box.height;
    if (start) {
      remember(context);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    context.globalCompositeOperation = eraser ? "destination-out" : "source-over";
    context.strokeStyle = ink;
    context.lineWidth = eraser ? Math.max(15, size * 3) : size;
    const points = start ? [] : event.nativeEvent.getCoalescedEvents?.() ?? [];
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(pointer.current?.x ?? x - .01, pointer.current?.y ?? y);
    for (const point of points) {
      context.lineTo((point.clientX - box.left) * width / box.width, (point.clientY - box.top) * height / box.height);
    }
    context.lineTo(x, y);
    context.stroke();
    pointer.current = { id: event.pointerId, x, y };
    setDirty(true);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    pointer.current = null;
    persist();
  }

  function restore(direction: "undo" | "redo") {
    if (pointer.current) return;
    const from = direction === "undo" ? history.current : future.current;
    const to = direction === "undo" ? future.current : history.current;
    const context = canvas.current?.getContext("2d");
    const frame = from.pop();
    if (!frame || !context) return;
    to.push({ image: context.getImageData(0, 0, width, height), dirty });
    context.putImageData(frame.image, 0, 0);
    setDirty(frame.dirty);
    setUndoCount(history.current.length);
    setRedoCount(future.current.length);
    persist(frame.dirty);
  }

  function clear() {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    remember(context);
    context.clearRect(0, 0, width, height);
    setDirty(false);
    persist(false);
  }

  function download() {
    const element = canvas.current;
    if (!element) return;
    setExportError("");
    try {
      // Encode within the tap so the browser can start a download immediately.
      const encoded = element.toDataURL("image/png").split(",")[1];
      if (!encoded) throw new Error("PNG unavailable");
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const file = new File([bytes], pngName, { type: "image/png" });
      const canShare = typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;
      const url = URL.createObjectURL(file);
      setExported({ url, file, canShare });
      const link = document.createElement("a");
      link.download = pngName;
      link.href = url;
      link.hidden = true;
      document.body.append(link);
      link.click();
      window.setTimeout(() => link.remove(), 1000);
    } catch {
      setExportError("No se pudo preparar el PNG. Intenta descargarlo de nuevo.");
    }
  }

  async function sharePng(file: File) {
    setExportError("");
    try { await navigator.share({ files: [file] }); }
    catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setExportError("No se pudo abrir el menú del celular. Usa «Abrir PNG» para ver y guardar la imagen.");
      }
    }
  }

  return <section className="date-paper date-board" data-expanded={expanded} aria-labelledby="date-board-title">
    <div className="date-board-head"><h2 id="date-board-title">Tu dibujo</h2>
      <button type="button" ref={focusButton} className="date-text" aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Volver al tamaño normal" : "Ampliar lienzo"}
      </button>
    </div>
    <div className="date-tools" aria-label="Herramientas de dibujo">
      <div className="date-colors" role="group" aria-label="Colores">
        {palette.map(([name, color]) => <button key={color} type="button" style={{ background: color }} title={name}
          aria-label={name} aria-pressed={!eraser && ink === color} onClick={() => { setInk(color); setEraser(false); }} />)}
      </div>
      <label className="date-brush">Grosor <input type="range" min={2} max={32} value={size} onChange={(event) => setSize(Number(event.target.value))} /></label>
      <div className="date-edit-tools">
        <button type="button" className="date-text" aria-pressed={eraser} onClick={() => setEraser(!eraser)}>Borrador</button>
        <button type="button" className="date-text" disabled={!undoCount} onClick={() => restore("undo")}>Deshacer</button>
        <button type="button" className="date-text" disabled={!redoCount} onClick={() => restore("redo")}>Rehacer</button>
        <button type="button" className="date-text" aria-pressed={grid} onClick={() => setGrid(!grid)}>Puntos guía</button>
        <button type="button" className="date-text" disabled={!ready || !dirty} onClick={clear}>Borrar todo</button>
      </div>
    </div>
    <div className="date-canvas-wrap"><canvas ref={canvas} width={width} height={height} aria-label="Lienzo de dibujo" data-grid={grid}
      onPointerDown={(event) => stroke(event, true)} onPointerMove={(event) => stroke(event, false)}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} /></div>
    <div className="date-board-foot">
      <small>{storageIssue ? "El borrador no se pudo guardar aquí. Puedes descargarlo o compartirlo." : "Tu borrador queda en este dispositivo. Compártelo cuando quieras mostrarlo."}</small>
      <button type="button" className="date-text" disabled={!dirty} onClick={download}>Descargar dibujo</button>
      <button type="button" className="date-primary" disabled={busy || !dirty} onClick={() => {
        const image = canvas.current?.toDataURL("image/png").split(",")[1];
        if (image) void share(image);
      }}>Compartir dibujo</button>
    </div>
    {exported && <div className="date-export" aria-label="Archivo del dibujo">
      <span>Si el archivo no se descargó, abre la imagen para guardarla.</span>
      <a className="date-text" href={exported.url} target="_blank" rel="noopener">Abrir PNG</a>
      {exported.canShare && <button type="button" className="date-text" onClick={() => void sharePng(exported.file)}>Compartir PNG</button>}
    </div>}
    {exportError && <p role="alert">{exportError}</p>}
  </section>;
}
