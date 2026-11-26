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
		const fraction = Fraction.parseDecimal(String(n));
		if (!fraction) throw new RangeError(`${n} isn't a plain decimal number`);
		return fraction;
	}

	/**
	 * The number `toString` writes as `text`, such as `3` or `7/2`; or null when
	 * `text` isn't written that way, for example `6/2` or `-1`.
	 */
	static parse(text: string): Fraction | null {
		const match = /^(\d+)(?:\/(\d+))?$/.exec(text);
		if (!match || match[2] === "0") return null;
		const parsed = Fraction.reduced(
			BigInt(match[1] ?? ""),
			BigInt(match[2] ?? 1),
		);
		return parsed.toString() === text ? parsed : null;
	}

	/**
	 * The number written in decimal as `text`, such as `2.5` or `.5`, exactly;
	 * or null when `text` is anything else.
	 */
	static parseDecimal(text: string): Fraction | null {
		const match = /^(\d*)(?:\.(\d*))?$/.exec(text.trim());
		const [, whole = "", decimals = ""] = match ?? [];
		if (!match || whole + decimals === "") return null;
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

	/** The greatest whole number not above this one. */
	floor(): Fraction {
		return this.isWhole() ? this : this.ceil().minus(new Fraction(1n, 1n));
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

	isPositive(): boolean {
		return this.numerator > 0n;
	}

	isNegative(): boolean {
		return this.numerator < 0n;
	}

	isWhole(): boolean {
		return this.denominator === 1n;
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
