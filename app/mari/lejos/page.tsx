import type { Metadata } from "next";
import Lejos from "./Lejos";
import "./lejos.css";

export const metadata: Metadata = {
  title: "Cuando estamos lejos",
  description: "Un rincón para dejarse gestos mientras están lejos y recordarlos cuando se vean.",
};

export default function LejosPage() {
  return <Lejos />;
}
