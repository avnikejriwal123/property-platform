// Text logo "Aangan" (Fraunces) with a small courtyard-arch mark.
export function ArchMark({ size = 26 }) {
  return (
    <svg className="arch-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M6 27V15a10 10 0 0 1 20 0v12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 27V16.5a4 4 0 0 1 8 0V27z" fill="var(--c-primary)" />
      <path d="M3 27h26" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
export default function Logo() { return <span className="logo"><ArchMark /><span className="logo-word">Aangan</span></span>; }
