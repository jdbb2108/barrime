"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Nutrition from "./Nutrition";
import Training from "./Training";
import { blankWorkspace, mergeWorkspace, parseWorkspace, storageKey, today, type Workspace } from "./data";

type Area = "nutricion" | "ejercicio";

function readLocal(): Workspace | null {
  const raw = window.localStorage.getItem(storageKey);
  return raw === null ? blankWorkspace : parseWorkspace(raw);
}

export default function MariWorkspace({ area }: { area: Area }) {
  const [data, setData] = useState<Workspace | null>(null);
  const [notice, setNotice] = useState("");
  const [canPersist, setCanPersist] = useState(true);
  const current = useRef<Workspace>(blankWorkspace);
  const editorArea = area === "nutricion";

  useEffect(() => {
    function load() {
      try {
        const stored = readLocal();
        if (stored === null) {
          setNotice("No se pudo leer el historial guardado. Puedes recuperar tus datos con una copia.");
          setCanPersist(false);
          return;
        }
        current.current = stored;
        setCanPersist(true);
      } catch {
        setCanPersist(false);
        setNotice("El navegador no permite guardar datos. Puedes exportar una copia antes de cerrar.");
      } finally {
        setData(current.current);
      }
    }
    load();
    const synchronize = (event: StorageEvent) => { if (event.key === storageKey) load(); };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, []);

  function update(actions: (previous: Workspace) => Workspace | null, message: string, recovery = false) {
    let latest = current.current;
    if (canPersist) {
      try {
        const stored = readLocal();
        if (stored) latest = stored;
      } catch { /* Keep the current session if storage is blocked. */ }
    }
    const next = actions(latest);
    if (!next) {
      current.current = latest;
      setData(latest);
      setNotice("El plan se actualizó en otra pestaña. Descarta el borrador para abrir la versión más reciente.");
      return false;
    }
    const serialized = JSON.stringify(next);
    if (!parseWorkspace(serialized)) {
      setNotice("Los cambios superan el espacio del cuaderno. Exporta una copia antes de guardar más datos.");
      return false;
    }
    current.current = next;
    setData(next);
    if (!canPersist && !recovery) {
      setNotice("Cambios disponibles en esta pestaña. Exporta una copia para conservarlos.");
      return true;
    }
    try {
      window.localStorage.setItem(storageKey, serialized);
      setCanPersist(true);
      setNotice(message);
    } catch {
      setCanPersist(false);
      setNotice("No se pudo guardar en el navegador. Exporta una copia para conservar los cambios.");
    }
    return true;
  }

  async function importFile(file: File) {
    try {
      if (file.size > 4_000_000) throw new Error("Too large");
      const imported = parseWorkspace(await file.text());
      if (!imported) throw new Error("Invalid workspace");
      update((previous) => mergeWorkspace(previous, imported), "Copia importada. Se conservaron los datos que ya tenías en este navegador.", true);
    } catch {
      setNotice("No se pudo importar. Elige un archivo JSON de Mari válido, de hasta 4 MB.");
    }
  }

  function exportFile() {
    const file = new Blob([JSON.stringify(current.current, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "mari-registro-" + today() + ".json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Copia descargada.");
  }

  return (
    <main className="mari-site">
      <div className="mari-shell">
        <header className="mari-header">
          <span className="mari-wordmark">Mari</span>
          <nav aria-label="Cuaderno de Mari">
            <Link href="/mari/nutricion" aria-current={editorArea ? "page" : undefined}>Nutrición</Link>
            <Link href="/mari/ejercicio" aria-current={!editorArea ? "page" : undefined}>Ejercicio</Link>
          </nav>
        </header>
        <div className="mari-hero">
          <div>
            <h1>{editorArea ? "Nutrición" : "Ejercicio"}</h1>
            <p>{editorArea ? "Consulta tu plan de alimentación y guarda tus ajustes como versiones." : "Consulta tu rutina y guarda lo que hiciste en cada sesión."}</p>
          </div>
          <div className="mari-backup">
            <label className="mari-soft mari-upload">Importar plan o copia<input type="file" accept=".json,application/json" disabled={!data} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void importFile(file);
            }} /></label>
            <button className="mari-soft" type="button" disabled={!data} onClick={exportFile}>Exportar copia</button>
          </div>
        </div>
        <div className="mari-storage">
          <p>Datos guardados en este navegador. Exporta una copia para usarla en otro dispositivo.</p>
          <p role="status">{notice}</p>
        </div>
        {data
          ? editorArea ? <Nutrition data={data} update={update} /> : <Training data={data} update={update} />
          : <p>Cargando tu cuaderno...</p>}
      </div>
    </main>
  );
}
