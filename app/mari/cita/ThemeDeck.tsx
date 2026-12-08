"use client";

import { useRef, useState, type PointerEvent } from "react";
import { favorites, rounds, themes } from "./rounds";

const all = rounds.map((_, index) => index + 1);

export default function ThemeDeck({ current, open }: { current: number; open: (round: number) => void }) {
  const [filter, setFilter] = useState<"all" | "favorites" | number>("all");
  const [index, setIndex] = useState(current - 1);
  const [offset, setOffset] = useState(0);
  const gesture = useRef<{ id: number; x: number } | null>(null);
  const cards: readonly number[] = filter === "all" ? all : filter === "favorites" ? favorites : themes[filter].ids;
  const number = cards[index % cards.length];
  const [name, , prompt] = rounds[number - 1];
  const theme = themes.find(({ ids }) => ids.some((id) => id === number)) ?? themes[0];

  function next(delta = 1) {
    setIndex((position) => (position + cards.length + delta) % cards.length);
  }

  function finish(event: PointerEvent<HTMLElement>, cancelled = false) {
    if (gesture.current?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.current.x;
    gesture.current = null;
    setOffset(0);
    if (cancelled) return;
    if (dx > 65) open(number);
    if (dx < -65) next();
  }

  return <section className="date-deck" aria-labelledby="date-deck-title">
    <div className="date-deck-title">
      <div><h2 id="date-deck-title">¿De qué tenemos ganas hoy?</h2><p>¿Les provoca esta? Deslicen a la derecha para abrirla. A la izquierda, pasan a otra.</p></div>
      <label>Tipo de ronda<select value={filter} onChange={(event) => {
        const value = event.target.value;
        setFilter(value === "all" || value === "favorites" ? value : Number(value));
        setIndex(0);
      }}><option value="all">Todas · 40</option><option value="favorites">Las que más nos gustaron</option>
        {themes.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
      </select></label>
    </div>
    <div className="date-deck-stack">
      <article key={number} className="date-theme-card" data-tone={theme.tone} data-dragging={offset !== 0}
        style={{ transform: offset ? "translateX(" + offset + "px) rotate(" + offset / 22 + "deg)" : undefined }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          gesture.current = { id: event.pointerId, x: event.clientX };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (gesture.current?.id === event.pointerId) setOffset(Math.max(-145, Math.min(145, event.clientX - gesture.current.x)));
        }}
        onPointerUp={finish}
        onPointerCancel={(event) => finish(event, true)}
        onLostPointerCapture={(event) => finish(event, true)}>
        <span className="date-theme-symbol" aria-hidden="true">{theme.glyph}</span>
        <div aria-live="polite"><span className="date-theme-category">{theme.name} · {index % cards.length + 1} de {cards.length}</span>
          <h3>{name}</h3><p>{prompt}</p></div>
      </article>
    </div>
    <div className="date-deck-actions">
      <button className="date-text" type="button" onClick={() => next(-1)} aria-label="Tarjeta anterior">↶</button>
      <button className="date-text" type="button" onClick={() => next()}>← Otra tarjeta</button>
      <button className="date-primary" type="button" onClick={() => open(number)}>Jugar esta →</button>
    </div>
    <details className="date-all-rounds"><summary>Ver las 40 tarjetas</summary><label>Tarjeta<select value="" onChange={(event) => open(Number(event.target.value))}>
      <option value="" disabled>Elige una tarjeta</option>
      {rounds.map(([title], i) => <option key={title} value={i + 1}>{i + 1} · {title}</option>)}
    </select></label></details>
  </section>;
}
