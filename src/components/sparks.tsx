export function Sparks({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`sparks ${className}`}
      viewBox="0 0 34 42"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M9 15 4 3M16 22 30 11M17 33l15 3" />
    </svg>
  );
}
