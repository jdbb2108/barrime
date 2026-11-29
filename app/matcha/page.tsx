import type { Metadata } from "next";
import RitualExperience from "./RitualExperience";
import "./ritual.css";

export const metadata: Metadata = {
  title: "Matcha · La luz que estás encontrando",
  description: "Una pausa con música y palabras para volver a ti.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Matcha · La luz que estás encontrando",
    description: "Una pausa con música y palabras para volver a ti.",
    type: "website",
  },
};

export default function MatchaPage() {
  const phone = process.env.MATCHA_FEEDBACK_WHATSAPP ?? "";
  return <RitualExperience phone={phone} />;
}
