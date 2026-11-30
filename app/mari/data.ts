import { nutritionFor } from "./tcac";

export type Food = {
  id: string;
  name: string;
  amount: number | null;
  unit: "g" | "ml" | "porción";
  reference: number | null;
  kcal: number | null;
  tcacCode?: string | null;
  gramsPerUnit?: number | null;
};

export type Meal = { id: string; title: string; foods: Food[] };
export type Menu = { id: string; title: string; note: string; meals: Meal[] };
export type Exercise = { id: string; name: string; sets: string; reps: string; rir: string; rest: string };
export type Routine = { id: string; title: string; note: string; exercises: Exercise[] };
export type Result = { id: string; sets: string; reps: string; load: string; rir: string; done: boolean };
export type MealDay = { id: string; date: string; menu: Menu };
export type Session = { id: string; date: string; routine: Routine; results: Result[]; note: string };
export type PlanVersion = { id: string; title: string; savedAt: string; menus: Menu[] };
export type Workspace = {
  version: 1;
  menus: Menu[];
  planVersions?: PlanVersion[];
  routines: Routine[];
  meals: MealDay[];
  sessions: Session[];
};

export const storageKey = "barrime.mari.workspace.v1";
export const blankWorkspace: Workspace = { version: 1, menus: [], routines: [], meals: [], sessions: [] };
export const units: Food["unit"][] = ["g", "ml", "porción"];

export function uid() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function today() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function displayDate(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
}

export function calories(food: Food, amount = food.amount) {
  if (amount === 0) return 0;
  const { kcal, reference } = nutritionFor(food);
  if (amount === null || kcal === null || !reference) return null;
  return amount * kcal / reference;
}

export function sumCalories(foods: Food[]) {
  let known = 0;
  let missing = 0;
  for (const food of foods) {
    const value = calories(food);
    if (value === null) missing += 1;
    else known += value;
  }
  return { known, missing };
}

export function numberOrNull(value: string) {
  const number = Number(value);
  return value.trim() !== "" && Number.isFinite(number) && number >= 0 && number <= 1_000_000 ? number : null;
}

export function upsert<T extends { id: string }>(list: T[], value: T) {
  return list.some((item) => item.id === value.id)
    ? list.map((item) => item.id === value.id ? value : item)
    : [...list, value];
}

type Dict = Record<string, unknown>;
function dict(value: unknown): value is Dict { return !!value && typeof value === "object" && !Array.isArray(value); }
function str(value: unknown): value is string { return typeof value === "string" && value.length <= 500; }
function finite(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000);
}
function list<T>(value: unknown, item: (entry: unknown) => entry is T, max: number): value is T[] {
  return Array.isArray(value) && value.length <= max && value.every(item);
}
function food(v: unknown): v is Food {
  return dict(v) && str(v.id) && str(v.name) && typeof v.unit === "string" && units.some((unit) => unit === v.unit) &&
    finite(v.amount) && finite(v.reference) && v.reference !== 0 && finite(v.kcal) &&
    (v.tcacCode === undefined || v.tcacCode === null || (typeof v.tcacCode === "string" && /^[A-Z]\d{3}$/.test(v.tcacCode))) &&
    (v.gramsPerUnit === undefined || (finite(v.gramsPerUnit) && (v.gramsPerUnit === null || v.gramsPerUnit >= 0.01)));
}
function meal(v: unknown): v is Meal {
  return dict(v) && str(v.id) && str(v.title) && list(v.foods, food, 60);
}
function menu(v: unknown): v is Menu {
  return dict(v) && str(v.id) && str(v.title) && str(v.note) && list(v.meals, meal, 16);
}
function exercise(v: unknown): v is Exercise {
  return dict(v) && str(v.id) && str(v.name) && str(v.sets) && str(v.reps) && str(v.rir) && str(v.rest);
}
function routine(v: unknown): v is Routine {
  return dict(v) && str(v.id) && str(v.title) && str(v.note) && list(v.exercises, exercise, 60);
}
function dateString(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v));
}
function mealDay(v: unknown): v is MealDay {
  return dict(v) && str(v.id) && dateString(v.date) && menu(v.menu);
}
function result(v: unknown): v is Result {
  return dict(v) && str(v.id) && str(v.sets) && str(v.reps) && str(v.load) && str(v.rir) && typeof v.done === "boolean";
}
function session(v: unknown): v is Session {
  return dict(v) && str(v.id) && dateString(v.date) && routine(v.routine) && list(v.results, result, 60) && str(v.note);
}

function planVersion(v: unknown): v is PlanVersion {
  return dict(v) && str(v.id) && str(v.title) && str(v.savedAt) &&
    Number.isFinite(Date.parse(v.savedAt)) && list(v.menus, menu, 80);
}

export function parseWorkspace(raw: string): Workspace | null {
  try {
    const value: unknown = JSON.parse(raw);
    return dict(value) && value.version === 1 && list(value.menus, menu, 80) &&
      (value.planVersions === undefined || list(value.planVersions, planVersion, 200)) &&
      list(value.routines, routine, 80) && list(value.meals, mealDay, 3000) && list(value.sessions, session, 3000)
      ? value as Workspace : null;
  } catch {
    return null;
  }
}

function mergeById<T extends { id: string }>(current: T[], incoming: T[]) {
  const ids = new Set(current.map((item) => item.id));
  return [...current, ...incoming.filter((item) => {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  })];
}

export function mergeWorkspace(current: Workspace, incoming: Workspace): Workspace {
  return {
    version: 1,
    menus: mergeById(current.menus, incoming.menus),
    planVersions: mergeById(current.planVersions ?? [], incoming.planVersions ?? []),
    routines: mergeById(current.routines, incoming.routines),
    meals: mergeById(current.meals, incoming.meals),
    sessions: mergeById(current.sessions, incoming.sessions),
  };
}
