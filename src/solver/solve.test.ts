import { describe, expect, it } from "vitest";
import {
	addRecipe,
	type Bundle,
	deleteRecipe,
	emptyBundle,
	type Flowsheet,
	type ItemId,
	type Process,
	type Recipe,
	replaceRecipe,
	type Target,
} from "../bundle";
import { type Solution, solve } from "./solve";

const log = "minecraft:oak_log";
const planks = "minecraft:oak_planks";
const stick = "minecraft:stick";
const pickaxe = "minecraft:wooden_pickaxe";
const sword = "minecraft:wooden_sword";

function crafting(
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
const woodworking = [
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
const [makePlanks, makeSticks, makePickaxe, makeSword] = [0, 1, 2, 3];

/** A Stream, written as its Item and its number among that Item's Streams. */
type StreamTuple = [ItemId, number];

/** A Target of `amount` that draws from `stream`. */
function target([item, stream]: StreamTuple, amount: number): Target {
	return { item, amount, stream };
}

/**
 * A Process of the Recipe at index `recipe`, added to fill `stream`, whose
 * Ingredients draw from `draws`.
 */
function fills(
	recipe: number,
	[item, stream]: StreamTuple,
	draws: StreamTuple[],
): Process {
	return { recipe, item, stream, draws: Object.fromEntries(draws) };
}

/** A Bundle of `recipes` whose one Flowsheet is `flowsheet`. */
function bundleOf(recipes: Recipe[], flowsheet: Flowsheet): Bundle {
	const bundle = recipes.reduce(addRecipe, emptyBundle);
	return { ...bundle, flowsheets: [flowsheet] };
}

/** `solution` with every amount written out, as the player reads it. */
function show(solution: Solution) {
	if (!solution.ok) return solution;
	return {
		runs: solution.runs.map(String),
		inputs: solution.inputs.map(({ item, stream, amount }) => [
			item,
			stream,
			amount.toString(),
		]),
		// A Byproduct's Leftover is in no Stream.
		leftovers: solution.leftovers.map(({ item, stream, amount }) =>
			stream === undefined
				? [item, amount.toString()]
				: [item, stream, amount.toString()],
		),
	};
}

function solveFirst(bundle: Bundle): Solution {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return solve(bundle, flowsheet);
}

/** The wooden pickaxe, each Item's uses sharing one Stream. */
const pickaxeFlowsheet: Flowsheet = {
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

describe("solving a Flowsheet in total mode", () => {
	it("rounds Runs up as it goes, so the Streams that feed a Process cover its rounded-up Runs", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [[log, 1, "2"]],
			leftovers: [
				[stick, 1, "2"],
				[planks, 1, "3"],
			],
		});
	});

	it("leaves a Byproduct over", () => {
		const water = "minecraft:water";
		const hydrogen = "mekanism:hydrogen";
		const oxygen = "mekanism:oxygen";
		const electrolysis: Recipe = {
			machine: "Electrolytic Separator",
			ingredients: [{ item: water, amount: 2 }],
			outputs: [
				{ item: hydrogen, amount: 2 },
				{ item: oxygen, amount: 1 },
			],
		};
		const bundle = bundleOf([electrolysis], {
			targets: [target([hydrogen, 1], 3)],
			processes: [fills(0, [hydrogen, 1], [[water, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [[water, 1, "4"]],
			leftovers: [
				[hydrogen, 1, "1"],
				[oxygen, "2"],
			],
		});
	});

	it("lists every Stream no Process fills as an Input, even when none of it is needed", () => {
		const bundle = bundleOf(woodworking, {
			// The Target was Planks, and the player changed it to Sticks.
			targets: [target([stick, 1], 4)],
			processes: [fills(makePlanks, [planks, 1], [[log, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["0"],
			inputs: [
				[stick, 1, "4"],
				[log, 1, "0"],
			],
			leftovers: [],
		});
	});
});

describe("separate Streams of the same Item", () => {
	it("runs one Process for every use of an Item that shares its Stream", () => {
		const bundle = bundleOf(woodworking, {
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
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1", "1"],
			// 3 + 2 for the tools, and 2 for the one Stick Run
			inputs: [[planks, 1, "7"]],
			leftovers: [[stick, 1, "1"]],
		});
	});

	it("runs a Process for each Stream, and leaves each Stream's Leftover in it", () => {
		const bundle = bundleOf(woodworking, {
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
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1", "1", "1"],
			// 3 + 2 for the tools, and 2 for each Stick Run
			inputs: [[planks, 1, "9"]],
			leftovers: [
				[stick, 1, "2"],
				[stick, 2, "3"],
			],
		});
	});
});

describe("a Flowsheet whose Recipes the player edits", () => {
	const pickaxeBundle = bundleOf(woodworking, pickaxeFlowsheet);

	it("follows the edited Recipe", () => {
		const edited = replaceRecipe(
			pickaxeBundle,
			makeSticks,
			crafting([[planks, 2]], [[stick, 2]]),
		);

		expect(show(solveFirst(edited))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [[log, 1, "2"]],
			leftovers: [[planks, 1, "3"]],
		});
	});

	it("gets an error when a Process's Recipe no longer makes the Item it was added for", () => {
		const ladder = "minecraft:ladder";
		const edited = replaceRecipe(
			pickaxeBundle,
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);

		expect(solveFirst(edited)).toEqual({
			ok: false,
			error: { kind: "noLongerMakes", process: 1 },
		});
	});

	it("draws an Ingredient added to the Recipe later from the first Stream of its Item", () => {
		// The Planks come from a second Log Stream, the only one there is.
		const bundle = bundleOf(woodworking, {
			...pickaxeFlowsheet,
			processes: [
				...pickaxeFlowsheet.processes.slice(0, 2),
				fills(makePlanks, [planks, 1], [[log, 2]]),
			],
		});
		const edited = replaceRecipe(
			bundle,
			makeSticks,
			crafting(
				[
					[planks, 2],
					[log, 1],
				],
				[[stick, 4]],
			),
		);

		expect(show(solveFirst(edited))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [[log, 2, "3"]],
			leftovers: [
				[stick, 1, "2"],
				[planks, 1, "3"],
			],
		});
	});

	const pickaxeSolution = {
		runs: ["1", "1", "2"],
		inputs: [[log, 1, "2"]],
		leftovers: [
			[stick, 1, "2"],
			[planks, 1, "3"],
		],
	};

	it("keeps a Recipe the Flowsheet uses from being deleted", () => {
		const deleted = deleteRecipe(pickaxeBundle, makeSticks);

		expect(deleted.recipes).toHaveLength(woodworking.length);
		expect(show(solveFirst(deleted))).toEqual(pickaxeSolution);
	});

	it("keeps each Process on its own Recipe when a Recipe listed before it is deleted", () => {
		const charcoal = crafting([[log, 1]], [["minecraft:charcoal", 1]]);
		const bundle = bundleOf([charcoal, ...woodworking], {
			...pickaxeFlowsheet,
			processes: pickaxeFlowsheet.processes.map((process) => ({
				...process,
				recipe: 1 + process.recipe,
			})),
		});

		expect(show(solveFirst(deleteRecipe(bundle, 0)))).toEqual(pickaxeSolution);
	});
});

describe("a Flowsheet with a Loop", () => {
	const ingot = "minecraft:iron_ingot";
	const block = "minecraft:iron_block";
	const storage = [
		crafting([[ingot, 9]], [[block, 1]]),
		crafting([[block, 1]], [[ingot, 9]]),
	];

	it("gets an error naming the Loop's Streams, in the direction they flow", () => {
		const bundle = bundleOf(storage, {
			targets: [target([block, 1], 1)],
			processes: [
				fills(0, [block, 1], [[ingot, 1]]),
				fills(1, [ingot, 1], [[block, 1]]),
			],
		});

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: {
				kind: "loop",
				streams: [
					{ item: block, stream: 1 },
					{ item: ingot, stream: 1 },
				],
			},
		});
	});

	it("names the Loop from its first Process in the Flowsheet, wherever the Loop is reached from", () => {
		const nugget = "minecraft:iron_nugget";
		const bundle = bundleOf(
			[...storage, crafting([[ingot, 1]], [[nugget, 9]])],
			{
				targets: [target([nugget, 1], 9)],
				processes: [
					fills(2, [nugget, 1], [[ingot, 1]]),
					fills(0, [block, 1], [[ingot, 1]]),
					fills(1, [ingot, 1], [[block, 1]]),
				],
			},
		);

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: {
				kind: "loop",
				streams: [
					{ item: block, stream: 1 },
					{ item: ingot, stream: 1 },
				],
			},
		});
	});

	const sapling = "minecraft:oak_sapling";
	const farm: Recipe = {
		machine: "Tree Farm",
		ingredients: [{ item: sapling, amount: 1 }],
		outputs: [
			{ item: sapling, amount: 2 },
			{ item: log, amount: 6 },
		],
	};

	it("gets an error when a Process draws from the Stream it fills", () => {
		const bundle = bundleOf([farm], {
			targets: [target([sapling, 1], 1)],
			processes: [fills(0, [sapling, 1], [[sapling, 1]])],
		});

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: { kind: "loop", streams: [{ item: sapling, stream: 1 }] },
		});
	});

	it("has no Loop when a Process draws from another Stream of its own Item", () => {
		const bundle = bundleOf([farm], {
			targets: [target([sapling, 1], 1)],
			processes: [fills(0, [sapling, 1], [[sapling, 2]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1"],
			inputs: [[sapling, 2, "1"]],
			leftovers: [
				[sapling, 1, "1"],
				[log, "6"],
			],
		});
	});
});
