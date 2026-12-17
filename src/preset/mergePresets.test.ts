import { describe, expect, it } from "vitest";
import type { Recipe } from "../bundle";
import { mergePresets } from "./mergePresets";
import type { Preset } from "./preset";

const oakPlanks = "minecraft:oak_planks";
const birchPlanks = "minecraft:birch_planks";
const stick = "minecraft:stick";
const planks = "#minecraft:planks";

/** Sticks from any Planks. */
const sticksFromPlanks: Recipe = {
	machine: "Crafting Table",
	ingredients: [{ tag: planks, amount: 2 }],
	outputs: [{ item: stick, amount: 4 }],
};

/** Vanilla's Oak Planks and Sticks. */
const vanilla: Preset = {
	items: [
		{ id: oakPlanks, name: "Oak Planks", unit: "pieces" },
		{ id: stick, name: "Stick", unit: "pieces" },
	],
	tags: [{ id: planks, name: "Planks", unit: "pieces", items: [oakPlanks] }],
	recipes: [sticksFromPlanks],
};

describe("mergePresets", () => {
	it("gives a Preset's Items, Tags, and Recipes as they are", () => {
		expect(mergePresets([vanilla])).toEqual(vanilla);
	});

	it("copies a Preset's own Recipes that are alike, as it has them", () => {
		const twice: Preset = {
			...vanilla,
			recipes: [sticksFromPlanks, structuredClone(sticksFromPlanks)],
		};

		expect(mergePresets([twice]).recipes).toEqual([
			sticksFromPlanks,
			sticksFromPlanks,
		]);
	});

	it("gives nothing for no Preset", () => {
		expect(mergePresets([])).toEqual({ items: [], tags: [], recipes: [] });
	});

	it("makes Items with the same ID one, keeping the first Preset's name and unit, and adds the next ones' new Items after", () => {
		const mod: Preset = {
			items: [
				{ id: stick, name: "Wooden Stick", unit: "mB" },
				{ id: birchPlanks, name: "Birch Planks", unit: "pieces" },
			],
			tags: [],
			recipes: [],
		};

		expect(mergePresets([vanilla, mod]).items).toEqual([
			{ id: oakPlanks, name: "Oak Planks", unit: "pieces" },
			{ id: stick, name: "Stick", unit: "pieces" },
			{ id: birchPlanks, name: "Birch Planks", unit: "pieces" },
		]);
	});

	it("makes Tags with the same ID one, with the first Preset's Items, then those the next ones add, and the first one's name and unit", () => {
		const fuel = "#fuel";
		const mod: Preset = {
			items: [
				{ id: birchPlanks, name: "Birch Planks", unit: "pieces" },
				{ id: oakPlanks, name: "Oak Planks", unit: "pieces" },
			],
			tags: [
				{ id: fuel, name: "Fuel", unit: "mB", items: [] },
				{
					id: planks,
					name: "Wooden Planks",
					unit: "mB",
					items: [birchPlanks, oakPlanks],
				},
			],
			recipes: [],
		};

		expect(mergePresets([vanilla, mod]).tags).toEqual([
			{
				id: planks,
				name: "Planks",
				unit: "pieces",
				items: [oakPlanks, birchPlanks],
			},
			{ id: fuel, name: "Fuel", unit: "mB", items: [] },
		]);
	});

	it("keeps Recipes that are exactly alike once: the same Machine, Ingredients, and Outputs, in the same order", () => {
		const twoSticks: Recipe = {
			machine: "Crafting Table",
			ingredients: [
				{ item: oakPlanks, amount: 1 },
				{ item: birchPlanks, amount: 1 },
			],
			outputs: [
				{ item: stick, amount: 2 },
				{ item: oakPlanks, amount: 1, chance: 12.5 },
			],
		};
		const unlike: Recipe[] = [
			{ ...twoSticks, machine: "Mechanical Crafter" },
			{ ...twoSticks, ingredients: twoSticks.ingredients.toReversed() },
			{ ...twoSticks, ingredients: [{ item: oakPlanks, amount: 2 }] },
			{ ...twoSticks, outputs: twoSticks.outputs.toReversed() },
			{ ...twoSticks, outputs: [{ item: stick, amount: 2 }] },
			{
				...twoSticks,
				outputs: [
					{ item: stick, amount: 2 },
					{ item: oakPlanks, amount: 1, chance: 25 },
				],
			},
			// A Tag can have the ID of an Item, and is still something else.
			{ ...sticksFromPlanks, ingredients: [{ item: planks, amount: 2 }] },
		];
		const recipes = (recipes: Recipe[]): Preset => ({
			items: [],
			tags: [],
			recipes,
		});

		expect(
			mergePresets([
				recipes([sticksFromPlanks, twoSticks]),
				recipes([structuredClone(twoSticks), ...unlike]),
				recipes([structuredClone(sticksFromPlanks)]),
			]).recipes,
		).toEqual([sticksFromPlanks, twoSticks, ...unlike]);
	});

	it("gives an Item the Default Recipe of the first Preset that has a choice for it, as that Recipe's place among all", () => {
		const log = "minecraft:oak_log";
		const bamboo = "minecraft:bamboo";
		const planksFromLog: Recipe = {
			machine: "Crafting Table",
			ingredients: [{ item: log, amount: 1 }],
			outputs: [{ item: oakPlanks, amount: 4 }],
		};
		const sticksFromBamboo: Recipe = {
			machine: "Crafting Table",
			ingredients: [{ item: bamboo, amount: 2 }],
			outputs: [{ item: stick, amount: 1 }],
		};
		const first: Preset = {
			items: [
				{ id: oakPlanks, name: "Oak Planks", unit: "pieces" },
				{ id: stick, name: "Stick", unit: "pieces" },
				{ id: log, name: "Oak Log", unit: "pieces" },
			],
			tags: [],
			recipes: [sticksFromPlanks, planksFromLog],
		};
		const second: Preset = {
			items: [
				{ id: bamboo, name: "Bamboo", unit: "pieces" },
				{ id: stick, name: "Stick", unit: "pieces", chosenRecipe: 0 },
				{ id: log, name: "Oak Log", unit: "pieces" },
				{ id: oakPlanks, name: "Oak Planks", unit: "pieces", chosenRecipe: 1 },
			],
			tags: [],
			recipes: [sticksFromBamboo, structuredClone(planksFromLog)],
		};
		const third: Preset = {
			items: [{ id: stick, name: "Stick", unit: "pieces", chosenRecipe: 0 }],
			tags: [],
			recipes: [structuredClone(sticksFromPlanks)],
		};

		expect(mergePresets([first, second, third])).toEqual({
			items: [
				{ id: oakPlanks, name: "Oak Planks", unit: "pieces", chosenRecipe: 1 },
				{ id: stick, name: "Stick", unit: "pieces", chosenRecipe: 2 },
				{ id: log, name: "Oak Log", unit: "pieces" },
				{ id: bamboo, name: "Bamboo", unit: "pieces" },
			],
			tags: [],
			recipes: [sticksFromPlanks, planksFromLog, sticksFromBamboo],
		});
	});
});
