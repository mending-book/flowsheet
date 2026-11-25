import type { Fraction } from "./fraction";

/** Marks an amount that is shown rounded. */
export const approximately = "≈";

/**
 * `amount` as the player reads it: rounded half up to two decimal places, or
 * below 0.1 to two significant digits, so a small amount doesn't show as 0.
 * A rounded amount is marked with ≈. `amount` must not be below 0.
 */
export function formatAmount(amount: Fraction): string {
	const { text, approximate } = rounded(amount);
	return approximate ? `${approximately}${text}` : text;
}

/**
 * `amount` as a field the player edits shows it: written out in full when a
 * decimal can write it, otherwise rounded as `formatAmount` rounds it, with
 * `approximate` set. `amount` must not be below 0.
 */
export function fieldAmount(amount: Fraction): {
	text: string;
	approximate: boolean;
} {
	const places = placesInFull(amount.denominator);
	if (places === null) return rounded(amount);
	const scaled =
		(amount.numerator * 10n ** BigInt(places)) / amount.denominator;
	return { text: decimal(scaled, places), approximate: false };
}

function rounded(amount: Fraction): { text: string; approximate: boolean } {
	const { numerator, denominator } = amount;
	let places = 2;
	// Below 0.1, one more place until two significant digits show.
	while (
		numerator !== 0n &&
		numerator * 10n ** BigInt(places) < 10n * denominator
	) {
		places++;
	}
	const scaled = numerator * 10n ** BigInt(places);
	return {
		text: decimal((2n * scaled + denominator) / (2n * denominator), places),
		approximate: scaled % denominator !== 0n,
	};
}

/**
 * How many decimal places write a fraction with `denominator` in lowest terms
 * in full, or null when no number of places does, as for 1/3.
 */
function placesInFull(denominator: bigint): number | null {
	let rest = denominator;
	let twos = 0;
	let fives = 0;
	for (; rest % 2n === 0n; rest /= 2n) twos++;
	for (; rest % 5n === 0n; rest /= 5n) fives++;
	return rest === 1n ? Math.max(twos, fives) : null;
}

/** `scaled` divided by 10 to the power of `places`, as a decimal without trailing zeros. */
function decimal(scaled: bigint, places: number): string {
	const digits = scaled.toString().padStart(places + 1, "0");
	const whole = digits.slice(0, digits.length - places);
	const decimals = digits.slice(digits.length - places).replace(/0+$/, "");
	return decimals ? `${whole}.${decimals}` : whole;
}
