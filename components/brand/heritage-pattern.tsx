export function HeritagePattern({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 480 480"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="jali" x="0" y="0" width="120" height="120" patternUnits="userSpaceOnUse">
          <path d="M60 10 L72 48 L110 60 L72 72 L60 110 L48 72 L10 60 L48 48 Z" stroke="currentColor" strokeWidth="1" />
          <circle cx="60" cy="60" r="10" stroke="currentColor" strokeWidth="1" />
          <path d="M0 0 L24 24 M120 0 L96 24 M0 120 L24 96 M120 120 L96 96" stroke="currentColor" strokeWidth="0.75" />
          <rect x="54" y="54" width="12" height="12" transform="rotate(45 60 60)" stroke="currentColor" strokeWidth="0.75" />
        </pattern>
      </defs>
      <rect width="480" height="480" fill="url(#jali)" />
    </svg>
  );
}
