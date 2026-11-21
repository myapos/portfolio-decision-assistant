export function PortfolioPositionDetail({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-1 wrap-break-word font-medium tabular-nums">{value}</dd>
    </div>
  );
}
