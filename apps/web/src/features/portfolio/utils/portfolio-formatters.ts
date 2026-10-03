export function formatPortfolioDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function humanize(value: string): string {
  return value.replaceAll('-', ' ');
}

/**
 * Round an exact wire decimal for display without converting the financial
 * value to a binary floating-point number.
 */
export function formatPortfolioMoney(
  value: string,
  currency: string,
  locale?: string,
): string {
  const fractionDigits = currencyFractionDigits(currency, locale);
  const match = value.match(/^(-?)(\d+)(?:\.(\d+))?$/u);
  if (match === null) return value;

  const [, sign = '', integer = '0', fraction = ''] = match;
  const factor = 10n ** BigInt(fractionDigits);
  const keptFraction = fraction
    .slice(0, fractionDigits)
    .padEnd(fractionDigits, '0');
  let minorUnits = BigInt(integer) * factor + BigInt(keptFraction || '0');
  if ((fraction[fractionDigits] ?? '0') >= '5') minorUnits += 1n;

  const roundedInteger = minorUnits / factor;
  const roundedFraction = (minorUnits % factor)
    .toString()
    .padStart(fractionDigits, '0');
  const formattedInteger = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    useGrouping: true,
  }).format(roundedInteger);

  if (fractionDigits === 0) return `${sign}${formattedInteger}`;
  return `${sign}${formattedInteger}${decimalSeparator(locale)}${roundedFraction}`;
}

function currencyFractionDigits(currency: string, locale?: string): number {
  try {
    return (
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

function decimalSeparator(locale?: string): string {
  return (
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: 1,
    })
      .formatToParts(1.1)
      .find(({ type }) => type === 'decimal')?.value ?? '.'
  );
}
