import './auth.css';

// Giris ekranlarinin ana dugmesi: gonderirken daralip donen halkaya, basarida tike donusur (state: useSubmit).
// Gonderirken disabled yapilmaz ki klavye odagi kaybolmasin; ikinci gonderimi useSubmit engeller.
export default function SubmitButton({ state, busyLabel, disabled, children }) {
  const active = state !== 'idle';
  return (
    <button
      className="btn btn-primary submit-btn"
      data-state={state}
      disabled={disabled && !active}
      aria-disabled={active || undefined}
      aria-label={active ? (state === 'done' ? 'Tamam' : busyLabel) : undefined}
    >
      <span className="submit-text">{children}</span>
      {/* yalnizca hareketi azalt acikken gorunur */}
      <span className="submit-still">{busyLabel}</span>
      <svg className="submit-ring" viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="11" pathLength="1" />
        <path d="M9 14.4l3.5 3.5 6.6-7.2" pathLength="1" />
      </svg>
    </button>
  );
}
