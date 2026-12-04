"use client";

import { useState } from "react";

type Food = { name: string; amount: number; unit: string; kcal: number };
const food = (name: string, amount: number, kcal: number, unit = "g"): Food => ({ name, amount, kcal, unit });
const per100 = (name: string, kcal: number, unit = "g") => food(name, 100, kcal, unit);
const starches = [
  food("Arroz blanco cocido", 160, 206), food("Papa criolla cruda", 180, 173), per100("Plátano maduro cocido", 130),
  food("Avena Quaker seca", 30, 105), food("Arepa de mote Sonsoneña", 104, 130),
  per100("Fríjol rojo cocido", 127), per100("Fríjol negro cocido", 132), per100("Lentejas cocidas", 116), per100("Garbanzos cocidos", 164),
];
const proteins = [
  per100("Tilapia cocida", 128), per100("Atún fresco cocido", 130), per100("Bacalao cocido", 105),
  per100("Salmón cocido", 206), per100("Pechuga de pavo asada", 147), per100("Lomo de cerdo cocido", 143),
];
const fruit = [per100("Fresas", 32), per100("Papaya", 43), per100("Piña", 50), per100("Arándanos", 57), per100("Manzana con piel", 52)];
const greens = [per100("Brócoli cocido", 35), food("Pepino 80 g + tomate 100 g + aguacate 10 g", 1, 46, "porción")];
const lowFatCheese = food("Queso blanco bajo en grasa Colanta", 28, 80);
const greek = per100("Yogur griego natural descremado", 59);
const kefir = food("Kéfir Lifeway natural bajo en grasa", 240, 110, "ml");
const cottage = per100("Queso cottage al 2 %", 81);
const avocado = per100("Aguacate", 160);
const clara = per100("Claras líquidas", 52);
type Item = { id: string; base: Food; options: Food[] };
const item = (id: string, base: Food, options: Food[]): Item => ({ id, base, options: options.filter((option) => option.name !== base.name) });
const salad = food("Ensalada con aguacate", 1, 45, "taza");
const mainMeals = [
  { id: "desayuno", name: "Desayuno", items: [
    item("claras", food("Claras de huevo", 6, 103, "unidades"), [clara, greek, cottage]),
    item("huevo", food("Huevo cocido", 1, 77, "unidad"), [food("Claras + aceite de oliva", 1, 79, "porción de 2 claras + 5 g de aceite"), cottage]),
    item("cuajada", food("Cuajada Latti", 20, 53), [lowFatCheese, cottage]),
    item("fresas", fruit[0], fruit),
    item("avena", starches[3], starches),
  ] },
  { id: "almuerzo", name: "Almuerzo", items: [
    item("pollo-almuerzo", food("Pechuga de pollo asada", 130, 213), proteins),
    item("papa", starches[1], starches),
    item("ensalada-almuerzo", salad, greens),
  ] },
  { id: "cena", name: "Cena", items: [
    item("pollo-cena", food("Pechuga de pollo asada", 100, 164), proteins),
    item("arepa", starches[4], starches),
    item("ensalada-cena", salad, greens),
  ] },
];
const snacks = [
  item("yogur", food("Yogur griego Seletti", 250, 225), [greek, cottage, per100("Yogur griego natural entero", 97)]),
  item("manzana", food("Manzana verde registrada", 1, 39, "porción"), fruit),
  item("maranon", food("Marañón Nuthos", 30, 179), [per100("Almendras naturales", 579), per100("Mantequilla de maní", 598), avocado, lowFatCheese]),
  item("kefir", food("Kéfir San Martín", 220, 74), [kefir, greek]),
  item("arroz", starches[0], starches),
];
const number = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const kcal = (amount: number) => number.format(amount) + " kcal";
const measure = (amount: number, unit: string) => number.format(amount) + " " + unit;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function equivalentPortion(target: number, reference: Food): Food {
  const exact = target / reference.kcal * reference.amount;
  const amount = Number(exact.toPrecision(4));
  return { ...reference, amount, kcal: amount / reference.amount * reference.kcal };
}

type Selection = { option: string; customName?: string; customKcal?: string };

function resolve(entry: Item, choice: Selection | undefined, factor = 1): Food {
  const base = { ...entry.base, amount: entry.base.amount * factor, kcal: entry.base.kcal * factor };
  if (!choice?.option) return base;
  if (choice.option === "custom") {
    const density = Number(choice.customKcal);
    return Number.isFinite(density) && density >= 0.1 && density <= 900
      ? equivalentPortion(base.kcal, per100(choice.customName?.trim() || "Otro alimento", density))
      : base;
  }
  const picked = entry.options[Number(choice.option)];
  return picked ? equivalentPortion(base.kcal, picked) : base;
}

