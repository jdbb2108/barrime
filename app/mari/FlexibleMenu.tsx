"use client";

import { useState } from "react";

type Macros = [number, number, number];
type Food = { name: string; amount: number; unit: string; kcal: number; macros?: Macros; note?: string };
const nutrientsLabels = ["Proteína", "Carbohidratos", "Grasa"] as const;
const scaleMacros = (macros: Macros | undefined, factor: number): Macros | undefined =>
  macros && [macros[0] * factor, macros[1] * factor, macros[2] * factor];

const nutrients: Record<string, { basis: number; values: Macros; note?: string }> = {
  "Arroz blanco cocido": { basis: 100, values: [2.69, 28.17, .28] },
  "Papa criolla cruda": { basis: 100, values: [2.2, 21.1, .1] },
  "Plátano maduro cocido": { basis: 100, values: [.8, 30.1, .2] },
  "Avena Quaker seca": { basis: 30, values: [4, 18, 2.7], note: "Referencia de hojuelas integrales de 105 kcal por 30 g." },
  "Arepa de mote Sonsoneña": { basis: 104, values: [3.29, 29.13, 0], note: "Calorías del registro. Macros estimados escalando una arepa de maíz asada del ICBF a 130 kcal." },
  "Fríjol rojo cocido": { basis: 100, values: [8.67, 22.8, .5] },
  "Fríjol negro cocido": { basis: 100, values: [8.86, 23.71, .54] },
  "Lentejas cocidas": { basis: 100, values: [9.02, 20.13, .38] },
  "Garbanzos cocidos": { basis: 100, values: [8.86, 27.42, 2.59] },
  "Tilapia cocida": { basis: 100, values: [26.15, 0, 2.65] },
  "Atún fresco cocido": { basis: 100, values: [29.15, 0, .59] },
  "Bacalao cocido": { basis: 100, values: [22.83, 0, .86] },
  "Salmón cocido": { basis: 100, values: [22.1, 0, 12.35] },
  "Pechuga de pavo asada": { basis: 100, values: [30.1, 0, 2.08] },
  "Lomo de cerdo cocido": { basis: 100, values: [26.17, 0, 3.51] },
  "Pechuga de pollo asada": { basis: 100, values: [31, 0, 3.57] },
  "Fresas": { basis: 100, values: [.67, 7.68, .3] },
  "Papaya": { basis: 100, values: [.47, 10.82, .26] },
  "Piña": { basis: 100, values: [.54, 13.12, .12] },
  "Arándanos": { basis: 100, values: [.74, 14.49, .33] },
  "Manzana con piel": { basis: 100, values: [.26, 13.81, .17] },
  "Manzana verde registrada": { basis: 1, values: [.2, 10.36, .13], note: "Estimado para las 39 kcal anotadas, equivalentes a unos 75 g de manzana genérica." },
  "Brócoli cocido": { basis: 100, values: [2.38, 7.18, .41] },
  "Pepino 80 g + tomate 100 g + aguacate 10 g": { basis: 1, values: [1.6, 7.6, 1.7] },
  "Ensalada con aguacate": { basis: 1, values: [1.6, 7.6, 1.7], note: "Macros estimados con una mezcla equivalente de pepino, tomate y aguacate. El aderezo puede cambiar el aporte." },
  "Queso blanco bajo en grasa Colanta": { basis: 28, values: [6, 0, 6] },
  "Yogur griego natural descremado": { basis: 100, values: [10.19, 3.6, .39] },
  "Yogur griego natural entero": { basis: 100, values: [9, 3.98, 5] },
  "Yogur griego Seletti": { basis: 100, values: [9, 3.98, 5], note: "Calorías del registro. Macros orientativos de yogur griego natural entero; revisa el envase de Seletti." },
  "Kéfir Lifeway natural bajo en grasa": { basis: 240, values: [10, 9, 2] },
  "Kéfir San Martín": { basis: 220, values: [11, 7.5, 0] },
  "Queso cottage al 2 %": { basis: 100, values: [10.45, 4.76, 2.27] },
  "Aguacate": { basis: 100, values: [2, 8.53, 14.66] },
  "Claras líquidas": { basis: 100, values: [10.9, .73, .17] },
  "Claras de huevo": { basis: 1, values: [3.6, .24, .06] },
  "Huevo cocido": { basis: 1, values: [6.29, .56, 5.3] },
  "Claras + aceite de oliva": { basis: 1, values: [7.2, .48, 5.12] },
  "Cuajada Latti": { basis: 20, values: [2.3, 2, 4.1], note: "Calorías del registro. Macros orientativos de una referencia de cuajada Latti; verifica el envase." },
  "Marañón Nuthos": { basis: 100, values: [15.3, 32.7, 46.4], note: "Calorías del registro. Macros estimados con marañón tostado de USDA." },
  "Almendras naturales": { basis: 100, values: [21.15, 21.55, 49.93] },
  "Mantequilla de maní": { basis: 100, values: [22.2, 22.3, 51.4] },
};

