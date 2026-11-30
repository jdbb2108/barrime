"use client";

import { useState } from "react";
import { calories, displayDate, numberOrNull, sumCalories, today, uid, units, upsert, type Food, type Menu, type Workspace } from "./data";

type Update = (update: (data: Workspace) => Workspace, notice: string) => void;
const format = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const steps = { g: 5, ml: 5, porción: 0.5 };
const newFood = (): Food => ({ id: uid(), name: "", amount: null, unit: "g", reference: 100, kcal: null });

function emptyMenu(): Menu {
  return { id: uid(), title: "Nuevo plan", note: "", meals: ["Desayuno", "Almuerzo", "Merienda", "Cena"].map((title) => ({ id: uid(), title, foods: [] })) };
}

function FoodRow({ food, base, change, remove }: {
  food: Food; base?: Food; change: (data: Partial<Food>) => void; remove: () => void;
}) {
  const [editing, setEditing] = useState(!food.name);
  const name = food.name || "Alimento";
  const energy = calories(food);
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
        </div>
        <div className="mari-stepper">
          <button type="button" aria-label={"Reducir porción de " + name} disabled={!food.amount} onClick={() => change({ amount: Math.max(0, (food.amount ?? 0) - step) })}>−</button>
          <input type="number" min={0} max={1000000} step="any" aria-label={"Cantidad de " + name + " en " + food.unit} value={food.amount ?? ""} onChange={(event) => change({ amount: numberOrNull(event.target.value) })} />
          <span>{food.unit}</span>
          <button type="button" aria-label={"Aumentar porción de " + name} onClick={() => change({ amount: Math.min(1000000, (food.amount ?? 0) + step) })}>+</button>
        </div>
      </div>
      <details className="mari-food-details" open={editing} onToggle={(event) => setEditing(event.currentTarget.open)}>
        <summary>Editar alimento y etiqueta</summary>
        <div className="mari-fields">
          <label>Alimento<input value={food.name} maxLength={100} onChange={(event) => change({ name: event.target.value })} /></label>
          <label>Unidad<select value={food.unit} onChange={(event) => {
            const unit = units.find((item) => item === event.target.value) ?? "g";
            change({ unit, amount: null, reference: unit === "porción" ? 1 : 100, kcal: null });
          }}>{units.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          <label>kcal en la etiqueta<input type="number" min={0} max={1000000} step="any" value={food.kcal ?? ""} onChange={(event) => change({ kcal: numberOrNull(event.target.value) })} /></label>
          <label>Por cada ({food.unit})<input type="number" min={0.01} max={1000000} step="any" value={food.reference ?? ""} onChange={(event) => change({ reference: numberOrNull(event.target.value) || null })} /></label>
        </div>
        <button className="mari-link-button" type="button" onClick={remove}>Quitar alimento</button>
      </details>
    </li>
  );
}

