"use client";

import { useState } from "react";
import { calories, numberOrNull, sumCalories, uid, units, upsert, type Food, type Menu, type PlanVersion, type Workspace } from "./data";
import { materializeReference, nutritionFor, tcacCatalog, tcacUrl, unitWeight } from "./tcac";

type Update = (update: (data: Workspace) => Workspace | null, notice: string) => Promise<boolean>;
const format = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const portionFormat = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const steps = { g: 5, ml: 5, porción: 0.5 };
const newFood = (): Food => ({ id: uid(), name: "", amount: null, unit: "g", reference: 100, kcal: null });

function emptyMenu(): Menu {
  return { id: uid(), title: "Mi menú", note: "", meals: ["Desayuno", "Almuerzo", "Merienda", "Cena"].map((title) => ({ id: uid(), title, foods: [] })) };
}

function unitText(food: Food) {
  const grams = unitWeight(food);
  if (!grams || food.amount === null) return "";
  const count = food.amount / grams;
  return (Number.isInteger(count) ? "" : "≈ ") + portionFormat.format(count) + (count === 1 ? " unidad" : " unidades");
}

function ReferenceNote({ food }: { food: Food }) {
  const source = nutritionFor(food).entry;
  return source ? (
    <small>TCAC {source.code}{source.estimate ? " · equivalente aproximado" : ""} · {source.label} · {source.kcal} kcal/100 g</small>
  ) : null;
}

function SavedFoodRow({ food }: { food: Food }) {
  const energy = calories(food);
  const count = unitText(food);
  return (
    <li className="mari-food-summary">
      <div>
        <strong>{food.name}</strong>
        <small>{energy !== null ? format.format(energy) + " kcal en la porción" : "Calorías pendientes"}</small>
        <ReferenceNote food={food} />
      </div>
      <span>{food.amount !== null ? portionFormat.format(food.amount) + " " + food.unit : "Sin cantidad indicada"}{count && " · " + count}</span>
    </li>
  );
}

