import type { Metadata } from "next";
import "./mari.css";

export const metadata: Metadata = {
  title: { default: "Mari", template: "%s · Mari" },
  description: "Cuaderno de alimentación y entrenamiento.",
  manifest: "/mari.webmanifest",
  icons: { apple: "/mari-push-192.png" },
  robots: { index: false, follow: false },
  openGraph: { title: "Mari", description: "Cuaderno de alimentación y entrenamiento.", type: "website" },
};

export default function MariLayout({ children }: { children: React.ReactNode }) {
  return children;
}
