import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Barri Emprende — En construcción",
  description: "Estamos preparando algo nuevo para ti.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "Barri Emprende — En construcción",
    description: "Estamos preparando algo nuevo para ti.",
    type: "website",
  },
};

export default function Home() {
  return (
    <main className="matcha-page">
      <div className="matcha-grain" aria-hidden="true" />
      <div className="matcha-glow matcha-glow-one" aria-hidden="true" />
      <div className="matcha-glow matcha-glow-two" aria-hidden="true" />
      <header className="matcha-header">
        <a className="matcha-brand" href="/" aria-label="Barri Emprende">
          <span className="matcha-brand-mark" aria-hidden="true">B</span>
          <span className="matcha-brand-name">BARRI <span>EMPRENDE</span></span>
        </a>
        <span className="matcha-header-note">NUEVA ETAPA</span>
      </header>
      <section className="matcha-hero" aria-labelledby="site-title">
        <div className="matcha-orbit" aria-hidden="true">
          <span className="matcha-orbit-inner" />
          <span className="matcha-orbit-dot" />
        </div>
        <p className="matcha-eyebrow"><span /> BARRI EMPRENDE <span /></p>
        <h1 id="site-title">
          <span className="matcha-name">Barri</span>
          <span className="matcha-coming">COMING SOON</span>
        </h1>
        <p className="matcha-copy">Estamos preparando algo nuevo para ti.</p>
        <div className="matcha-status">
          <span className="matcha-status-dot" />
          <span>SITIO EN CONSTRUCCIÓN</span>
          <span className="matcha-status-dot" />
        </div>
      </section>
      <footer className="matcha-footer">
        <span>HECHO CON INTENCIÓN</span>
        <span className="matcha-footer-divider" aria-hidden="true">✳</span>
        <span>PRONTO, UNA PAUSA PARA CRECER</span>
      </footer>
    </main>
  );
}