function food(name: string, amount: number, kcal: number, unit = "g"): Food {
  const ref = nutrients[name];
  return { name, amount, kcal, unit, macros: ref && scaleMacros(ref.values, amount / ref.basis), note: ref?.note };
}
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
  return scaleFood(reference, target / reference.kcal);
}

function scaleFood(food: Food, factor: number): Food {
  return { ...food, amount: food.amount * factor, kcal: food.kcal * factor, macros: scaleMacros(food.macros, factor) };
}

type Selection = { option: string; adjustment?: number; customName?: string; customKcal?: string; customMacros?: string[] };

function resolve(entry: Item, choice: Selection | undefined, factor = 1): Food {
  const base = scaleFood(entry.base, factor);
  const target = base.kcal * (1 + (choice?.adjustment ?? 0) / 100);
  if (!choice?.option) return scaleFood(base, target / base.kcal);
  if (choice.option === "custom") {
    const density = Number(choice.customKcal);
    if (!Number.isFinite(density) || density < 0.1 || density > 900) return scaleFood(base, target / base.kcal);
    const raw = choice.customMacros;
    const values = raw?.map(Number);
    const macros = raw?.length === 3 && raw.every((value) => value.trim() !== "") && values &&
      values.every((value) => Number.isFinite(value) && value >= 0 && value <= 100) && sum(values) <= 100
      ? [values[0], values[1], values[2]] as Macros : undefined;
    return equivalentPortion(target, { ...per100(choice.customName?.trim() || "Otro alimento", density), macros, note: "Referencia ingresada por ti." });
  }
  const picked = entry.options[Number(choice.option)];
  return picked ? equivalentPortion(target, picked) : base;
}

function MacroLine({ macros, concise = false }: { macros?: Macros; concise?: boolean }) {
  if (!macros) return <small className="mari-flex-muted">Macros sin registrar</small>;
  return <dl className={concise ? "mari-flex-macros mari-flex-macros-compact" : "mari-flex-macros"}>
    {nutrientsLabels.map((label, index) => <div key={label}><dt>{concise ? ["Prot.", "Carb.", "Grasa"][index] : label}</dt><dd>{measure(macros[index], "g")}</dd></div>)}
  </dl>;
}

function TotalMacros({ foods, partial = false }: { foods: Food[]; partial?: boolean }) {
  const totals: Macros = [0, 0, 0];
  for (const food of foods) food.macros?.forEach((value, index) => { totals[index] += value; });
  return <>
    <MacroLine macros={totals} concise />
    {(partial || foods.some((food) => !food.macros)) && <small className="mari-flex-muted">Subtotal de macros disponibles</small>}
  </>;
}

