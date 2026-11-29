"use client";

import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { rituals } from "./rituals";

const storageKey = "matcha-ritual-v1";
const dateFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const questions = [
  { name: "liked", label: "¿Qué te gustó o te hizo bien?" },
  { name: "change", label: "¿Qué cambiarías o qué no se sintió tan tuyo?" },
  { name: "idea", label: "¿Qué te gustaría encontrar otro día?", hint: "Una canción, una palabra o una pausa distinta." },
] as const;

type RitualState = {
  day: string;
  position: number;
  seed: number;
  welcomed: boolean;
  revealed: boolean;
  saved: string[];
  discovered: string[];
};

function newState(day: string): RitualState {
  const seed = Math.floor(Math.random() * 2 ** 32);
  return { day, position: 0, seed, welcomed: false, revealed: false, saved: [], discovered: [] };
}

function ritualOrder(seed: number) {
  const shuffled = rituals.slice(1);
  let random = seed;
  for (let index = shuffled.length - 1; index > 0; index--) {
    random = (Math.imul(1664525, random) + 1013904223) >>> 0;
    const swapIndex = Math.floor((random / 2 ** 32) * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return [rituals[0], ...shuffled];
}

function knownRitualIds(ids: unknown) {
  return Array.isArray(ids) ? Array.from(new Set(ids.filter((id): id is string =>
    typeof id === "string" && rituals.some((ritual) => ritual.id === id),
  ))) : [];
}

function currentState(state: RitualState, day: string): RitualState {
  return day > state.day
    ? { ...state, day, position: (state.position + Number(state.revealed)) % rituals.length, revealed: false }
    : state;
}

function loadState(): RitualState {
  const day = dateFormatter.format(new Date());

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return newState(day);
    const saved = JSON.parse(raw) as Partial<RitualState>;
    if (
      typeof saved.day !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(saved.day) ||
      saved.day > day ||
      typeof saved.position !== "number" ||
      !Number.isInteger(saved.position) ||
      saved.position < 0 ||
      saved.position >= rituals.length ||
      typeof saved.seed !== "number" ||
      saved.seed !== (saved.seed >>> 0)
    ) return newState(day);

    const collection = knownRitualIds(saved.saved);
    const discovered = Array.isArray(saved.discovered)
      ? knownRitualIds(saved.discovered)
      : ritualOrder(saved.seed)
          .slice(0, saved.position + Number(saved.revealed === true))
          .map(({ id }) => id);

    return currentState({
      day: saved.day,
      position: saved.position,
      seed: saved.seed,
      welcomed: saved.welcomed === true,
      revealed: saved.revealed === true,
      saved: collection,
      discovered: Array.from(new Set([...discovered, ...collection])),
    }, day);
  } catch {
    return newState(day);
  }
}

function Candle() {
  return (
    <span className="ritual-candle" aria-hidden="true">
      <span className="ritual-halo" />
      <span className="ritual-flame" />
      <span className="ritual-wick" />
      <span className="ritual-wax" />
    </span>
  );
}

function OpeningTitle() {
  return (
    <>
      <span className="ritual-title-line">La luz</span>{" "}
      <span className="ritual-title-line">que estás encontrando</span>
    </>
  );
}

function RitualSentences({ text }: { text: string }) {
  const parts = text.split(/\. (?=[A-ZÁÉÍÓÚÜÑ¿¡])/);
  if (parts.length === 1) return text;

  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          <span className="ritual-sentence">{part}{index < parts.length - 1 ? "." : ""}</span>
          {index < parts.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
  );
}

function Collection({ state }: { state: RitualState }) {
  const count = state.discovered.length;

  return (
    <details className="ritual-panel">
      <summary>Tu camino <span className="ritual-count">{count}/{rituals.length}</span></summary>
      <div className="ritual-progress">
        <p>Has descubierto {count} de {rituals.length} pausas.</p>
        <div className="ritual-lights" aria-hidden="true">
          {rituals.map(({ id }, index) => <span key={id} data-lit={index < count} />)}
        </div>
      </div>
      {state.saved.length > 0 ? (
        <ul className="ritual-saved" aria-label="Tus pausas guardadas">
          {state.saved.map((id) => {
            const ritual = rituals.find((item) => item.id === id);
            if (!ritual) return null;
            return (
              <li key={id}>
                <strong>{ritual.title}</strong>
                <p><RitualSentences text={ritual.phrase} /></p>
                <a href={"https://www.youtube.com/watch?v=" + ritual.video} target="_blank" rel="noreferrer">Volver a escuchar</a>
              </li>
            );
          })}
        </ul>
      ) : <p className="ritual-empty">Las pausas que guardes aparecerán aquí.</p>}
    </details>
  );
}

function Feedback({ phone, title }: { phone: string; title: string }) {
  const [error, setError] = useState("");

  if (!/^[1-9]\d{7,14}$/.test(phone)) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const answers = new FormData(form);
    const lines = questions.flatMap(({ name, label }) => {
      const value = answers.get(name);
      const answer = typeof value === "string" ? value.trim() : "";
      return answer ? [label + "\n" + answer] : [];
    });
    if (lines.length === 0) {
      setError("Escribe al menos una respuesta para preparar el mensaje.");
      form.querySelector("textarea")?.focus();
      return;
    }

    const message = ["Hola, te comparto una idea sobre Matcha 🌿", "Ritual: " + title, ...lines].join("\n\n");
    window.location.assign("https://wa.me/" + phone + "?text=" + encodeURIComponent(message));
  }

  return (
    <details className="ritual-panel">
      <summary>Diseñemos este ritual juntos</summary>
      <form className="ritual-feedback" onSubmit={submit} onInput={() => setError("")}>
        <p><RitualSentences text="Cuéntame qué te hizo bien o qué ajustarías. Con una respuesta basta." /></p>
        {questions.map((question) => (
          <label key={question.name}>
            <span>{question.label}</span>
            {"hint" in question && <small>{question.hint}</small>}
            <textarea name={question.name} rows={2} maxLength={280} />
          </label>
        ))}
        {error && <p className="ritual-error" role="alert">{error}</p>}
        <button className="ritual-button" type="submit">Abrir borrador en WhatsApp</button>
        <small>Puedes editar el mensaje en WhatsApp y enviarlo cuando quieras.</small>
      </form>
    </details>
  );
}

