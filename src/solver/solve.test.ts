import { describe, expect, it } from "vitest";
import {
	addRecipe,
	type Bundle,
	changeFlowsheet,
	changeMode,
	changeRateUnit,
	changeTimePerRun,
	deleteRecipe,
	emptyBundle,
	emptyFlowsheet,
	type Flowsheet,
	type ItemId,
	type Recipe,
	replaceRecipe,
	type Target,
} from "../bundle";
import { Fraction } from "../fraction";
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

/**
 * A Bundle of `recipes` whose one Flowsheet is `flowsheet`, in total mode
 * unless it says otherwise.
 */
function bundleOf(recipes: Recipe[], flowsheet: Partial<Flowsheet>): Bundle {
	const bundle = recipes.reduce(addRecipe, emptyBundle);
	return { ...bundle, flowsheets: [{ ...emptyFlowsheet, ...flowsheet }] };
}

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

/** The Machine count of each Process in `solution`, or null where it has none. */
function machines(solution: Solution) {
	if (!solution.ok) return solution;
	return solution.machines.map((count) => count?.toString() ?? null);
}

function solveFirst(bundle: Bundle): Solution {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return solve(bundle, flowsheet);
}

/** A Target of `amount` × `item`. */
function target(item: ItemId, amount: number | Fraction): Target {
	return {
		item,
		amount: typeof amount === "number" ? Fraction.of(amount) : amount,
	};
}

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

