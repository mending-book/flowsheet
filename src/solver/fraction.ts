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
