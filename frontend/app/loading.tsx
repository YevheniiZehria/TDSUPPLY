export default function Loading() {
  return (
    <div className="status-page" aria-busy="true" aria-live="polite">
      <div className="page-spinner" role="status" aria-label="Se încarcă" />
    </div>
  );
}
