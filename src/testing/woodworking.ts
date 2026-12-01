import {
	addRecipe,
	type Bundle,
	connectUnconnected,
	emptyBundle,
	emptyFlowsheet,
	type Flowsheet,
	type ItemId,
	type Recipe,
	streamKey,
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

/** A Process as a test writes it: the Streams it draws from and those it puts into. */
export interface ProcessSketch {
	/** The index of its Recipe. */
	recipe: number;
	draws: StreamTuple[];
	puts: StreamTuple[];
}

/**
 * A Process of the Recipe at index `recipe` that puts its Output into `put`
 * and draws its Ingredients from `draws`, gathering any Ingredient they leave
 * out. Any other Output goes into a new Stream of its Item, as when the player
 * makes an Input with the Recipe.
 */
export function fills(
	recipe: number,
	put: StreamTuple,
	draws: StreamTuple[],
): ProcessSketch {
	return { recipe, draws, puts: [put] };
}

/** A Process of the Recipe at index `recipe` that draws from `draws` and puts into `puts`. */
export function process(
	recipe: number,
	draws: StreamTuple[],
	puts: StreamTuple[],
): ProcessSketch {
	return { recipe, draws, puts };
}

/** A Flowsheet as a test writes it: its Targets and its Processes with their connections. */
export type FlowsheetSketch = Partial<
	Pick<Flowsheet, "name" | "mode" | "rateUnit" | "targets">
> & { processes?: ProcessSketch[] };

/**
 * The Flowsheet `sketch` describes, in total mode unless it says otherwise.
 * Its Streams come in the order they're first named: the Targets', then each
 * Process's, Ingredients before Outputs. `recipes` connect each Output a
 * Process doesn't name into a new Stream of its Item; an Ingredient it
 * doesn't name is gathered.
 */
export function flowsheetOf(
	sketch: FlowsheetSketch,
	recipes: Recipe[],
): Flowsheet {
	const { processes = [], targets = [], ...rest } = sketch;
	const connections = (way: "draws" | "puts") =>
		processes.flatMap((process, index) =>
			process[way].map(([item, stream]) => ({ process: index, item, stream })),
		);
	const draws = connections("draws");
	const puts = connections("puts");
	const named = [
		...targets,
		...processes.flatMap((_, index) =>
			[...draws, ...puts].filter((connection) => connection.process === index),
		),
	];
	const streams = [
		...new Map(
			named.map(({ item, stream }) => [
				streamKey({ item, stream }),
				{ item, stream },
			]),
		).values(),
	];
	return connectUnconnected(
		{
			...emptyFlowsheet,
			...rest,
			targets,
			streams,
			processes: processes.map(({ recipe }) => ({ recipe })),
			draws,
			puts,
		},
		recipes,
	);
}

/**
 * A Bundle of `recipes` whose one Flowsheet is the one `sketch` describes, in
 * total mode unless it says otherwise.
 */
export function bundleOf(recipes: Recipe[], sketch: FlowsheetSketch): Bundle {
	const bundle = recipes.reduce(addRecipe, emptyBundle);
	return { ...bundle, flowsheets: [flowsheetOf(sketch, bundle.recipes)] };
}

/** The wooden pickaxe, each Item's uses sharing one Stream. */
export const pickaxeFlowsheet: FlowsheetSketch = {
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

/** The wooden pickaxe and sword, each Item's uses sharing one Stream. */
export const woodenTools: FlowsheetSketch = {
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
				[stick, 1],
			],
		),
		fills(makeSticks, [stick, 1], [[planks, 1]]),
		fills(makePlanks, [planks, 1], [[log, 1]]),
	],
};

/** The wooden pickaxe and sword, drawing their Sticks from Stick 1 and Stick 2. */
export const separateSticks: FlowsheetSketch = {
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

/**
 * The finished wooden pickaxe and sword: each Item's uses sharing one Stream,
 * and the Oak Logs gathered at their Ingredient, as no Stream holds them.
 */
export const finishedWoodenTools: FlowsheetSketch = {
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
				[stick, 1],
			],
		),
		fills(makeSticks, [stick, 1], [[planks, 1]]),
		fills(makePlanks, [planks, 1], []),
	],
};
