import type { Metadata } from "next";
import MariWorkspace from "../MariWorkspace";

export const metadata: Metadata = { title: "Ejercicio" };

export default function TrainingPage() {
  return <MariWorkspace area="ejercicio" />;
}
