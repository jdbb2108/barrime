import type { Metadata } from "next";
import Bitacora from "./Bitacora";
import "./bitacora.css";

export const metadata: Metadata = {
  title: "Bitácora",
  description: "Un lugar para compartir lo que nos mueve y volver a lo que queremos recordar.",
};

export default function BitacoraPage() {
  return <Bitacora />;
}