function MenuEditor({ base, initial, date, update, select }: {
  base: Menu; initial: Menu; date: string; update: Update; select: (id: string) => void;
}) {
  const [menu, setMenu] = useState(initial);
  const foods = menu.meals.flatMap((meal) => meal.foods);
  const baseFoods = base.meals.flatMap((meal) => meal.foods);
  const total = sumCalories(foods);
  const comparable = foods.filter((food) => {
    const original = baseFoods.find((item) => item.id === food.id && item.unit === food.unit);
    return original && calories(food, original.amount) !== null && calories(food) !== null;
  });
  const change = comparable.reduce((sum, food) => {
    const original = baseFoods.find((item) => item.id === food.id)!;
    return sum + (calories(food) ?? 0) - (calories(food, original.amount) ?? 0);
  }, 0);
  const canSave = menu.title.trim() !== "" && foods.length > 0 && foods.every((food) => food.name.trim() !== "");
  const snapshot = () => ({
    ...menu,
    title: menu.title.trim(),
    meals: menu.meals.map((meal) => ({ ...meal, title: meal.title.trim() || "Comida", foods: meal.foods.map((food) => ({ ...food, name: food.name.trim() })) })),
  });
  const dash = total.missing === foods.length && foods.length > 0;

  return (
    <div className="mari-layout">
      <div className="mari-stack">
        <section className="mari-panel mari-menu-head">
          <label>Nombre del plan<input value={menu.title} maxLength={120} onChange={(event) => setMenu({ ...menu, title: event.target.value })} /></label>
          <label>Referencia o nota del plan<input value={menu.note} maxLength={500} onChange={(event) => setMenu({ ...menu, note: event.target.value })} /></label>
        </section>
        {menu.meals.map((meal) => {
          const mealTotal = sumCalories(meal.foods);
          return (
          <section className="mari-panel" key={meal.id}>
            <div className="mari-section-title">
              <h2><input aria-label="Nombre de la comida" value={meal.title} maxLength={100} onChange={(event) => setMenu({ ...menu, meals: upsert(menu.meals, { ...meal, title: event.target.value }) })} /></h2>
              <span>{mealTotal.missing === meal.foods.length
                ? "Sin calorías calculadas"
                : format.format(mealTotal.known) + (mealTotal.missing ? " kcal · parcial" : " kcal estimadas")}</span>
            </div>
            <ul className="mari-items">
              {meal.foods.map((food) => (
                <FoodRow key={food.id} food={food} base={baseFoods.find((item) => item.id === food.id)}
                  change={(patch) => setMenu((current) => ({ ...current, meals: current.meals.map((item) => item.id === meal.id
                    ? { ...item, foods: item.foods.map((entry) => entry.id === food.id ? { ...entry, ...patch } : entry) } : item) }))}
                  remove={() => setMenu((current) => ({ ...current, meals: current.meals.map((item) => item.id === meal.id
                    ? { ...item, foods: item.foods.filter((entry) => entry.id !== food.id) } : item) }))} />
              ))}
            </ul>
            <button className="mari-soft" type="button" disabled={meal.foods.length >= 60} onClick={() => setMenu({ ...menu, meals: upsert(menu.meals, { ...meal, foods: [...meal.foods, newFood()] }) })}>Agregar alimento</button>
            {meal.foods.length === 0 && <button className="mari-link-button" type="button" onClick={() => setMenu({ ...menu, meals: menu.meals.filter((item) => item.id !== meal.id) })}>Quitar comida</button>}
          </section>
          );
        })}
        <button className="mari-soft mari-add" type="button" disabled={menu.meals.length >= 16} onClick={() => setMenu({ ...menu, meals: [...menu.meals, { id: uid(), title: "Comida", foods: [] }] })}>Agregar comida</button>
      </div>
      <aside className="mari-panel mari-summary mari-nutrition-summary">
        <h2>Calculadora</h2>
        <output className="mari-tally">{dash ? "—" : format.format(total.known)} <small>kcal</small></output>
        <p>{total.missing ? "Total parcial · " + total.missing + (total.missing === 1 ? " alimento sin datos." : " alimentos sin datos.") : "Total estimado del registro."}</p>
        {comparable.length > 0 && <p className="mari-delta">Cambio de porciones con datos <strong>{change > 0 ? "+" : change < 0 ? "−" : ""}{format.format(Math.abs(change))} kcal</strong></p>}
        <p className="mari-help">Ingresa las kcal y el tamaño de la porción que indica la etiqueta. Usa la misma unidad para la etiqueta y la cantidad. Si ajustas el plan base, revísalo con tu nutricionista.</p>
        <p className="mari-help">Fecha del registro · {displayDate(date)}</p>
        <button className="mari-primary" type="button" disabled={!canSave} onClick={() => {
          const value = snapshot();
          update((data) => ({ ...data, meals: upsert(data.meals, { id: date + ":" + value.id, date, menu: value }) }), "Registro guardado.");
        }}>Guardar registro</button>
        <button className="mari-soft" type="button" disabled={!canSave} onClick={() => {
          const value = snapshot();
          update((data) => ({ ...data, menus: upsert(data.menus, value) }), "Plantilla actualizada.");
          select(value.id);
        }}>Actualizar plantilla</button>
      </aside>
    </div>
  );
}

export default function Nutrition({ data, update }: { data: Workspace; update: Update }) {
  const [selection, setSelection] = useState("");
  const [date, setDate] = useState(today);
  const base = data.menus.find((menu) => menu.id === selection) ?? data.menus[0];
  const saved = data.meals.find((item) => item.id === date + ":" + base?.id);
  const history = [...data.meals].sort((a, b) => b.date.localeCompare(a.date));
  function create() {
    const menu = emptyMenu();
    update((current) => ({ ...current, menus: [...current.menus, menu] }), "Plantilla creada.");
    setSelection(menu.id);
  }
  return (
    <>
      <div className="mari-controls">
        <label>Plan<select value={base?.id ?? ""} onChange={(event) => setSelection(event.target.value)} disabled={!base}>
          {!base && <option value="">Sin planes</option>}
          {data.menus.map((menu) => <option key={menu.id} value={menu.id}>{menu.title}</option>)}
        </select></label>
        <label>Fecha<input type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} /></label>
        <button className="mari-soft" type="button" disabled={data.menus.length >= 80} onClick={create}>Nuevo plan</button>
      </div>
      {base
        ? <MenuEditor key={base.id + ":" + date} base={base} initial={saved?.menu ?? base} date={date} update={update} select={setSelection} />
        : <div className="mari-panel mari-empty"><h2>Organiza tus comidas</h2><p>Importa tu plan o crea una plantilla para empezar.</p></div>}
      <section className="mari-panel mari-history">
        <h2>Historial de alimentación</h2>
        {history.length === 0 ? <p>Aquí aparecerán tus registros por fecha.</p> : <ul className="mari-items">
          {history.map((entry) => {
            const total = sumCalories(entry.menu.meals.flatMap((meal) => meal.foods));
            return <li key={entry.id}><div><strong>{entry.menu.title}</strong><small>{displayDate(entry.date)} · {format.format(total.known)} kcal {total.missing ? "calculadas (parcial)" : "estimadas"}</small></div>
              <button type="button" className="mari-soft" onClick={() => { setSelection(entry.menu.id); setDate(entry.date); }}>Abrir registro</button></li>;
          })}
        </ul>}
      </section>
    </>
  );
}
