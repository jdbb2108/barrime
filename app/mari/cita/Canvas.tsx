"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

const palette = [["Ciruela", "#4a2645"], ["Rosa", "#bc5062"], ["Azul", "#356779"], ["Ocre", "#aa6529"], ["Verde", "#52733d"]];
const width = 900;
const height = 620;

export default function Drawing({ localKey, busy, share }: {
  localKey: string; busy: boolean; share: (drawing: string) => Promise<boolean>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const history = useRef<{ image: ImageData; dirty: boolean }[]>([]);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const [ink, setInk] = useState(palette[0][1]);
  const [thick, setThick] = useState(false);
  const [eraser, setEraser] = useState(false);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const [storageIssue, setStorageIssue] = useState(false);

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
    setUndoCount(history.current.length);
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
    context.lineWidth = eraser ? 30 : thick ? 9 : 4;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(pointer.current?.x ?? x - .01, pointer.current?.y ?? y);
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

  function undo() {
    const frame = history.current.pop();
    if (!frame) return;
    const context = canvas.current?.getContext("2d");
    context?.putImageData(frame.image, 0, 0);
    setDirty(frame.dirty);
    setUndoCount(history.current.length);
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
    const link = document.createElement("a");
    link.download = "dibujo-de-la-cita.png";
    link.href = canvas.current?.toDataURL("image/png") ?? "";
    link.click();
  }

  return <section className="date-paper date-board" aria-labelledby="date-board-title">
    <div className="date-board-head"><h2 id="date-board-title">Tu dibujo</h2><span>Usa el dedo o el mouse</span></div>
    <div className="date-tools" aria-label="Herramientas de dibujo">
      <div className="date-colors" role="group" aria-label="Colores">
        {palette.map(([name, color]) => <button key={color} type="button" style={{ background: color }} title={name}
          aria-label={name} aria-pressed={!eraser && ink === color} onClick={() => { setInk(color); setEraser(false); }} />)}
      </div>
      <button type="button" className="date-text" aria-pressed={thick} onClick={() => setThick(!thick)}>{thick ? "Trazo grueso" : "Trazo fino"}</button>
      <button type="button" className="date-text" aria-pressed={eraser} onClick={() => setEraser(!eraser)}>Borrador</button>
      <button type="button" className="date-text" disabled={!undoCount} onClick={undo}>Deshacer</button>
      <button type="button" className="date-text" disabled={!ready || !dirty} onClick={clear}>Limpiar</button>
    </div>
    <canvas ref={canvas} width={width} height={height} aria-label="Lienzo de dibujo"
      onPointerDown={(event) => stroke(event, true)} onPointerMove={(event) => stroke(event, false)}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} />
    <div className="date-board-foot">
      <small>{storageIssue ? "Este navegador no pudo guardar tu borrador." : "Tu borrador se guarda en este dispositivo."}</small>
      <button type="button" className="date-text" disabled={!dirty} onClick={download}>Descargar PNG</button>
      <button type="button" className="date-primary" disabled={busy || !dirty} onClick={() => {
        const image = canvas.current?.toDataURL("image/png").split(",")[1];
        if (image) void share(image);
      }}>Compartir dibujo</button>
    </div>
  </section>;
}
