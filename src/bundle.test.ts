import { describe, expect, it } from "vitest";
import {
	addRecipe,
	type Bundle,
	choosableOutputs,
	defaultRecipe,
	deleteRecipe,
	emptyBundle,
	expandItem,
	type ItemId,
	type Recipe,
	replaceRecipe,
	setDefaultRecipe,
} from "./bundle";

const crushedZinc = "create:crushed_raw_zinc";
const zincIngot = "create:zinc_ingot";
const zincNugget = "create:zinc_nugget";
const ironNugget = "minecraft:iron_nugget";
const ironIngot = "minecraft:iron_ingot";

function recipe(
	machine: string,
	ingredients: [ItemId, number][],
	outputs: [ItemId, number][],
): Recipe {
	return {
		machine,
		ingredients: ingredients.map(([item, amount]) => ({ item, amount })),
		outputs: outputs.map(([item, amount]) => ({ item, amount })),
	};
}

/** Two ways each to make Zinc Ingots, Zinc Nuggets, and Iron Nuggets. */
const zinc: Bundle = [
	recipe("Furnace", [[crushedZinc, 1]], [[zincIngot, 1]]),
	recipe("Crafting Table", [[zincNugget, 9]], [[zincIngot, 1]]),
	recipe(
		"Washing",
		[[crushedZinc, 1]],
		[
			[zincNugget, 9],
			[ironNugget, 1],
		],
	),
	recipe("Crafting Table", [[zincIngot, 1]], [[zincNugget, 9]]),
	recipe("Crafting Table", [[ironIngot, 1]], [[ironNugget, 9]]),
].reduce(addRecipe, emptyBundle);
const [smelt, packNuggets, wash, unpackIngot, unpackIronIngot] = [
	0, 1, 2, 3, 4,
];

/** The Flowsheet each test expands Items in. */
const flowsheet = 0;

/**
 * `bundle` with `item` expanded into Stream 1 of it, in the Flowsheet, with the
 * Recipe at index `recipe`. Its Ingredients draw from their Items' first Streams.
 */
function expand(bundle: Bundle, item: ItemId, recipe: number): Bundle {
	return expandItem(bundle, flowsheet, { item, stream: 1 }, recipe, {});
}

describe("Default Recipe", () => {
	it("is the first Recipe that makes the Item, until the player chooses one", () => {
		expect(defaultRecipe(zinc, zincIngot)).toBe(smelt);
		expect(defaultRecipe(zinc, zincNugget)).toBe(wash);
	});

	it("is missing for an Item no Recipe makes", () => {
		expect(defaultRecipe(zinc, crushedZinc)).toBeUndefined();
	});

	it("is the Recipe the player picked when expanding the Item", () => {
		const expanded = expand(zinc, zincIngot, packNuggets);

		expect(expanded.flowsheets[flowsheet]?.processes).toEqual([
			{ recipe: packNuggets, item: zincIngot, stream: 1, draws: {} },
		]);
		expect(defaultRecipe(expanded, zincIngot)).toBe(packNuggets);
	});

	it("is the Recipe the player chose most recently, in a Flowsheet or as default", () => {
		const pickedThenSet = setDefaultRecipe(
			expand(zinc, zincIngot, packNuggets),
			zincIngot,
			smelt,
		);
		const setThenPicked = expand(
			setDefaultRecipe(zinc, zincIngot, packNuggets),
			zincIngot,
			smelt,
		);

		expect(defaultRecipe(pickedThenSet, zincIngot)).toBe(smelt);
		expect(defaultRecipe(setThenPicked, zincIngot)).toBe(smelt);
	});

	it("stays when the player expands an Item that a Process fills already", () => {
		const expanded = expand(zinc, zincIngot, packNuggets);
		const setAsDefault = setDefaultRecipe(expanded, zincIngot, smelt);

		expect(
			defaultRecipe(expand(setAsDefault, zincIngot, packNuggets), zincIngot),
		).toBe(smelt);
	});

	it("can be a Recipe with several Outputs, for each Output Item separately", () => {
		const unpacked = setDefaultRecipe(
			setDefaultRecipe(zinc, zincNugget, unpackIngot),
			ironNugget,
			unpackIronIngot,
		);
		const washed = setDefaultRecipe(unpacked, zincNugget, wash);

		expect(defaultRecipe(washed, zincNugget)).toBe(wash);
		expect(defaultRecipe(washed, ironNugget)).toBe(unpackIronIngot);
	});

	it("is picked for the Item expanded, not for the Process's Byproducts", () => {
		const unpacked = setDefaultRecipe(zinc, ironNugget, unpackIronIngot);
		const expanded = expand(unpacked, zincNugget, wash);

		expect(defaultRecipe(expanded, zincNugget)).toBe(wash);
		expect(defaultRecipe(expanded, ironNugget)).toBe(unpackIronIngot);
	});

	it("can't be a Recipe that doesn't make the Item", () => {
		expect(setDefaultRecipe(zinc, zincIngot, wash)).toEqual(zinc);
	});

	it("goes back to the first Recipe that makes the Item when it is deleted", () => {
		const chosen = setDefaultRecipe(zinc, zincIngot, packNuggets);

		expect(defaultRecipe(deleteRecipe(chosen, packNuggets), zincIngot)).toBe(
			smelt,
		);
	});

	it("stays the same Recipe when a Recipe before it is deleted", () => {
		const chosen = setDefaultRecipe(zinc, zincNugget, unpackIngot);
		const deleted = deleteRecipe(chosen, smelt);

		// Every Recipe after Smelting moves up one place.
		expect(deleted.recipes[unpackIngot - 1]).toEqual(zinc.recipes[unpackIngot]);
		expect(defaultRecipe(deleted, zincNugget)).toBe(unpackIngot - 1);
	});

	it("goes back to the first Recipe that makes the Item when it is edited to no longer make it", () => {
		const chosen = setDefaultRecipe(zinc, zincNugget, unpackIngot);
		const edited = replaceRecipe(
			chosen,
			unpackIngot,
			recipe("Crafting Table", [[ironIngot, 1]], [[ironNugget, 9]]),
		);

		expect(defaultRecipe(edited, zincNugget)).toBe(wash);
	});
});

describe("Output Items with a Default Recipe to choose", () => {
	it("are the Outputs more than one Recipe makes, split by whether the Recipe is their Default Recipe", () => {
		const unpacked = setDefaultRecipe(zinc, zincNugget, unpackIngot);

		expect(choosableOutputs(unpacked, wash)).toEqual({
			defaultFor: [ironNugget],
			notDefaultFor: [zincNugget],
		});
	});

	it("leave out an Item that only one Recipe makes", () => {
		const brass = "create:brass_ingot";
		const mixing = recipe(
			"Mixing (Heated)",
			[[zincIngot, 1]],
			[
				[brass, 2],
				[zincNugget, 1],
			],
		);

		expect(choosableOutputs(addRecipe(zinc, mixing), 5)).toEqual({
			defaultFor: [],
			notDefaultFor: [zincNugget],
		});
	});
});
