"use client";

import { useState } from "react";
import { displayDate, today, uid, upsert, type Exercise, type Result, type Routine, type Session, type Workspace } from "./data";

type Update = (update: (data: Workspace) => Workspace, notice: string) => Promise<boolean>;
const newExercise = (): Exercise => ({ id: uid(), name: "", sets: "", reps: "", rir: "", rest: "" });
const blankResult = (id: string): Result => ({ id, done: false, sets: "", reps: "", load: "", rir: "" });
const prescriptions = [["sets", "Series"], ["reps", "Repeticiones"], ["rir", "RIR"], ["rest", "Descanso"]] as const;
const tracked = [["sets", "Series hechas"], ["reps", "Reps por serie"], ["load", "Carga (kg)"], ["rir", "RIR real"]] as const;

function RoutineEditor({ initial, date, existing, update }: { initial: Routine; date: string; existing?: Session; update: Update }) {
  const [routine, setRoutine] = useState(existing?.routine ?? initial);
  const [results, setResults] = useState<Result[]>(existing?.results ?? []);
  const [note, setNote] = useState(existing?.note ?? "");
  const valid = routine.title.trim() !== "" && routine.exercises.length > 0 &&
    routine.exercises.every((exercise) => exercise.name.trim() !== "");
  const active = results.filter((record) => routine.exercises.some((exercise) => exercise.id === record.id));
  const completed = active.filter((result) => result.done).length;
  const snapshot = () => ({ ...routine, title: routine.title.trim(), exercises: routine.exercises.map((exercise) => ({ ...exercise, name: exercise.name.trim() })) });
  return (
    <div className="mari-layout">
      <div className="mari-stack">
        <div className="mari-panel mari-routine-intro">
          <div className="mari-routine-progress"><label htmlFor="mari-progress">Ejercicios completados</label><output>{completed} de {routine.exercises.length}</output></div>
          <progress id="mari-progress" max={Math.max(routine.exercises.length, 1)} value={completed} />
        </div>
        <section className="mari-panel mari-menu-head">
          <label>Nombre de la rutina<input value={routine.title} maxLength={120} onChange={(event) => setRoutine({ ...routine, title: event.target.value })} /></label>
          <label>Nota de la rutina<input value={routine.note} maxLength={500} onChange={(event) => setRoutine({ ...routine, note: event.target.value })} /></label>
        </section>
        {routine.exercises.map((exercise) => {
          const result = results.find((entry) => entry.id === exercise.id) ?? blankResult(exercise.id);
          const change = (patch: Partial<Result>) => setResults((previous) => upsert(previous, { ...result, ...patch }));
          const updateExercise = (patch: Partial<Exercise>) => setRoutine((previous) => ({ ...previous, exercises: upsert(previous.exercises, { ...exercise, ...patch }) }));
          return (
            <section className="mari-panel mari-exercise" data-done={result.done} key={exercise.id}>
              <div className="mari-section-title">
                <h2>{exercise.name || "Nuevo ejercicio"}</h2>
                <label className="mari-check"><input type="checkbox" checked={result.done} onChange={(event) => change({ done: event.target.checked })} /> Hecho</label>
              </div>
              <dl className="mari-prescription">
                {prescriptions.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{exercise[key] || "—"}</dd></div>)}
              </dl>
              <div className="mari-fields">
                {tracked.map(([key, label]) => <label key={key}>{label}<input inputMode={key === "reps" ? "text" : "decimal"} maxLength={80} value={result[key]} onChange={(event) => change({ [key]: event.target.value })} /></label>)}
              </div>
              <details className="mari-food-details">
                <summary>Editar ejercicio</summary>
                <div className="mari-fields">
                  <label>Ejercicio<input value={exercise.name} maxLength={140} onChange={(event) => updateExercise({ name: event.target.value })} /></label>
                  {prescriptions.map(([key, label]) => <label key={key}>{label}<input value={exercise[key]} maxLength={80} onChange={(event) => updateExercise({ [key]: event.target.value })} /></label>)}
                </div>
                <button className="mari-link-button" type="button" onClick={() => setRoutine({ ...routine, exercises: routine.exercises.filter((item) => item.id !== exercise.id) })}>Quitar ejercicio</button>
              </details>
            </section>
          );
        })}
        <button className="mari-soft mari-add" type="button" disabled={routine.exercises.length >= 60} onClick={() => setRoutine({ ...routine, exercises: [...routine.exercises, newExercise()] })}>Agregar ejercicio</button>
      </div>
      <aside className="mari-panel mari-summary">
        <h2>Tu sesión</h2>
        <label>Notas de la sesión<textarea rows={4} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Cómo te sentiste o qué quieres recordar" /></label>
        <p className="mari-help">RIR indica las repeticiones que estimas que te quedaban al terminar una serie.</p>
        <button className="mari-primary" type="button" disabled={!valid} onClick={() => {
          const value = snapshot();
          void update((data) => ({ ...data, sessions: upsert(data.sessions, { id: date + ":" + routine.id, date, routine: value, results: active, note: note.trim() }) }), "Sesión guardada.");
        }}>Guardar sesión</button>
        <button className="mari-soft" type="button" disabled={!valid} onClick={() => {
          const value = snapshot();
          void update((data) => ({ ...data, routines: upsert(data.routines, value) }), "Rutina actualizada.");
        }}>Actualizar rutina</button>
      </aside>
    </div>
  );
}

export default function Training({ data, update }: { data: Workspace; update: Update }) {
  const [selection, setSelection] = useState("");
  const [date, setDate] = useState(today);
  const routine = data.routines.find((item) => item.id === selection) ?? data.routines[0];
  const session = data.sessions.find((item) => item.id === date + ":" + routine?.id);
  const history = [...data.sessions].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <div className="mari-controls mari-editor-toolbar">
        <label>Rutina<select value={routine?.id ?? ""} onChange={(event) => setSelection(event.target.value)} disabled={!routine}>
          {!routine && <option value="">Sin rutinas</option>}
          {data.routines.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <label>Fecha<input type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} /></label>
        <button className="mari-soft" type="button" disabled={data.routines.length >= 80} onClick={async () => {
          const value: Routine = { id: uid(), title: "Nueva rutina", note: "", exercises: [] };
          if (await update((current) => ({ ...current, routines: [...current.routines, value] }), "Rutina creada.")) {
            setSelection(value.id);
          }
        }}>Nueva rutina</button>
      </div>
      {routine
        ? <RoutineEditor key={routine.id + ":" + date} initial={routine} date={date} existing={session} update={update} />
        : <div className="mari-panel mari-empty"><h2>Organiza tu entrenamiento</h2><p>Importa tu rutina desde Datos y copias o crea una para empezar.</p></div>}
      <section id="mari-history" className="mari-panel mari-history">
        <h2>Historial de entrenamiento</h2>
        {history.length === 0 ? <p>Aquí aparecerán tus sesiones por fecha.</p> : <ul className="mari-items">
          {history.map((entry) => <li key={entry.id}><div><strong>{entry.routine.title}</strong>
            <small>{displayDate(entry.date)} · {entry.results.filter((record) => record.done).length} ejercicios completados</small></div>
            <button className="mari-soft" type="button" onClick={() => { setSelection(entry.routine.id); setDate(entry.date); }}>Abrir sesión</button></li>)}
        </ul>}
      </section>
    </>
  );
}