function FoodExchange({ entry, current, choice, change }: { entry: Item; current: Food; choice?: Selection; change: (next: Selection) => void }) {
  return <li className="mari-flex-food">
    <div><strong>{current.name}</strong><small>{measure(current.amount, current.unit)} · {kcal(current.kcal)}</small></div>
    <label>Cambiar {entry.base.name}
      <select value={choice?.option ?? ""} onChange={(event) => change({ ...choice, option: event.target.value })}>
        <option value="">Original</option>
        {entry.options.map((option, index) => <option value={index} key={option.name}>{option.name}</option>)}
        <option value="custom">Otro alimento…</option>
      </select>
    </label>
    {choice?.option === "custom" && <div className="mari-flex-custom">
      <label>Nombre<input value={choice.customName ?? ""} onChange={(e) => change({ ...choice, customName: e.target.value })} /></label>
      <label>kcal por 100 g<input type="number" min="0.1" max="900" step="any" value={choice.customKcal ?? ""} onChange={(e) => change({ ...choice, customKcal: e.target.value })} /></label>
      {!choice.customKcal || Number(choice.customKcal) < 0.1 || Number(choice.customKcal) > 900
        ? <small>Ingresa entre 0,1 y 900 kcal por 100 g para calcular la porción.</small> : null}
    </div>}
  </li>;
}

function sharesFor(id: string, count: 2 | 3, free: boolean): number[] {
  if (free) {
    if (id === "yogur") return count === 2 ? [50, 50] : [50, 25, 25];
    if (id === "manzana") return count === 2 ? [100, 0] : [100, 0, 0];
    return count === 2 ? [0, 100] : [0, 50, 50];
  }
  if (id === "arroz") return count === 2 ? [50, 50] : [0, 0, 100];
  if (id === "yogur" || id === "manzana") return count === 2 ? [100, 0] : [100, 0, 0];
  return count === 2 ? [0, 100] : [0, 100, 0];
}

