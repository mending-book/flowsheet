import { describe, expect, it } from "vitest";
import { fieldAmount, formatAmount } from "./format";
import { Fraction } from "./fraction";

function ratio(numerator: number, denominator: number): Fraction {
	return Fraction.of(numerator).dividedBy(Fraction.of(denominator));
}

describe("an amount the player reads", () => {
	it.each([
		["a whole number", Fraction.of(64), "64"],
		["0", Fraction.zero, "0"],
		["a decimal of up to two places", ratio(5, 2), "2.5"],
		["an amount below 0.1 that needs more places", ratio(1, 250), "0.004"],
	])("shows %s as it is", (_, amount, text) => {
		expect(formatAmount(amount)).toBe(text);
	});

	it.each([
		["to two decimal places", ratio(10, 9), "≈1.11"],
		["half up", ratio(1, 8), "≈0.13"],
		["up to the next whole number", ratio(99_999, 1000), "≈100"],
		[
			"to two significant digits when below 0.1, so it doesn't show as 0",
			ratio(1, 360),
			"≈0.0028",
		],
	])("rounds %s, marked with ≈", (_, amount, text) => {
		expect(formatAmount(amount)).toBe(text);
	});
});

describe("an amount in a field the player edits", () => {
	it.each([
		["a whole number", Fraction.of(30), "30"],
		["a decimal of any length", ratio(1, 8), "0.125"],
	])("is written out in full for %s", (_, amount, text) => {
		expect(fieldAmount(amount)).toEqual({ text, approximate: false });
	});

	it("is rounded as the player reads it when no decimal can write it", () => {
		expect(fieldAmount(ratio(1, 60))).toEqual({
			text: "0.017",
			approximate: true,
		});
	});
});
