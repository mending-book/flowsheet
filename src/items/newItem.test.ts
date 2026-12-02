import { describe, expect, it } from "vitest";
import type { Item } from "../bundle";
import { log, planks } from "../testing/woodworking";
import { newItemOutcome, sameNamedItem } from "./newItem";

const items: Item[] = [
	{ id: log, name: "Oak Log", unit: "pieces" },
	{ id: planks, name: "Oak Planks", unit: "pieces" },
	{ id: "iron_ingot", name: "Iron Ingot", unit: "pieces" },
];

describe("a new Item from the New Item popup", () => {
	it("gets an ID made from its name when none is typed", () => {
		expect(
			newItemOutcome(items, { name: "Raw Iron", id: " ", unit: "pieces" }),
		).toEqual({ add: { id: "raw_iron", name: "Raw Iron", unit: "pieces" } });
	});

	it("keeps the ID and the unit typed, without the spaces around them", () => {
		expect(
			newItemOutcome(items, {
				name: " Molten Iron ",
				id: " tconstruct:molten_iron ",
				unit: "mB",
			}),
		).toEqual({
			add: { id: "tconstruct:molten_iron", name: "Molten Iron", unit: "mB" },
		});
	});

	it("needs a name, even with an ID", () => {
		expect(
			newItemOutcome(items, { name: " ", id: "raw_iron", unit: "pieces" }),
		).toEqual({ problem: "name" });
	});

	it("opens the Item that has the typed ID instead of adding one", () => {
		expect(
			newItemOutcome(items, { name: "Planks", id: planks, unit: "pieces" }),
		).toEqual({ existing: planks });
	});

	it("is still added when another Item has its name, with a numbered ID", () => {
		expect(
			newItemOutcome(items, { name: "Iron Ingot", id: "", unit: "pieces" }),
		).toEqual({
			add: { id: "iron_ingot_2", name: "Iron Ingot", unit: "pieces" },
		});
	});
});

describe("the Item a new Item's name matches", () => {
	it("is the first Item of that display name, ignoring case and spaces around it", () => {
		expect(sameNamedItem(items, " oak planks ")).toBe(items[1]);
	});

	it("matches the ID an Item without a name shows instead", () => {
		const unnamed: Item = { id: "raw_iron", name: "", unit: "pieces" };

		expect(sameNamedItem([unnamed], "Raw_Iron")).toBe(unnamed);
	});

	it("is missing while no Item has the name, or no name is typed", () => {
		expect(sameNamedItem(items, "Oak")).toBeUndefined();
		expect(sameNamedItem(items, " ")).toBeUndefined();
	});
});
