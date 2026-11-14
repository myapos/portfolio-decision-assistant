import { Decimal } from 'decimal.js';

const plainDecimalPattern = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
const ExactDecimalValue = Decimal.clone({
  precision: 160,
  rounding: Decimal.ROUND_HALF_EVEN,
});

/**
 * Project-owned exact base-10 value.
 *
 * Keep the underlying decimal library private so domain and application code
 * do not become coupled to a replaceable implementation detail.
 */
export class ExactDecimal {
  readonly #value: Decimal;

  private constructor(value: Decimal) {
    this.#value = value;
    Object.freeze(this);
  }

  static from(value: string): ExactDecimal {
    if (!plainDecimalPattern.test(value)) {
      throw new TypeError('Invalid plain decimal value');
    }

    return new ExactDecimal(new ExactDecimalValue(value));
  }

  multiply(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(this.#value.times(other.#value));
  }

  add(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(this.#value.plus(other.#value));
  }

  subtract(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(this.#value.minus(other.#value));
  }

  divide(other: ExactDecimal, decimalPlaces: number): ExactDecimal {
    if (!Number.isInteger(decimalPlaces) || decimalPlaces < 0) {
      throw new TypeError('Decimal places must be a non-negative integer');
    }
    if (other.isZero()) throw new RangeError('Cannot divide by zero');
    return new ExactDecimal(
      this.#value
        .dividedBy(other.#value)
        .toDecimalPlaces(decimalPlaces, Decimal.ROUND_HALF_EVEN),
    );
  }

  shiftDecimalPlaces(decimalPlaces: number): ExactDecimal {
    if (!Number.isInteger(decimalPlaces)) {
      throw new TypeError('Decimal places must be an integer');
    }
    const decimalShift = new ExactDecimalValue(10).pow(decimalPlaces);
    return new ExactDecimal(this.#value.times(decimalShift));
  }

  equals(other: ExactDecimal): boolean {
    return this.#value.equals(other.#value);
  }

  isZero(): boolean {
    return this.#value.isZero();
  }

  isPositive(): boolean {
    return this.#value.isPositive() && !this.#value.isZero();
  }

  isNegative(): boolean {
    return this.#value.isNegative() && !this.#value.isZero();
  }

  isGreaterThanOrEqualTo(other: ExactDecimal): boolean {
    return this.#value.greaterThanOrEqualTo(other.#value);
  }

  toString(): string {
    return this.#value.isZero() ? '0' : this.#value.toFixed();
  }

  toJSON(): string {
    return this.toString();
  }
}
