import type { Metadata } from "next";
import DateRoom from "./DateRoom";
import "./cita.css";

export const metadata: Metadata = {
  title: "Dibuja conmigo",
  description: "Cuarenta tarjetas para hacer dibujos, compartir canciones y contarse historias.",
};

export default function DatePage() {
  return <DateRoom />;
}
