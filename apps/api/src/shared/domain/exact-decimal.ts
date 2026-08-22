import { Decimal } from 'decimal.js';

const plainDecimalPattern = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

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

    return new ExactDecimal(new Decimal(value));
  }

  multiply(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(this.#value.times(other.#value));
  }

  equals(other: ExactDecimal): boolean {
    return this.#value.equals(other.#value);
  }

  isZero(): boolean {
    return this.#value.isZero();
  }

  toString(): string {
    return this.#value.isZero() ? '0' : this.#value.toFixed();
  }

  toJSON(): string {
    return this.toString();
  }
}
