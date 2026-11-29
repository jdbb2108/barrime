import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mariana Matcha — Coming Soon",
  description: "Un nuevo ritual está tomando forma. Ritual en construcción.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Mariana Matcha — Coming Soon",
    description: "Un nuevo ritual está tomando forma.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
