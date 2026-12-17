import {
	addRecipe,
	type Bundle,
	emptyBundle,
	emptyFlowsheet,
	type Flowsheet,
	type ItemId,
	type Recipe,
	streamKey,
	type Tag,
	type TagId,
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

export const spruceLog = "minecraft:spruce_log";
export const sprucePlanks = "minecraft:spruce_planks";

/** Oak Planks and Spruce Planks, which stand in for each other. */
export const planksTag: Tag = {
	id: "#minecraft:planks",
	name: "Planks",
	unit: "pieces",
	items: [planks, sprucePlanks],
};

/** Sticks from any Planks, and both Planks from their Logs, each Recipe at the index named below. */
export const anyPlanks: Recipe[] = [
	{
		machine: "Crafting Table",
		ingredients: [{ tag: planksTag.id, amount: 2 }],
		outputs: [{ item: stick, amount: 4 }],
	},
	crafting([[log, 1]], [[planks, 4]]),
	crafting([[spruceLog, 1]], [[sprucePlanks, 4]]),
];
export const [sticksFromAny, planksFromOak, planksFromSpruce] = [0, 1, 2];

/** A Stream, written as its Item and its number among that Item's Streams. */
export type StreamTuple = [ItemId, number];

/**
 * A Stream an Ingredient draws from, written as the Stream is, then the Tag
 * the Ingredient is of, if it is one.
 */
export type DrawTuple = [...StreamTuple, TagId?];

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
	draws: DrawTuple[];
	puts: StreamTuple[];
}

/**
 * A Process of the Recipe at index `recipe` that puts its Output into `put`
 * and draws its Ingredients from `draws`, gathering any Ingredient they leave
 * out. Any other Output goes into no Stream, so it is left over, as when the
 * player makes an Input with the Recipe.
 */
export function fills(
	recipe: number,
	put: StreamTuple,
	draws: DrawTuple[],
): ProcessSketch {
	return { recipe, draws, puts: [put] };
}

/** A Process of the Recipe at index `recipe` that draws from `draws` and puts into `puts`. */
export function process(
	recipe: number,
	draws: DrawTuple[],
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
 * Process's, Ingredients before Outputs. An Ingredient a Process doesn't name
 * is gathered, and an Output it doesn't name goes into no Stream.
 */
export function flowsheetOf(sketch: FlowsheetSketch): Flowsheet {
	const { processes = [], targets = [], ...rest } = sketch;
	const draws = processes.flatMap((sketched, process) =>
		sketched.draws.map(([item, stream, tag]) => ({
			process,
			item,
			stream,
			...(tag !== undefined && { tag }),
		})),
	);
	const puts = processes.flatMap((sketched, process) =>
		sketched.puts.map(([item, stream]) => ({ process, item, stream })),
	);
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
	return {
		...emptyFlowsheet,
		...rest,
		targets,
		streams,
		processes: processes.map(({ recipe }) => ({ recipe })),
		draws,
		puts,
	};
}

/**
 * A Bundle of `recipes` and `tags` whose one Flowsheet is the one `sketch`
 * describes, in total mode unless it says otherwise.
 */
export function bundleOf(
	recipes: Recipe[],
	sketch: FlowsheetSketch,
	tags: Tag[] = [],
): Bundle {
	const bundle = recipes.reduce(addRecipe, { ...emptyBundle, tags });
	return { ...bundle, flowsheets: [flowsheetOf(sketch)] };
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

/**
 * 16 Sticks from any Planks, drawn from a Stream of Oak Planks and one of
 * Spruce Planks, each made from its Logs. Its Recipes are `anyPlanks`.
 */
export const sticksFromBoth: FlowsheetSketch = {
	targets: [target([stick, 1], 16)],
	processes: [
		fills(
			sticksFromAny,
			[stick, 1],
			[
				[planks, 1, planksTag.id],
				[sprucePlanks, 1, planksTag.id],
			],
		),
		fills(planksFromOak, [planks, 1], []),
		fills(planksFromSpruce, [sprucePlanks, 1], []),
	],
};
