import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="status-page">
      <div className="status-card">
        <div className="status-code">404</div>
        <h1 className="status-title">Pagina nu a fost găsită</h1>
        <p className="status-text">Linkul accesat nu există sau a fost mutat.</p>
        <div className="status-actions">
          <Link href="/catalog" className="status-btn primary">
            Vezi catalogul
          </Link>
          <Link href="/" className="status-btn">
            Pagina principală
          </Link>
        </div>
      </div>
    </main>
  );
}
