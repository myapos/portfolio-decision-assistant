export function formatPortfolioDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function humanize(value: string): string {
  return value.replaceAll('-', ' ');
}
