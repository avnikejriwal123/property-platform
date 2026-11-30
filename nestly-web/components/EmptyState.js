// A simple line drawing of a courtyard (same style as the intro) with a calm, kind message.
export function CourtyardLine({ size = 150 }) {
  return (
    <svg className="court-line" width={size} height={size * 0.72} viewBox="0 0 200 144" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 118V62a26 26 0 0 1 52 0v56M128 118V62a26 26 0 0 1 52 0v56" opacity=".55" />
      <path d="M62 118V50a38 38 0 0 1 76 0v68" />
      <path d="M8 118h184" />
      <ellipse cx="100" cy="132" rx="42" ry="7" opacity=".5" /><ellipse cx="100" cy="132" rx="20" ry="3.5" opacity=".5" />
      <path d="M92 108h16l-3 10H95zM100 106V92M100 98c-6-2-9-6-9-11 6 0 9 4 9 11zM100 96c6-2 9-6 9-11-6 0-9 4-9 11z" stroke="var(--c-primary)" />
    </svg>
  );
}
export default function EmptyState({ title, text, children }) {
  return (
    <div className="empty-state" role="status">
      <CourtyardLine />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}
