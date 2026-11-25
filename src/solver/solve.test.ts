import { describe, expect, it } from "vitest";
import {
	type Bundle,
	deleteRecipe,
	type ItemId,
	type Recipe,
	replaceRecipe,
} from "../bundle";
import {
	bundleOf,
	crafting,
	log,
	makePickaxe,
	makePlanks,
	makeSticks,
	makeSword,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	stick,
	sword,
	woodworking,
} from "../testing/woodworking";
import { type Solution, solve } from "./solve";

/** `solution` with every amount written out, as the player reads it. */
function show(solution: Solution) {
	if (!solution.ok) return solution;
	const amounts = (list: { item: ItemId; amount: { toString(): string } }[]) =>
		list.map(({ item, amount }) => [item, amount.toString()]);
	return {
		runs: solution.runs.map(String),
		inputs: amounts(solution.inputs),
		leftovers: amounts(solution.leftovers),
	};
}

function solveFirst(bundle: Bundle): Solution {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return solve(bundle, flowsheet);
}

describe("solving a Flowsheet in total mode", () => {
	it("rounds Runs up as it goes, so the Streams that feed a Process cover its rounded-up Runs", () => {
		const bundle = bundleOf(woodworking, {
			targets: [{ item: pickaxe, amount: 1 }],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makeSticks, item: stick },
				{ recipe: makePlanks, item: planks },
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [[log, "2"]],
			leftovers: [
				[stick, "2"],
				[planks, "3"],
			],
		});
	});

	it("runs one Process for every use of an Item, since its uses share one Stream", () => {
		const bundle = bundleOf(woodworking, {
			targets: [
				{ item: pickaxe, amount: 1 },
				{ item: sword, amount: 1 },
			],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makeSword, item: sword },
				{ recipe: makeSticks, item: stick },
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1", "1"],
			// 3 + 2 for the tools, and 2 for the one Stick Run
			inputs: [[planks, "7"]],
			leftovers: [[stick, "1"]],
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
			targets: [{ item: hydrogen, amount: 3 }],
			processes: [{ recipe: 0, item: hydrogen }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [[water, "4"]],
			leftovers: [
				[hydrogen, "1"],
				[oxygen, "2"],
			],
		});
	});

	it("lists every Item that isn't expanded as an Input, even when none of it is needed", () => {
		const bundle = bundleOf(woodworking, {
			// The Target was Planks, and the player changed it to Sticks.
			targets: [{ item: stick, amount: 4 }],
			processes: [{ recipe: makePlanks, item: planks }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["0"],
			inputs: [
				[stick, "4"],
				[log, "0"],
			],
			leftovers: [],
		});
	});
});

describe("the Streams of a solved Flowsheet", () => {
	/** What each Stream carries, by its Item, as the player reads it. */
	function streamsOf(solution: Solution) {
		if (!solution.ok) throw new Error("The Flowsheet has no solution");
		return Object.fromEntries(
			solution.streams.map(({ item, putIn, leftover }) => [
				item,
				`${putIn} put in, ${leftover} left over`,
			]),
		);
	}

	it("says how much each Stream is put in, and how much of that is left over", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(streamsOf(solveFirst(bundle))).toEqual({
			[pickaxe]: "1 put in, 0 left over",
			// 1 Stick Run makes 4; the pickaxe draws 2.
			[stick]: "4 put in, 2 left over",
			// 2 Plank Runs make 8; the pickaxe draws 3, and the Stick Run 2.
			[planks]: "8 put in, 3 left over",
			// An Input covers exactly what is drawn.
			[log]: "2 put in, 0 left over",
		});
	});

	it("includes the Stream of a Process that nothing draws from", () => {
		const bundle = bundleOf(woodworking, {
			// The Target was Planks, and the player changed it to Sticks.
			targets: [{ item: stick, amount: 4 }],
			processes: [{ recipe: makePlanks, item: planks }],
		});

		expect(streamsOf(solveFirst(bundle))).toEqual({
			[stick]: "4 put in, 0 left over",
			[planks]: "0 put in, 0 left over",
			[log]: "0 put in, 0 left over",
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
			inputs: [[log, "2"]],
			leftovers: [[planks, "3"]],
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

	const pickaxeSolution = {
		runs: ["1", "1", "2"],
		inputs: [[log, "2"]],
		leftovers: [
			[stick, "2"],
			[planks, "3"],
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
			targets: [{ item: pickaxe, amount: 1 }],
			processes: [
				{ recipe: 1 + makePickaxe, item: pickaxe },
				{ recipe: 1 + makeSticks, item: stick },
				{ recipe: 1 + makePlanks, item: planks },
			],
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

	it("gets an error naming the Loop's Items, in the direction they flow", () => {
		const bundle = bundleOf(storage, {
			targets: [{ item: block, amount: 1 }],
			processes: [
				{ recipe: 0, item: block },
				{ recipe: 1, item: ingot },
			],
		});

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: { kind: "loop", items: [block, ingot] },
		});
	});

	it("names the Loop from its first Process in the Flowsheet, wherever the Loop is reached from", () => {
		const nugget = "minecraft:iron_nugget";
		const bundle = bundleOf(
			[...storage, crafting([[ingot, 1]], [[nugget, 9]])],
			{
				targets: [{ item: nugget, amount: 9 }],
				processes: [
					{ recipe: 2, item: nugget },
					{ recipe: 0, item: block },
					{ recipe: 1, item: ingot },
				],
			},
		);

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: { kind: "loop", items: [block, ingot] },
		});
	});

	it("gets an error when a Process draws from the Stream it fills", () => {
		const sapling = "minecraft:oak_sapling";
		const farm: Recipe = {
			machine: "Tree Farm",
			ingredients: [{ item: sapling, amount: 1 }],
			outputs: [
				{ item: sapling, amount: 2 },
				{ item: log, amount: 6 },
			],
		};
		const bundle = bundleOf([farm], {
			targets: [{ item: sapling, amount: 1 }],
			processes: [{ recipe: 0, item: sapling }],
		});

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: { kind: "loop", items: [sapling] },
		});
	});
});
