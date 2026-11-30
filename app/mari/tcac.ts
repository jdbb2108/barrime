import type { Food } from "./data";

type TcacEntry = {
  code: string;
  label: string;
  kcal: number;
  aliases: string[];
  estimate: boolean;
  gramsPerUnit?: number;
};

export const tcacUrl = "https://www.icbf.gov.co/system/files/tcac_web.pdf";
export const tcacCatalog: TcacEntry[] = [
  {"code":"J003","label":"Huevo entero cocido, sin sal","kcal":145,"aliases":["huevo entero","huevo de gallina entero"],"estimate":false,"gramsPerUnit":50},
  {"code":"J002","label":"Clara de huevo en crudo","kcal":47,"aliases":["claras de huevo","clara de huevo"],"estimate":true},
  {"code":"A006","label":"Arepa de maíz asada","kcal":162,"aliases":["arepa de maiz"],"estimate":true},
  {"code":"F087","label":"Pechuga de pollo cocida sin piel ni sal","kcal":141,"aliases":["pollo cocido","pollo cocido o en airfryer"],"estimate":true},
  {"code":"F086","label":"Pechuga de pollo asada sin piel ni sal","kcal":164,"aliases":["pechuga de pollo asada"],"estimate":false},
  {"code":"B067","label":"Papa sabanera cocida, pelada, sin sal","kcal":98,"aliases":["papa en airfryer sin aceite","papa sabanera cocida"],"estimate":true},
  {"code":"B075","label":"Papa pastusa cocida, pelada, sin sal","kcal":96,"aliases":["papa pastusa cocida"],"estimate":false},
  {"code":"G017","label":"Queso fresco tipo campesino","kcal":301,"aliases":["queso blanco"],"estimate":true},
  {"code":"G016","label":"Queso fresco tipo cuajada","kcal":207,"aliases":["cuajada"],"estimate":false},
  {"code":"G023","label":"Queso cottage sin crema","kcal":75,"aliases":["queso cottage sin crema"],"estimate":false},
  {"code":"H005","label":"Café preparado, infusión al 6%, sin azúcar","kcal":5,"aliases":["cafe negro sin azucar"],"estimate":true},
  {"code":"B077","label":"Pepino cohombro crudo","kcal":14,"aliases":["pepino","pepino cohombro"],"estimate":false},
  {"code":"B103","label":"Tomate crudo","kcal":23,"aliases":["tomate","tomate crudo"],"estimate":false},
  {"code":"C054","label":"Manzana común cruda","kcal":72,"aliases":["manzana","manzana comun"],"estimate":false},
  {"code":"C025","label":"Fresa madura cruda","kcal":45,"aliases":["fresa","fresas"],"estimate":false},
  {"code":"C065","label":"Papaya madura cruda","kcal":40,"aliases":["papaya"],"estimate":false},
];

function matchName(name: string) {
  const key = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ");
  return tcacCatalog.find((entry) => entry.aliases.includes(key));
}

export function unitWeight(food: Food) {
  if (food.unit !== "g") return null;
  if (food.gramsPerUnit !== undefined) return food.gramsPerUnit;
  return matchName(food.name)?.gramsPerUnit ?? null;
}

export function nutritionFor(food: Food) {
  const entry = food.unit === "g" && typeof food.tcacCode === "string"
    ? tcacCatalog.find((row) => row.code === food.tcacCode)
    : undefined;

  if (entry && food.kcal === entry.kcal && food.reference === 100) {
    return { kcal: food.kcal, reference: food.reference, entry };
  }

  // A label entered by the user takes precedence over a name match.
  if (food.tcacCode !== undefined || food.kcal !== null || food.unit !== "g") {
    return { kcal: food.kcal, reference: food.reference, entry: undefined };
  }
  const match = matchName(food.name);
  return match
    ? { kcal: match.kcal, reference: 100, entry: match }
    : { kcal: food.kcal, reference: food.reference, entry: undefined };
}

export function materializeReference(food: Food): Food {
  const nutrition = nutritionFor(food);
  const grams = unitWeight(food);
  return {
    ...food,
    kcal: nutrition.kcal,
    reference: nutrition.reference,
    ...(nutrition.entry ? { tcacCode: nutrition.entry.code } : {}),
    ...(grams !== null ? { gramsPerUnit: grams } : {}),
  };
}