describe("solving a Flowsheet in total mode", () => {
	it("rounds Runs up as it goes, so the Streams that feed a Process cover its rounded-up Runs", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target(pickaxe, 1)],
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
			targets: [target(pickaxe, 1), target(sword, 1)],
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
			targets: [target(hydrogen, 3)],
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
			targets: [target(stick, 4)],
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

describe("solving a Flowsheet in rate mode", () => {
	const ingot = "minecraft:iron_ingot";
	const sheet = "create:iron_sheet";
	/** Makes 1 Iron Sheet per Run, in 2.5 seconds. */
	const pressing: Recipe = {
		machine: "Pressing",
		ingredients: [{ item: ingot, amount: 1 }],
		outputs: [{ item: sheet, amount: 1 }],
		timePerRun: decimal("2.5"),
	};

	it("needs 0.5 Runs per second and 2 Machines for 30 per minute from a Recipe that makes 1 per Run in 2.5 seconds", () => {
		const bundle = bundleOf([pressing], {
			mode: "rate",
			rateUnit: "minute",
			targets: [target(sheet, 30)],
			processes: [{ recipe: 0, item: sheet }],
		});

		const solution = solveFirst(bundle);
		expect(show(solution)).toEqual({
			// per minute: 0.5 Runs per second
			runs: ["30"],
			inputs: [[ingot, "30"]],
			leftovers: [],
		});
		// 0.5 Runs per second × 2.5 seconds = 1.25, rounded up
		expect(machines(solution)).toEqual(["2"]);
	});

	it("keeps each Target's rate when the rate unit changes, and gives Runs per the new unit", () => {
		const bundle = bundleOf([pressing], {
			mode: "rate",
			rateUnit: "minute",
			targets: [target(sheet, 30)],
			processes: [{ recipe: 0, item: sheet }],
		});
		const perSecond = changeFlowsheet(bundle, 0, (flowsheet) =>
			changeRateUnit(flowsheet, "second"),
		);

		const solution = solveFirst(perSecond);
		expect(perSecond.flowsheets[0]?.targets).toEqual([
			target(sheet, decimal("0.5")),
		]);
		expect(show(solution)).toEqual({
			runs: ["1/2"],
			inputs: [[ingot, "1/2"]],
			leftovers: [],
		});
		expect(machines(solution)).toEqual(["2"]);
	});

	it("keeps a Target's rate exactly, even where the new unit can't write it as a decimal", () => {
		const bundle = bundleOf([pressing], {
			mode: "rate",
			rateUnit: "minute",
			targets: [target(sheet, 1)],
			processes: [{ recipe: 0, item: sheet }],
		});
		const perSecond = changeFlowsheet(bundle, 0, (flowsheet) =>
			changeRateUnit(flowsheet, "second"),
		);
		const perHour = changeFlowsheet(perSecond, 0, (flowsheet) =>
			changeRateUnit(flowsheet, "hour"),
		);
		const perMinute = changeFlowsheet(perHour, 0, (flowsheet) =>
			changeRateUnit(flowsheet, "minute"),
		);

		expect(show(solveFirst(perSecond))).toMatchObject({ runs: ["1/60"] });
		expect(show(solveFirst(perHour))).toMatchObject({ runs: ["60"] });
		expect(perMinute.flowsheets[0]?.targets).toEqual([target(sheet, 1)]);
	});

	/** Makes 1 Iron Ingot per Run, in 10 seconds. */
	const smelting: Recipe = {
		machine: "Furnace",
		ingredients: [{ item: "minecraft:raw_iron", amount: 1 }],
		outputs: [{ item: ingot, amount: 1 }],
		timePerRun: decimal("10"),
	};
	const sheets: Partial<Flowsheet> = {
		mode: "rate",
		rateUnit: "minute",
		targets: [target(sheet, 30)],
		processes: [
			{ recipe: 0, item: sheet },
			{ recipe: 1, item: ingot },
		],
	};

	it("counts a Process's Machines with its own time per Run, in place of its Recipe's", () => {
		const bundle = bundleOf([pressing, smelting], sheets);
		const faster = changeFlowsheet(bundle, 0, (flowsheet) =>
			changeTimePerRun(flowsheet, 0, decimal("1")),
		);

		expect(machines(solveFirst(bundle))).toEqual(["2", "5"]);
		// 0.5 Runs per second × 1 second
		expect(machines(solveFirst(faster))).toEqual(["1", "5"]);
	});

	const sticks: Partial<Flowsheet> = {
		mode: "rate",
		rateUnit: "minute",
		targets: [target(stick, 60)],
		processes: [{ recipe: makeSticks, item: stick }],
	};

	it("counts no Machines for a Process whose Recipe has no time per Run", () => {
		expect(machines(solveFirst(bundleOf(woodworking, sticks)))).toEqual([null]);
	});

	it("counts Machines for a Process with its own time per Run, even when its Recipe has none", () => {
		const bundle = changeFlowsheet(
			bundleOf(woodworking, sticks),
			0,
			(flowsheet) => changeTimePerRun(flowsheet, 0, decimal("0.5")),
		);

		// 15 Runs per minute is 0.25 per second, × 0.5 seconds = 0.125, rounded up
		expect(machines(solveFirst(bundle))).toEqual(["1"]);
	});

	it("doesn't round Runs, and gives Inputs and Leftovers per the rate unit", () => {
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
			mode: "rate",
			rateUnit: "second",
			targets: [target(hydrogen, 3)],
			processes: [{ recipe: 0, item: hydrogen }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["3/2"],
			inputs: [[water, "3"]],
			leftovers: [[oxygen, "3/2"]],
		});
	});

	describe("switching modes", () => {
		it("rounds each Target up to a whole number when switching to total mode, and counts no Machines", () => {
			const bundle = bundleOf([pressing], {
				mode: "rate",
				rateUnit: "second",
				targets: [target(sheet, decimal("0.5"))],
				processes: [{ recipe: 0, item: sheet }],
			});
			const total = changeFlowsheet(bundle, 0, (flowsheet) =>
				changeMode(flowsheet, "total"),
			);

			const solution = solveFirst(total);
			expect(total.flowsheets[0]?.targets).toEqual([target(sheet, 1)]);
			expect(show(solution)).toEqual({
				runs: ["1"],
				inputs: [[ingot, "1"]],
				leftovers: [],
			});
			expect(machines(solution)).toEqual([null]);
		});

		it("keeps each Target's number when switching to rate mode, as a rate per the rate unit", () => {
			const bundle = bundleOf([pressing], {
				mode: "total",
				rateUnit: "minute",
				targets: [target(sheet, 64)],
				processes: [{ recipe: 0, item: sheet }],
			});
			const rate = changeFlowsheet(bundle, 0, (flowsheet) =>
				changeMode(flowsheet, "rate"),
			);

			const solution = solveFirst(rate);
			expect(show(solution)).toMatchObject({ runs: ["64"] });
			// 64 per minute is 16/15 Runs per second, × 2.5 seconds = 8/3, rounded up
			expect(machines(solution)).toEqual(["3"]);
		});
	});
});

describe("a Flowsheet whose Recipes the player edits", () => {
	const pickaxeBundle = bundleOf(woodworking, {
		targets: [target(pickaxe, 1)],
		processes: [
			{ recipe: makePickaxe, item: pickaxe },
			{ recipe: makeSticks, item: stick },
			{ recipe: makePlanks, item: planks },
		],
	});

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
			targets: [target(pickaxe, 1)],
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
			targets: [target(block, 1)],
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
				targets: [target(nugget, 9)],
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
			targets: [target(sapling, 1)],
			processes: [{ recipe: 0, item: sapling }],
		});

		expect(solveFirst(bundle)).toEqual({
			ok: false,
			error: { kind: "loop", items: [sapling] },
		});
	});
});
