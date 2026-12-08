import type { Metadata } from "next";
import DateRoom from "./DateRoom";
import "./cita.css";

export const metadata: Metadata = {
  title: "Dibuja conmigo",
  description: "Veinte rondas para dibujar, escuchar y conversar.",
};

export default function DatePage() {
  return <DateRoom />;
}