export default function FlexibleMenu() {
  const [free, setFree] = useState(false);
  const [freeMeal, setFreeMeal] = useState("almuerzo");
  const [restaurant, setRestaurant] = useState("");
  const [count, setCount] = useState<2 | 3>(2);
  const [choices, setChoices] = useState<Record<string, Selection>>({});
  const [allocations, setAllocations] = useState<Record<string, number[]>>({});
  const selectedSnacks = snacks.filter(({ id }) => !free || (id !== "kefir" && id !== "arroz"));
  const rows = selectedSnacks.map((entry) => ({
    entry,
    current: resolve(entry, choices[entry.id], free && entry.id === "maranon" ? 0.5 : 1),
    shares: allocations[String(free) + count + entry.id] ?? sharesFor(entry.id, count, free),
  }));
  const fixedTotal = sum(mainMeals.filter((meal) => !free || meal.id !== freeMeal)
    .map((meal) => sum(meal.items.map((entry) => resolve(entry, choices[entry.id]).kcal)))) + sum(rows.map(({ current }) => current.kcal));
  const restaurantKnown = restaurant.trim() !== "" && Number.isFinite(Number(restaurant)) && Number(restaurant) >= 0;
  const restaurantTarget = sum(mainMeals.find(({ id }) => id === freeMeal)?.items.map(({ base }) => base.kcal) ?? []);
  const change = (id: string, next: Selection) => setChoices((previous) => ({ ...previous, [id]: next }));

  return <section id="mari-flex" className="mari-panel mari-flex" aria-labelledby="mari-flex-title">
    <div className="mari-flex-heading">
      <div><h2 id="mari-flex-title">Menú flexible</h2><p>Organiza el día completo, desde el desayuno hasta la cena y las tomas de la media tarde. Los cambios de porción se calculan aquí.</p></div>
      <output className="mari-flex-total" aria-live="polite">
        <strong>{kcal(fixedTotal + (free && restaurantKnown ? Number(restaurant) : 0))}</strong>
        <small>{free && !restaurantKnown ? "Subtotal sin la comida libre" : "Total estimado del día"}</small>
      </output>
    </div>
    <div className="mari-flex-switch" role="group" aria-label="Tipo de día">
      <button type="button" className={free ? "mari-soft" : "mari-primary"} aria-pressed={!free} onClick={() => setFree(false)}>Día normal</button>
      <button type="button" className={free ? "mari-primary" : "mari-soft"} aria-pressed={free} onClick={() => setFree(true)}>Día con comida libre</button>
    </div>
    {free && <div className="mari-flex-free">
      <label>Comida principal que reemplazas<select value={freeMeal} onChange={(e) => { setFreeMeal(e.target.value); setRestaurant(""); }}>
        {mainMeals.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select></label>
      <label>Calorías de la comida libre (opcional)<input type="number" min="0" step="any" value={restaurant} onChange={(e) => setRestaurant(e.target.value)} /></label>
      <p>La comida libre ocupa el lugar de {mainMeals.find(({ id }) => id === freeMeal)?.name.toLowerCase()}. Referencia del menú {kcal(restaurantTarget)}.</p>
    </div>}
    <p className="mari-flex-guide">Las porciones buscan igualar las calorías de cada alimento dentro del ±10 %. La proteína, la grasa y los carbohidratos pueden cambiar. Pesa las legumbres cocidas y escurridas.</p>
    {mainMeals.filter((meal) => !free || meal.id !== freeMeal).map((meal) => {
      const results = meal.items.map((entry) => resolve(entry, choices[entry.id]));
      return <details className="mari-flex-meal" key={meal.id}>
        <summary><strong>{meal.name}</strong><span>{kcal(sum(results.map((result) => result.kcal)))}</span></summary>
        <ul className="mari-items">{meal.items.map((entry, index) =>
          <FoodExchange key={entry.id} entry={entry} current={results[index]} choice={choices[entry.id]} change={(next) => change(entry.id, next)} />)}</ul>
      </details>;
    })}
    <div className="mari-flex-snack">
      <div className="mari-section-title"><h3>Media tarde</h3><strong>{kcal(sum(rows.map(({ current }) => current.kcal)))}</strong></div>
      {free && <p>En día de comida libre, la media tarde lleva 15 g de marañón o su equivalente. Se omiten el kéfir y el arroz.</p>}
      <div className="mari-flex-switch" role="group" aria-label="Número de tomas">
        {([2, 3] as const).map((value) => <button type="button" className={count === value ? "mari-primary" : "mari-soft"} aria-pressed={count === value} key={value} onClick={() => setCount(value)}>En {value} tomas</button>)}
      </div>
      <div className="mari-flex-takes">
        {Array.from({ length: count }, (_, index) => {
          const portions = rows.filter(({ shares }) => shares[index] > 0).map(({ current, shares }) => ({
            ...current, amount: current.amount * shares[index] / 100, kcal: current.kcal * shares[index] / 100,
          }));
          return <div key={index}><strong>Toma {index + 1} · {kcal(sum(portions.map((portion) => portion.kcal)))}</strong>
            {portions.length ? <ul>{portions.map((portion, i) => <li key={i}>{portion.name} · {measure(portion.amount, portion.unit)}</li>)}</ul> : <p>Sin alimentos asignados.</p>}
          </div>;
        })}
      </div>
      <details className="mari-flex-meal">
        <summary><strong>Cambiar alimentos o repartir porciones</strong></summary>
        <ul className="mari-items">{rows.map(({ entry, current }) => <FoodExchange key={entry.id} entry={entry} current={current} choice={choices[entry.id]} change={(next) => change(entry.id, next)} />)}</ul>
        <div className="mari-flex-distribute">
          <p>Asigna un porcentaje de cada porción a las primeras tomas. La última recibe lo que quede.</p>
          {rows.map(({ entry, current, shares }) => <fieldset key={entry.id}><legend>{current.name}</legend>
            {shares.slice(0, -1).map((share, index) => <label key={index}>Toma {index + 1} (%)
              <input type="number" min="0" max={100 - sum(shares.slice(0, -1).filter((_, other) => index !== other))} value={share}
                onChange={(event) => {
                  const next = shares.slice(0, -1);
                  const rest = sum(next.filter((_, other) => index !== other));
                  next[index] = Math.min(100 - rest, Math.max(0, Number(event.target.value) || 0));
                  setAllocations((previous) => ({ ...previous, [String(free) + count + entry.id]: [...next, 100 - sum(next)] }));
                }} />
            </label>)}
          </fieldset>)}
        </div>
      </details>
    </div>
  </section>;
}
