const currencyCodePattern = /^[A-Z]{3}$/;

export class CurrencyCode {
  readonly #value: string;

  private constructor(value: string) {
    this.#value = value;
    Object.freeze(this);
  }

  static from(value: string): CurrencyCode {
    if (!currencyCodePattern.test(value)) {
      throw new TypeError('Invalid ISO-style currency code');
    }

    return new CurrencyCode(value);
  }

  equals(other: CurrencyCode): boolean {
    return this.#value === other.#value;
  }

  toString(): string {
    return this.#value;
  }

  toJSON(): string {
    return this.#value;
  }
}