function FoodExchange({ entry, current, choice, change, factor = 1 }: {
  entry: Item; current: Food; choice?: Selection; change: (next: Selection) => void; factor?: number;
}) {
  const original = scaleFood(entry.base, factor);
  const selected = choice?.option ?? "";
  const changed = current.name !== original.name || !!choice?.adjustment;
  const signed = (value: number, unit: string) => (value >= .05 ? "+" : "") + measure(Math.abs(value) < .05 ? 0 : value, unit);
  return <li className="mari-flex-food">
    <div className="mari-food-summary">
      <div><strong>{current.name}</strong><small>{measure(current.amount, current.unit)}{changed ? " · Ajustado" : ""}</small></div>
      <strong className="mari-flex-energy">{kcal(current.kcal)}</strong>
    </div>
    <MacroLine macros={current.macros} concise />
    <details className="mari-food-details mari-flex-exchange">
      <summary>Variaciones y porción</summary>
      <div className="mari-fields">
        <label>Equivalente de {entry.base.name}
          <select value={selected} onChange={(event) => change({ ...choice, option: event.target.value, adjustment: 0 })}>
            <option value="">Original · {measure(original.amount, original.unit)}</option>
            {entry.options.map((option, index) => <option value={index} key={option.name}>{option.name} · {measure(equivalentPortion(original.kcal, option).amount, option.unit)}</option>)}
            <option value="custom">Otro alimento…</option>
          </select>
        </label>
        <label>Ajuste de porción ({choice?.adjustment ?? 0} %)
          <select value={choice?.adjustment ?? 0} onChange={(event) => change({ ...choice, option: selected, adjustment: Number(event.target.value) })}>
            {[-10, -5, 0, 5, 10].map((value) => <option key={value} value={value}>{value === 0 ? "Equivalencia exacta" : (value > 0 ? "+" : "") + value + " %"}</option>)}
          </select>
        </label>
      </div>
      {selected === "custom" && <div className="mari-flex-custom">
        <label>Nombre<input value={choice?.customName ?? ""} onChange={(e) => change({ ...choice, option: selected, customName: e.target.value })} /></label>
        <label>kcal por 100 g<input type="number" min="0.1" max="900" step="any" value={choice?.customKcal ?? ""} onChange={(e) => change({ ...choice, option: selected, customKcal: e.target.value })} /></label>
        {nutrientsLabels.map((label, i) => <label key={label}>{label} por 100 g (opcional)
          <input type="number" min="0" max="100" step="any" value={choice?.customMacros?.[i] ?? ""} onChange={(e) => {
            const values = [0, 1, 2].map((index) => index === i ? e.target.value : choice?.customMacros?.[index] ?? "");
            change({ ...choice, option: selected, customMacros: values });
          }} />
        </label>)}
        <small>Usa las kcal de la etiqueta. Completa los tres macros para calcular su aporte.</small>
      </div>}
      {changed && <div className="mari-flex-compare">
        <div><small>Original</small><strong>{original.name}</strong><small>{measure(original.amount, original.unit)} · {kcal(original.kcal)}</small><MacroLine macros={original.macros} concise /></div>
        <div><small>Con el cambio</small><strong>{current.name}</strong><small>{measure(current.amount, current.unit)} · {kcal(current.kcal)}</small><MacroLine macros={current.macros} concise /></div>
        <p><strong>Diferencia</strong> · {signed(current.kcal - original.kcal, "kcal")}
          {current.macros && original.macros && nutrientsLabels.map((label, i) => <span key={label}> · {label} {signed(current.macros![i] - original.macros![i], "g")}</span>)}
        </p>
      </div>}
      {current.note && <small className="mari-flex-muted">{current.note}</small>}
    </details>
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
  const visibleMeals = mainMeals.filter((meal) => !free || meal.id !== freeMeal);
  const mealFoods = visibleMeals.map((meal) => meal.items.map((entry) => resolve(entry, choices[entry.id])));
  const dayFoods = mealFoods.reduce<Food[]>((all, meal) => all.concat(meal), []).concat(rows.map(({ current }) => current));
  const fixedTotal = sum(dayFoods.map(({ kcal }) => kcal));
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
    <div className="mari-flex-day-macros"><TotalMacros foods={dayFoods} partial={free} /></div>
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
    <p className="mari-flex-guide">Abre «Variaciones y porción» en cualquier alimento para cambiarlo y comparar sus macros. Los aportes son estimados. Pesa las legumbres cocidas y escurridas.</p>
    <p className="mari-flex-guide mari-flex-sources">Referencias: <a href="https://www.icbf.gov.co/tabla-de-composicion-de-alimentos-colombianos-tcac" target="_blank" rel="noreferrer">ICBF</a>, <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noreferrer">USDA</a> y etiquetas disponibles.</p>
    <nav className="mari-meal-nav mari-flex-jumps" aria-label="Comidas del menú">
      {visibleMeals.map((meal) => <a className="mari-soft" key={meal.id} href={"#mari-flex-" + meal.id}>{meal.name}</a>)}
      <a className="mari-soft" href="#mari-flex-media-tarde">Media tarde</a>
    </nav>
    {visibleMeals.map((meal, mealIndex) => {
      const results = mealFoods[mealIndex];
      return <section id={"mari-flex-" + meal.id} className="mari-panel mari-meal mari-flex-card" key={meal.id}>
        <div className="mari-section-title"><h3>{meal.name}</h3><span>{kcal(sum(results.map((result) => result.kcal)))}</span></div>
        <TotalMacros foods={results} />
        <ul className="mari-items">{meal.items.map((entry, index) =>
          <FoodExchange key={entry.id} entry={entry} current={results[index]} choice={choices[entry.id]} change={(next) => change(entry.id, next)} />)}</ul>
      </section>;
    })}
    <section id="mari-flex-media-tarde" className="mari-panel mari-meal mari-flex-snack">
      <div className="mari-section-title"><h3>Media tarde</h3><strong>{kcal(sum(rows.map(({ current }) => current.kcal)))}</strong></div>
      <TotalMacros foods={rows.map(({ current }) => current)} />
      {free && <p>En día de comida libre, la media tarde lleva 15 g de marañón o su equivalente. Se omiten el kéfir y el arroz.</p>}
      <div className="mari-flex-switch" role="group" aria-label="Número de tomas">
        {([2, 3] as const).map((value) => <button type="button" className={count === value ? "mari-primary" : "mari-soft"} aria-pressed={count === value} key={value} onClick={() => setCount(value)}>En {value} tomas</button>)}
      </div>
      <div className="mari-flex-takes">
        {Array.from({ length: count }, (_, index) => {
          const portions = rows.filter(({ shares }) => shares[index] > 0).map(({ current, shares }) => scaleFood(current, shares[index] / 100));
          return <div key={index}><strong>Toma {index + 1} · {kcal(sum(portions.map((portion) => portion.kcal)))}</strong>
            {portions.length > 0 && <TotalMacros foods={portions} />}
            {portions.length ? <ul>{portions.map((portion, i) => <li key={i}>{portion.name} · {measure(portion.amount, portion.unit)}</li>)}</ul> : <p>Sin alimentos asignados.</p>}
          </div>;
        })}
      </div>
      <ul className="mari-items">{rows.map(({ entry, current }) => <FoodExchange key={entry.id} entry={entry} current={current} choice={choices[entry.id]} change={(next) => change(entry.id, next)} factor={free && entry.id === "maranon" ? 0.5 : 1} />)}</ul>
      <details className="mari-flex-meal">
        <summary><strong>Repartir las porciones entre tomas</strong></summary>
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
    </section>
  </section>;
}