function FoodRow({ food, base, change, remove }: {
  food: Food; base?: Food; change: (data: Partial<Food>) => void; remove: () => void;
}) {
  const [editing, setEditing] = useState(!food.name);
  const name = food.name || "Alimento";
  const energy = calories(food);
  const nutrition = nutritionFor(food);
  const grams = unitWeight(food);
  const equivalence = unitText(food);
  const original = base?.unit === food.unit ? base.amount : undefined;
  const previous = original === undefined ? null : calories(food, original);
  const difference = energy !== null && previous !== null ? energy - previous : null;
  const step = steps[food.unit];
  return (
    <li className="mari-food">
      <div className="mari-food-summary">
        <div>
          <strong>{name}</strong>
          <small>{energy === null ? "Calorías sin calcular" : format.format(energy) + " kcal"}
            {difference !== null && Math.abs(difference) >= 0.5 && <span> · {difference > 0 ? "+" : "−"}{format.format(Math.abs(difference))} kcal</span>}
          </small>
          {equivalence && <small>{equivalence} · {portionFormat.format(grams!)} g por unidad</small>}
          <ReferenceNote food={food} />
        </div>
        <div className="mari-stepper">
          <button type="button" aria-label={"Reducir porción de " + name} disabled={!food.amount} onClick={() => change({ amount: Math.max(0, (food.amount ?? 0) - step) })}>−</button>
          <input type="number" min={0} max={1000000} step="any" aria-label={"Cantidad de " + name + " en " + food.unit} value={food.amount ?? ""} onChange={(event) => change({ amount: numberOrNull(event.target.value) })} />
          <span>{food.unit}</span>
          <button type="button" aria-label={"Aumentar porción de " + name} onClick={() => change({ amount: Math.min(1000000, (food.amount ?? 0) + step) })}>+</button>
        </div>
      </div>
      <details className="mari-food-details" open={editing} onToggle={(event) => setEditing(event.currentTarget.open)}>
        <summary>Editar alimento, unidades y calorías</summary>
        <div className="mari-fields">
          <label>Alimento<input value={food.name} maxLength={100} onChange={(event) => change({ name: event.target.value })} /></label>
          <label>Unidad<select value={food.unit} onChange={(event) => {
            const unit = units.find((item) => item === event.target.value) ?? "g";
            change({ unit, amount: null, reference: unit === "porción" ? 1 : 100, kcal: null, gramsPerUnit: null, tcacCode: null });
          }}>{units.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          {food.unit === "g" && <label>Gramos por unidad (opcional)<input type="number" min={0.01} max={1000000} step="any" value={grams ?? ""} onChange={(event) => {
            const value = numberOrNull(event.target.value);
            change({ gramsPerUnit: value !== null && value >= 0.01 ? value : null });
          }} /></label>}
          {grams && <label>Unidades de la porción<input type="number" min={0} step="any" value={food.amount === null ? "" : Number((food.amount / grams).toFixed(4))} onChange={(event) => {
            const value = numberOrNull(event.target.value);
            change({ amount: value === null ? null : Math.min(1000000, Number((grams * value).toFixed(3))) });
          }} /></label>}
          <label>Referencia TCAC<select value={nutrition.entry?.code ?? ""} disabled={food.unit !== "g" && food.amount !== null} onChange={(event) => {
            const entry = tcacCatalog.find((row) => row.code === event.target.value);
            if (entry) change({ unit: "g", kcal: entry.kcal, reference: 100, tcacCode: entry.code });
            else change({ kcal: null, reference: food.unit === "porción" ? 1 : 100, tcacCode: null });
          }}>
            <option value="">Etiqueta o dato manual</option>
            {tcacCatalog.map((entry) => <option key={entry.code} value={entry.code}>{entry.label} · {entry.kcal} kcal/100 g</option>)}
          </select></label>
          <label>Calorías en la referencia (kcal)<input type="number" min={0} max={1000000} step="any" value={nutrition.kcal ?? ""} onChange={(event) => change({ kcal: numberOrNull(event.target.value), reference: nutrition.reference, tcacCode: null })} /></label>
          <label>Por cada ({food.unit})<input type="number" min={0.01} max={1000000} step="any" value={nutrition.reference ?? ""} onChange={(event) => {
            const value = numberOrNull(event.target.value);
            change({ reference: value !== null && value >= 0.01 ? value : null, kcal: nutrition.kcal, tcacCode: null });
          }} /></label>
        </div>
        <button className="mari-link-button" type="button" onClick={remove}>Quitar alimento</button>
      </details>
    </li>
  );
}

function MenuEditor({ base, menu, edit }: {
  base?: Menu; menu: Menu; edit?: (change: (current: Menu) => Menu) => void;
}) {
  const foods = menu.meals.flatMap((meal) => meal.foods);
  const baseFoods = base?.meals.flatMap((meal) => meal.foods) ?? [];
  const total = sumCalories(foods);
  const comparable = foods.filter((food) => {
    const original = baseFoods.find((item) => item.id === food.id && item.unit === food.unit);
    return original && calories(food, original.amount) !== null && calories(food) !== null;
  });
  const change = comparable.reduce((sum, food) => {
    const original = baseFoods.find((item) => item.id === food.id)!;
    return sum + (calories(food) ?? 0) - (calories(food, original.amount) ?? 0);
  }, 0);

  return (
    <div className="mari-layout">
      <div className="mari-stack">
        {edit ? (
          <section className="mari-panel mari-menu-head">
            <label>Nombre del menú<input value={menu.title} maxLength={120} onChange={(event) => {
              const title = event.target.value;
              edit((current) => ({ ...current, title }));
            }} /></label>
            <label>Nota o referencia<input value={menu.note} maxLength={500} onChange={(event) => {
              const note = event.target.value;
              edit((current) => ({ ...current, note }));
            }} /></label>
          </section>
        ) : (
          <section className="mari-panel mari-menu-intro">
            <h2>{menu.title}</h2>
            {menu.note && <p>{menu.note}</p>}
          </section>
        )}
        {menu.meals.length > 1 && !edit && <nav className="mari-meal-nav" aria-label="Comidas del menú">
          {menu.meals.map((meal, index) => <a className="mari-soft" key={meal.id} href={"#mari-meal-" + index}>{meal.title || "Comida"}</a>)}
        </nav>}
        {menu.meals.map((meal, index) => {
          const subtotal = sumCalories(meal.foods);
          return (
            <section id={"mari-meal-" + index} className="mari-panel mari-meal" key={meal.id}>
              <div className="mari-section-title">
                <h2>{edit
                  ? <input aria-label="Nombre de la comida" value={meal.title} maxLength={100} onChange={(event) => {
                      const title = event.target.value;
                      edit((current) => ({ ...current, meals: upsert(current.meals, { ...meal, title }) }));
                    }} />
                  : meal.title}</h2>
                {subtotal.missing < meal.foods.length && <span>{format.format(subtotal.known)} kcal{subtotal.missing ? " · parcial" : " estimadas"}</span>}
              </div>
              <ul className="mari-items">
                {meal.foods.map((food) => edit
                  ? <FoodRow key={food.id} food={food} base={baseFoods.find((item) => item.id === food.id)}
                      change={(patch) => edit((current) => ({ ...current, meals: current.meals.map((item) => item.id === meal.id
                        ? { ...item, foods: item.foods.map((entry) => entry.id === food.id ? { ...entry, ...patch } : entry) } : item) }))}
                      remove={() => edit((current) => ({ ...current, meals: current.meals.map((item) => item.id === meal.id
                        ? { ...item, foods: item.foods.filter((entry) => entry.id !== food.id) } : item) }))} />
                  : <SavedFoodRow key={food.id} food={food} />)}
              </ul>
              {edit && <>
                <button className="mari-soft" type="button" disabled={meal.foods.length >= 60} onClick={() =>
                  edit((current) => ({ ...current, meals: upsert(current.meals, { ...meal, foods: [...meal.foods, newFood()] }) }))
                }>Agregar alimento</button>
                {meal.foods.length === 0 && <button className="mari-link-button" type="button" onClick={() =>
                  edit((current) => ({ ...current, meals: current.meals.filter((item) => item.id !== meal.id) }))
                }>Quitar comida</button>}
              </>}
            </section>
          );
        })}
        {edit && <button className="mari-soft mari-add" type="button" disabled={menu.meals.length >= 16} onClick={() =>
          edit((current) => ({ ...current, meals: [...current.meals, { id: uid(), title: "Comida", foods: [] }] }))
        }>Agregar comida</button>}
      </div>
      <aside className="mari-panel mari-summary mari-nutrition-summary">
        <h2>Calorías del menú</h2>
        <output className="mari-tally">{total.missing === foods.length ? "—" : format.format(total.known)} <small>kcal</small></output>
        <p>{total.missing ? "Total parcial · " + total.missing + (total.missing === 1 ? " alimento sin datos." : " alimentos sin datos.") : foods.length ? "Total estimado." : "Agrega alimentos para calcular el total."}</p>
        {edit && comparable.length > 0 && <p className="mari-delta">Cambio en las porciones comparables <strong>{change > 0 ? "+" : change < 0 ? "−" : ""}{format.format(Math.abs(change))} kcal</strong></p>}
        <p className="mari-help">Referencias de <a href={tcacUrl} target="_blank" rel="noreferrer">TCAC 2018 · ICBF</a> por 100 g de porción comestible.</p>
        {edit && <p className="mari-help">Para productos de marca o alimentos sin una referencia equivalente, usa su etiqueta. Pesa una pieza para registrar gramos por unidad.</p>}
      </aside>
    </div>
  );
}

type Draft = { baseKey: string; menus: Menu[] };

export default function Nutrition({ data, update }: { data: Workspace; update: Update }) {
  const [selection, setSelection] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [versionTitle, setVersionTitle] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string; baseKey: string } | null>(null);
  const menus = draft?.menus ?? data.menus;
  const menu = menus.find((item) => item.id === selection) ?? menus[0];
  const key = JSON.stringify(data.menus);
  const versions = data.planVersions ?? [];
  const active = [...versions].reverse().find((entry) => JSON.stringify(entry.menus) === key);
  const changed = draft && JSON.stringify(draft.menus) !== draft.baseKey;
  const valid = menus.length > 0 && menus.every((item) =>
    item.title.trim() && item.meals.some((meal) => meal.foods.length > 0) &&
    item.meals.every((meal) => meal.foods.every((food) => food.name.trim()))
  );

  function commitVersion(nextMenus: Menu[], title: string, sourceKey: string, notice = "Versión guardada. Este es tu plan vigente.") {
    const savedAt = new Date().toISOString();
    const next: PlanVersion = { id: uid(), title, savedAt, menus: nextMenus };
    return update((current) => {
      if (JSON.stringify(current.menus) !== sourceKey) return null;
      const previous = current.planVersions ?? [];
      const needsBackup = current.menus.length > 0 &&
        !previous.some((version) => JSON.stringify(version.menus) === sourceKey);
      const backup = needsBackup
        ? [{ id: uid(), title: previous.length ? "Plan antes del cambio" : "Plan inicial", savedAt, menus: current.menus }]
        : [];
      return { ...current, menus: nextMenus, planVersions: [...previous, ...backup, next] };
    }, notice);
  }

  async function confirmDelete() {
    if (!pendingDelete || draft) return;
    const { id, title, baseKey } = pendingDelete;
    const remaining = data.menus.filter((item) => item.id !== id);
    if (await commitVersion(remaining, ("Menú borrado · " + title).slice(0, 120), baseKey, "Menú borrado del plan vigente.")) {
      setSelection(remaining[0]?.id ?? "");
      setPendingDelete(null);
    }
  }

  async function save() {
    if (!draft || !valid || !changed) return;
    const snapshot = draft.menus.map((item) => ({
      ...item,
      title: item.title.trim(),
      meals: item.meals.map((meal) => ({
        ...meal, title: meal.title.trim() || "Comida",
        foods: meal.foods.map((food) => materializeReference({ ...food, name: food.name.trim() })),
      })),
    }));
    const number = versions.length + (data.menus.length > 0 && versions.length === 0 ? 2 : 1);
    if (await commitVersion(snapshot, versionTitle.trim() || "Versión " + number, draft.baseKey)) {
      setDraft(null);
      setVersionTitle("");
    }
  }

  return (
    <>
      <div className="mari-controls mari-editor-toolbar">
        {menus.length > 1 && <label>Menú del plan<select value={menu.id} onChange={(event) => { setSelection(event.target.value); setPendingDelete(null); }}>
          {menus.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>}
        {draft ? <>
          <label>Nombre de la versión (opcional)<input value={versionTitle} maxLength={100} onChange={(event) => setVersionTitle(event.target.value)} /></label>
          <button className="mari-primary" type="button" disabled={!valid || !changed} onClick={save}>Guardar versión</button>
          <button className="mari-soft" type="button" onClick={() => { setDraft(null); setVersionTitle(""); }}>Cancelar edición</button>
        </> : menu && <>
          <button className="mari-primary" type="button" onClick={() => { setPendingDelete(null); setDraft({ baseKey: key, menus: data.menus }); }}>Editar plan</button>
          {!pendingDelete && <button className="mari-link-button" type="button" onClick={() => setPendingDelete({ id: menu.id, title: menu.title, baseKey: key })}>Borrar menú</button>}
        </>}
      </div>
      {pendingDelete && !draft && (
        <section className="mari-panel" aria-labelledby="mari-remove-title">
          <h2 id="mari-remove-title">¿Borrar «{pendingDelete.title}»?</h2>
          <p>Se quitará del plan vigente. Puedes recuperarlo desde una versión anterior.</p>
          <div className="mari-controls">
            <button className="mari-soft" type="button" onClick={() => setPendingDelete(null)}>Cancelar</button>
            <button className="mari-link-button" type="button" onClick={confirmDelete}>Confirmar borrado</button>
          </div>
        </section>
      )}
      {draft && <p className="mari-plan-status">{!valid ? "Completa el nombre de los alimentos y deja al menos uno en cada menú para guardar." : changed ? "Cambios sin guardar." : "Editando el plan vigente."}</p>}
      {menu ? <MenuEditor key={menu.id} base={data.menus.find((item) => item.id === menu.id)} menu={menu} edit={draft
        ? (change) => setDraft((previous) => previous && ({ ...previous, menus: previous.menus.map((item) => item.id === menu.id ? change(item) : item) }))
        : undefined} /> : (
        <div className="mari-panel mari-empty">
          <h2>Tu plan de alimentación</h2>
          <p>Trae tu plan desde Datos y copias o crea uno desde cero.</p>
          <button className="mari-primary" type="button" onClick={() => setDraft({ baseKey: key, menus: [emptyMenu()] })}>Crear mi plan</button>
        </div>
      )}
      {(menu || versions.length > 0) && <section id="mari-history" className="mari-panel mari-history">
        <h2>Versiones del plan</h2>
        {versions.length === 0 ? <p>El plan actual se conservará cuando guardes tu primera edición.</p> : (
          <ul className="mari-items">
            {[...versions].reverse().map((version) => (
              <li key={version.id}>
                <div><strong>{version.title}</strong><small>{new Date(version.savedAt).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}</small></div>
                {version.id === active?.id ? <span className="mari-current">Vigente</span> :
                  <button className="mari-soft" type="button" disabled={!!draft} onClick={() =>
                    void commitVersion(version.menus, ("Restaurada · " + version.title).slice(0, 120), key, "Versión restaurada como plan vigente.")
                  }>Restaurar como vigente</button>}
              </li>
            ))}
          </ul>
        )}
      </section>}
    </>
  );
}
