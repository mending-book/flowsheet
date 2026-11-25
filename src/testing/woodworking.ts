import {
	addRecipe,
	type Bundle,
	emptyBundle,
	type Flowsheet,
	type ItemId,
	type Recipe,
} from "../bundle";

export const log = "minecraft:oak_log";
export const planks = "minecraft:oak_planks";
export const stick = "minecraft:stick";
export const pickaxe = "minecraft:wooden_pickaxe";
export const sword = "minecraft:wooden_sword";

export function crafting(
	ingredients: [ItemId, number][],
	outputs: [ItemId, number][],
): Recipe {
	return {
		machine: "Crafting Table",
		ingredients: ingredients.map(([item, amount]) => ({ item, amount })),
		outputs: outputs.map(([item, amount]) => ({ item, amount })),
	};
}

/** The vanilla wooden tools, each Recipe at the index named below. */
export const woodworking = [
	crafting([[log, 1]], [[planks, 4]]),
	crafting([[planks, 2]], [[stick, 4]]),
	crafting(
		[
			[planks, 3],
			[stick, 2],
		],
		[[pickaxe, 1]],
	),
	crafting(
		[
			[planks, 2],
			[stick, 1],
		],
		[[sword, 1]],
	),
];
export const [makePlanks, makeSticks, makePickaxe, makeSword] = [0, 1, 2, 3];

/** A Bundle of `recipes` whose one Flowsheet is `flowsheet`. */
export function bundleOf(recipes: Recipe[], flowsheet: Flowsheet): Bundle {
	const bundle = recipes.reduce(addRecipe, emptyBundle);
	return { ...bundle, flowsheets: [flowsheet] };
}

/** One wooden pickaxe, made from Logs through Planks and Sticks. */
export const pickaxeFlowsheet: Flowsheet = {
	targets: [{ item: pickaxe, amount: 1 }],
	processes: [
		{ recipe: makePickaxe, item: pickaxe },
		{ recipe: makeSticks, item: stick },
		{ recipe: makePlanks, item: planks },
	],
};