export default function RitualExperience({ phone }: { phone: string }) {
  const [state, setState] = useState<RitualState | null>(null);
  const [playingRitual, setPlayingRitual] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  useEffect(() => {
    setState(loadState());
    function refreshDay() {
      const day = dateFormatter.format(new Date());
      setState((previous) => previous && currentState(previous, day));
    }
    const timer = window.setInterval(refreshDay, 30_000);
    document.addEventListener("visibilitychange", refreshDay);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshDay);
    };
  }, []);

  useEffect(() => {
    if (state) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
        // The ritual still works when the browser disables storage.
      }
    }
    if (focusHeading.current) {
      heading.current?.focus();
      focusHeading.current = false;
    }
  }, [state]);

  const ritual = ritualOrder(state?.seed ?? 0)[state?.position ?? 0];
  const revealed = state?.revealed ?? false;
  const saved = state?.saved ?? [];
  const playerKey = state?.day + ":" + ritual.id;
  const playing = revealed && playingRitual === playerKey;
  const spotifyUrl = ritual.spotify
    ? "https://open.spotify.com/track/" + ritual.spotify
    : "https://open.spotify.com/search/" + encodeURIComponent("Olivia Dean " + ritual.song.replace(/ \((?:en vivo|acústica)\)$/, ""));
  const videoUrl = "https://www.youtube.com/watch?v=" + ritual.video;

  function lightCandle() {
    focusHeading.current = true;
    setState((previous) => {
      if (!previous) return previous;
      const today = currentState(previous, dateFormatter.format(new Date()));
      const id = ritualOrder(today.seed)[today.position].id;
      return {
        ...today,
        welcomed: true,
        revealed: true,
        discovered: today.discovered.includes(id) ? today.discovered : [...today.discovered, id],
      };
    });
  }

  function toggleSaved() {
    setState((previous) => previous && {
      ...previous,
      saved: previous.saved.includes(ritual.id)
        ? previous.saved.filter((id) => id !== ritual.id)
        : [...previous.saved, ritual.id],
    });
  }

  return (
    <main className={"ritual-site" + (revealed ? " ritual-lit" : "")}>
      <div className="ritual-shell">
        <header className="ritual-header">
          <span className="ritual-wordmark">MATCHA</span>
          <span className="ritual-for">Para Mariana</span>
        </header>

        {!revealed ? (
          <section className="ritual-intro" aria-labelledby="ritual-welcome">
            <div className="ritual-intro-copy">
              <h1 id="ritual-welcome">{state?.welcomed ? "Tu próxima pausa" : <OpeningTitle />}</h1>
              {!state?.welcomed && (
                <div className="ritual-letter">
                  <p className="ritual-lines">
                    <span className="ritual-line">Quiero acompañarte en tu camino,</span>{" "}
                    <span className="ritual-line">cuidar esa luz contigo</span>{" "}
                    <span className="ritual-line">y ayudar a que brille cada vez más.</span>
                  </p>
                  <p className="ritual-signature">Con cariño, José David</p>
                </div>
              )}
            </div>
            <button className="ritual-candle-button" type="button" disabled={!state} onClick={lightCandle}>
              <Candle />
              <span className="ritual-candle-label">{state?.welcomed ? "Encender la pausa de hoy" : "Encender el ritual"}</span>
            </button>
          </section>
        ) : (
          <section className="ritual-today" aria-labelledby="ritual-today-title">
            <Candle />
            <p className="ritual-kicker">Tu pausa de hoy</p>
            <div className="ritual-card">
              <h1 id="ritual-today-title" ref={heading} tabIndex={-1}>
                {ritual.id === "luz" ? <OpeningTitle /> : ritual.title}
              </h1>
              <blockquote><RitualSentences text={ritual.phrase} /></blockquote>
              <p className="ritual-gesture"><RitualSentences text={ritual.gesture} /></p>
            </div>

            <div className="ritual-track">
              <div className="ritual-track-name">
                <span className="ritual-music-mark" aria-hidden="true">♪</span>
                <span><strong>{ritual.song}</strong><small>Olivia Dean</small></span>
              </div>
              <button className="ritual-button" type="button" aria-expanded={playing} aria-controls="ritual-player" onClick={() => setPlayingRitual(playing ? null : playerKey)}>
                {playing ? "Cerrar reproductor" : "Escuchar aquí"}
              </button>
              <div className="ritual-player" id="ritual-player" hidden={!playing}>
                {playing && <iframe
                  title={"Olivia Dean · " + ritual.song}
                  src={"https://www.youtube-nocookie.com/embed/" + ritual.video + "?autoplay=1&playsinline=1&rel=0"}
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />}
              </div>
              <nav className="ritual-music-links" aria-label="Otras formas de escuchar">
                <a href={spotifyUrl} target="_blank" rel="noreferrer">{ritual.spotify ? "Abrir en Spotify" : "Buscar en Spotify"}</a>
                <a href={videoUrl} target="_blank" rel="noreferrer">Abrir en YouTube</a>
              </nav>
            </div>

            <button className="ritual-save" type="button" aria-pressed={saved.includes(ritual.id)} onClick={toggleSaved}>
              <span aria-hidden="true">{saved.includes(ritual.id) ? "♥" : "♡"}</span>
              {saved.includes(ritual.id) ? "Pausa guardada" : "Guardar esta pausa"}
            </button>
          </section>
        )}

        {state?.welcomed && (
          <aside className="ritual-extras" aria-label="Tu ritual">
            <Collection state={state} />
            <Feedback phone={phone} title={revealed ? ritual.title : "Matcha"} />
          </aside>
        )}
      </div>
    </main>
  );
}
