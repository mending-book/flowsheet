import {
	addRecipe,
	type Bundle,
	emptyBundle,
	emptyFlowsheet,
	type Flowsheet,
	type ItemId,
	type Process,
	type Recipe,
	type Target,
} from "../bundle";
import { Fraction } from "../fraction";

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

/** A Stream, written as its Item and its number among that Item's Streams. */
export type StreamTuple = [ItemId, number];

/** A Target of `amount` that draws from `stream`. */
export function target(
	[item, stream]: StreamTuple,
	amount: number | Fraction,
): Target {
	return {
		item,
		stream,
		amount: typeof amount === "number" ? Fraction.of(amount) : amount,
	};
}

/**
 * A Process of the Recipe at index `recipe`, added to fill `stream`, whose
 * Ingredients draw from `draws`.
 */
export function fills(
	recipe: number,
	[item, stream]: StreamTuple,
	draws: StreamTuple[],
): Process {
	return { recipe, item, stream, draws: Object.fromEntries(draws) };
}

/**
 * A Bundle of `recipes` whose one Flowsheet is `flowsheet`, in total mode
 * unless it says otherwise.
 */
export function bundleOf(
	recipes: Recipe[],
	flowsheet: Partial<Flowsheet>,
): Bundle {
	const bundle = recipes.reduce(addRecipe, emptyBundle);
	return { ...bundle, flowsheets: [{ ...emptyFlowsheet, ...flowsheet }] };
}

/** The wooden pickaxe, each Item's uses sharing one Stream. */
export const pickaxeFlowsheet: Flowsheet = {
	...emptyFlowsheet,
	targets: [target([pickaxe, 1], 1)],
	processes: [
		fills(
			makePickaxe,
			[pickaxe, 1],
			[
				[planks, 1],
				[stick, 1],
			],
		),
		fills(makeSticks, [stick, 1], [[planks, 1]]),
		fills(makePlanks, [planks, 1], [[log, 1]]),
	],
};

/** The wooden pickaxe and sword, drawing their Sticks from Stick 1 and Stick 2. */
export const separateSticks: Flowsheet = {
	...emptyFlowsheet,
	targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
	processes: [
		fills(
			makePickaxe,
			[pickaxe, 1],
			[
				[planks, 1],
				[stick, 1],
			],
		),
		fills(
			makeSword,
			[sword, 1],
			[
				[planks, 1],
				[stick, 2],
			],
		),
		fills(makeSticks, [stick, 1], [[planks, 1]]),
		fills(makeSticks, [stick, 2], [[planks, 1]]),
	],
};
