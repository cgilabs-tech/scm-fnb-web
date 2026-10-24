interface ParsedDecimal {
  coefficient: bigint;
  scale: number;
}

const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;

function parseDecimal(value: unknown): ParsedDecimal | undefined {
  const match = DECIMAL_PATTERN.exec(String(value));
  if (!match) return undefined;
  const fraction = match[3] ?? '';
  const coefficient = BigInt(`${match[2]}${fraction}`) * (match[1] === '-' ? -1n : 1n);
  return { coefficient, scale: fraction.length };
}

function scaledCoefficient(value: ParsedDecimal, scale: number): bigint {
  return value.coefficient * (10n ** BigInt(scale - value.scale));
}

export function decimalSumEquals(left: unknown, right: unknown, expected: unknown): boolean {
  const values = [parseDecimal(left), parseDecimal(right), parseDecimal(expected)];
  if (values.some((value) => !value)) return false;
  const parsed = values as [ParsedDecimal, ParsedDecimal, ParsedDecimal];
  const scale = Math.max(...parsed.map((value) => value.scale));
  return scaledCoefficient(parsed[0], scale) + scaledCoefficient(parsed[1], scale) === scaledCoefficient(parsed[2], scale);
}

export function isPositiveDecimal(value: unknown): boolean {
  const parsed = parseDecimal(value);
  return Boolean(parsed && parsed.coefficient > 0n);
}

export function isNonNegativeDecimal(value: unknown): boolean {
  const parsed = parseDecimal(value);
  return Boolean(parsed && parsed.coefficient >= 0n);
}
