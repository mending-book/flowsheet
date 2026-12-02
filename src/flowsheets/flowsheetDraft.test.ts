import { describe, expect, it } from "vitest";
import type { Item } from "../bundle";
import { Fraction } from "../fraction";
import { pickaxe, stick } from "../testing/woodworking";
import { flowsheetFromDraft } from "./flowsheetDraft";

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

const items: Item[] = [
	{ id: stick, name: "Stick", unit: "pieces" },
	{ id: pickaxe, name: "Wooden Pickaxe", unit: "pieces" },
];

describe("flowsheetFromDraft", () => {
	it("sets up the Flowsheet with its name, mode, and rate unit, and each Target's Item and amount", () => {
		expect(
			flowsheetFromDraft(items, {
				name: "  Tools ",
				mode: "rate",
				rateUnit: "hour",
				targets: [
					{ item: { id: pickaxe }, amount: "2.5" },
					{ item: { id: stick }, amount: " 60" },
				],
			}),
		).toEqual({
			setup: {
				name: "Tools",
				mode: "rate",
				rateUnit: "hour",
				targets: [
					{ item: pickaxe, amount: decimal("2.5") },
					{ item: stick, amount: Fraction.of(60) },
				],
			},
			newItems: [],
		});
	});

	it("says which Targets have an amount that isn't a whole number above 0 in total mode, or a number above 0 in rate mode", () => {
		const draft = (mode: "total" | "rate", amounts: string[]) => ({
			name: "",
			mode,
			rateUnit: "minute" as const,
			targets: amounts.map((amount) => ({ item: { id: stick }, amount })),
		});

		expect(
			flowsheetFromDraft(items, draft("total", ["1", "0.5", "0", "", "x"])),
		).toEqual({ problems: [1, 2, 3, 4] });
		expect(
			flowsheetFromDraft(items, draft("rate", ["0.5", "0", "", "-1", "2"])),
		).toEqual({ problems: [1, 2, 3] });
	});

	it("adds a new Item for each name its Targets give, with an ID made from the name that no other Item has, and one Item for names that make the same ID", () => {
		const withOre: Item[] = [
			...items,
			{ id: "raw_iron", name: "Iron Ore", unit: "pieces" },
		];

		expect(
			flowsheetFromDraft(withOre, {
				name: "",
				mode: "total",
				rateUnit: "minute",
				targets: [
					{ item: { newName: " Raw Iron " }, amount: "2" },
					{ item: { id: stick }, amount: "4" },
					{ item: { newName: "Brass" }, amount: "1" },
					{ item: { newName: "raw iron" }, amount: "3" },
				],
			}),
		).toEqual({
			setup: {
				name: "",
				mode: "total",
				rateUnit: "minute",
				targets: [
					{ item: "raw_iron_2", amount: Fraction.of(2) },
					{ item: stick, amount: Fraction.of(4) },
					{ item: "brass", amount: Fraction.of(1) },
					{ item: "raw_iron_2", amount: Fraction.of(3) },
				],
			},
			newItems: [
				{ id: "raw_iron_2", name: "Raw Iron", unit: "pieces" },
				{ id: "brass", name: "Brass", unit: "pieces" },
			],
		});
	});
});
