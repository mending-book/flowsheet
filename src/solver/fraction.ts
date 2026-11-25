/**
 * An exact rational number. The solver keeps every amount as one, never as a
 * floating-point number, so rounding up is never thrown off by an error such
 * as 3.0000000000000004 (ADR-0003).
 */
export class Fraction {
	static readonly zero = new Fraction(0n, 1n);

	/** Always in lowest terms, with a positive denominator. */
	private constructor(
		readonly numerator: bigint,
		readonly denominator: bigint,
	) {}

	/** The whole number `n`, which must be a safe integer. */
	static of(n: number): Fraction {
		if (!Number.isSafeInteger(n))
			throw new RangeError(`${n} isn't a whole number`);
		return new Fraction(BigInt(n), 1n);
	}

	/**
	 * The number `n` exactly as it is written in decimal: 0.1 is 1/10, not the
	 * floating-point number nearest it. `n` must not be below 0, and must be
	 * written without an exponent, as numbers from 0.000001 up are.
	 */
	static ofDecimal(n: number): Fraction {
		const match = /^(\d+)(?:\.(\d+))?$/.exec(String(n));
		if (!match) throw new RangeError(`${n} isn't a plain decimal number`);
		const [, whole = "", decimals = ""] = match;
		return Fraction.reduced(
			BigInt(whole + decimals),
			10n ** BigInt(decimals.length),
		);
	}

	private static reduced(numerator: bigint, denominator: bigint): Fraction {
		if (denominator === 0n) throw new RangeError("Division by zero");
		const sign = denominator < 0n ? -1n : 1n;
		const divisor = gcd(numerator, denominator);
		return new Fraction(
			(sign * numerator) / divisor,
			(sign * denominator) / divisor,
		);
	}

	plus(other: Fraction): Fraction {
		return Fraction.reduced(
			this.numerator * other.denominator + other.numerator * this.denominator,
			this.denominator * other.denominator,
		);
	}

	minus(other: Fraction): Fraction {
		return this.plus(new Fraction(-other.numerator, other.denominator));
	}

	times(other: Fraction): Fraction {
		return Fraction.reduced(
			this.numerator * other.numerator,
			this.denominator * other.denominator,
		);
	}

	dividedBy(other: Fraction): Fraction {
		return Fraction.reduced(
			this.numerator * other.denominator,
			this.denominator * other.numerator,
		);
	}

	/** The least whole number not below this one. */
	ceil(): Fraction {
		const quotient = this.numerator / this.denominator;
		const rounded =
			quotient * this.denominator < this.numerator ? quotient + 1n : quotient;
		return new Fraction(rounded, 1n);
	}

	isZero(): boolean {
		return this.numerator === 0n;
	}

	/**
	 * Written in decimal, rounded half away from zero to at most `places`
	 * decimal places: 1/3 to 2 places is `0.33`, 9/2 is `4.5`, and 3 is `3`.
	 */
	toDecimal(places: number): string {
		const scale = 10n ** BigInt(places);
		const scaled = this.numerator * scale;
		const size = scaled < 0n ? -scaled : scaled;
		const remainder = size % this.denominator;
		const rounded =
			size / this.denominator + (2n * remainder >= this.denominator ? 1n : 0n);
		const sign = scaled < 0n && rounded !== 0n ? "-" : "";
		const decimals = `${rounded % scale}`
			.padStart(places, "0")
			.replace(/0+$/, "");
		return `${sign}${rounded / scale}${decimals && `.${decimals}`}`;
	}

	isPositive(): boolean {
		return this.numerator > 0n;
	}

	/** Written as a whole number, such as `3`, or as `7/2`. */
	toString(): string {
		return this.denominator === 1n
			? `${this.numerator}`
			: `${this.numerator}/${this.denominator}`;
	}
}

function gcd(a: bigint, b: bigint): bigint {
	let [x, y] = [a < 0n ? -a : a, b < 0n ? -b : b];
	while (y !== 0n) [x, y] = [y, x % y];
	return x;
}
