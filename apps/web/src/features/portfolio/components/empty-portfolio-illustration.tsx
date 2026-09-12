export function EmptyPortfolioIllustration() {
  return (
    <svg
      aria-hidden="true"
      className="mx-auto h-auto w-full max-w-64 text-accent"
      fill="none"
      viewBox="0 0 256 190"
    >
      <rect
        className="fill-subtle stroke-border"
        height="156"
        rx="24"
        width="224"
        x="16"
        y="17"
      />
      <path
        className="stroke-border"
        d="M48 136h160M48 106h160M48 76h160"
        strokeDasharray="4 7"
        strokeLinecap="round"
      />
      <path
        className="stroke-current"
        d="m48 130 34-24 31 8 34-42 27 12 34-31"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="4"
      />
      <circle className="fill-surface stroke-current" cx="208" cy="53" r="7" />
      <circle className="fill-surface stroke-current" cx="48" cy="130" r="7" />
      <rect
        className="fill-surface stroke-border"
        height="26"
        rx="8"
        width="84"
        x="86"
        y="151"
      />
      <path
        className="stroke-muted-foreground"
        d="M104 164h48"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </svg>
  );
}
