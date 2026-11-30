import type { Metadata } from "next";
import MariWorkspace from "../MariWorkspace";

export const metadata: Metadata = { title: "Nutrición" };

export default function NutritionPage() {
  return <MariWorkspace area="nutricion" />;
}
