'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="status-page">
      <div className="status-card" role="alert">
        <div className="status-code">Oops</div>
        <h1 className="status-title">Ceva nu a funcționat</h1>
        <p className="status-text">
          A apărut o eroare neașteptată. Încearcă din nou — dacă problema persistă, revino în câteva minute.
        </p>
        <div className="status-actions">
          <button type="button" className="status-btn primary" onClick={() => unstable_retry()}>
            Reîncearcă
          </button>
          <Link href="/" className="status-btn">
            Pagina principală
          </Link>
        </div>
      </div>
    </main>
  );
}
