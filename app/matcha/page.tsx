export default function MatchaComingSoonPage() {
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
        <span className="matcha-header-note">UN NUEVO RITUAL</span>
      </header>
      <section className="matcha-hero" aria-labelledby="matcha-title">
        <div className="matcha-orbit" aria-hidden="true">
          <span className="matcha-orbit-inner" />
          <span className="matcha-orbit-dot" />
        </div>
        <p className="matcha-eyebrow"><span /> MATCHA · MUY PRONTO <span /></p>
        <h1 id="matcha-title">
          <span className="matcha-name">Mariana</span>
          <span className="matcha-coming">COMING SOON</span>
        </h1>
        <p className="matcha-copy">Un nuevo ritual está tomando forma.</p>
        <div className="matcha-status">
          <span className="matcha-status-dot" />
          <span>RITUAL EN CONSTRUCCIÓN</span>
          <span className="matcha-status-dot" />
        </div>
      </section>
      <footer className="matcha-footer">
        <span>HECHO CON INTENCIÓN</span>
        <span className="matcha-footer-divider" aria-hidden="true">✳</span>
        <span>PRONTO, UNA PAUSA PARA TI</span>
      </footer>
    </main>
  );
}
