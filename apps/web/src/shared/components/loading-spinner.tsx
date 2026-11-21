export function LoadingSpinner({
  className = '',
}: {
  readonly className?: string;
}) {
  return <span aria-hidden="true" className={`loading-spinner ${className}`} />;
}
