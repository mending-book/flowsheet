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
	leaveByproduct,
	processesRemovedWith,
	type Recipe,
	removeProcess,
	replaceRecipe,
	sendByproduct,
	setItemUnit,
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

/**
 * `solution` with every amount written out, as the player reads it. A Process
 * left out of the results shows its problem in place of its Runs.
 */
function show(solution: Solution) {
	const amounts = (list: { item: ItemId; amount: { toString(): string } }[]) =>
		list.map(({ item, amount }) => [item, amount.toString()]);
	return {
		runs: solution.processes.map((result) =>
			result.kind === "runs" ? result.runs.toString() : result,
		),
		inputs: amounts(solution.inputs),
		leftovers: amounts(solution.leftovers),
	};
}

/**
 * The Machine count of each Process in `solution`, or null where it has none.
 * A Process left out of the results shows its problem.
 */
function machines(solution: Solution) {
	return solution.processes.map((result) =>
		result.kind === "runs" ? (result.machines?.toString() ?? null) : result,
	);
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

describe("a Recipe with Chance Outputs", () => {
	const gravel = "minecraft:gravel";
	const flint = "minecraft:flint";
	const nugget = "minecraft:iron_nugget";

	it("counts a Chance Output at its expected amount", () => {
		const washing: Recipe = {
			machine: "Bulk Washing",
			ingredients: [{ item: gravel, amount: 1 }],
			outputs: [
				{ item: flint, amount: 1, chance: 25 },
				{ item: nugget, amount: 1, chance: 12.5 },
			],
		};
		const bundle = bundleOf([washing], {
			targets: [target(nugget, 2)],
			processes: [{ recipe: 0, item: nugget }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 2 Iron Nuggets at 1/8 per Run, and 1/4 Flint per Run
			runs: ["16"],
			inputs: [[gravel, "16"]],
			leftovers: [[flint, "4"]],
		});
	});

	it("counts Chance Outputs without floating-point error", () => {
		const cobblestone = "minecraft:cobblestone";
		const crushing: Recipe = {
			machine: "Crushing",
			ingredients: [{ item: cobblestone, amount: 1 }],
			outputs: [
				{ item: gravel, amount: 1 },
				{ item: flint, amount: 1, chance: 10 },
			],
		};
		const bundle = bundleOf([crushing], {
			targets: [target(flint, 3)],
			processes: [{ recipe: 0, item: flint }],
		});

		// In floating point, 3 / 0.1 is 30.000000000000004, which rounds up to 31.
		expect(show(solveFirst(bundle))).toEqual({
			runs: ["30"],
			inputs: [[cobblestone, "30"]],
			leftovers: [[gravel, "30"]],
		});
	});

	it("counts a Chance Output sent into a Stream at its expected amount", () => {
		const cobblestone = "minecraft:cobblestone";
		const crushing: Recipe = {
			machine: "Crushing",
			ingredients: [{ item: cobblestone, amount: 1 }],
			outputs: [
				{ item: gravel, amount: 1 },
				{ item: flint, amount: 1, chance: 10 },
			],
		};
		const bundle = bundleOf(
			[crushing],
			sendByproduct(
				{
					...emptyFlowsheet,
					targets: [target(gravel, 30), target(flint, 5)],
					processes: [{ recipe: 0, item: gravel }],
				},
				0,
				flint,
			),
		);

		// 30 Runs send 3 Flint, not the 3.0000000000000004 of floating point.
		expect(show(solveFirst(bundle))).toEqual({
			runs: ["30"],
			inputs: [
				[flint, "2"],
				[cobblestone, "30"],
			],
			leftovers: [],
		});
	});

	it("adds up a guaranteed Output and a Chance Output of the same Item", () => {
		const ore = "minecraft:iron_ore";
		const crushed = "create:crushed_raw_iron";
		const experience = "create:experience_nugget";
		const crushing: Recipe = {
			machine: "Crushing",
			ingredients: [{ item: ore, amount: 1 }],
			outputs: [
				{ item: crushed, amount: 1 },
				{ item: crushed, amount: 1, chance: 75 },
				{ item: experience, amount: 1, chance: 75 },
			],
		};
		const bundle = bundleOf([crushing], {
			targets: [target(crushed, 10)],
			processes: [{ recipe: 0, item: crushed }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 1.75 Crushed Raw Iron per Run
			runs: ["6"],
			inputs: [[ore, "6"]],
			leftovers: [
				[crushed, "1/2"],
				[experience, "9/2"],
			],
		});
	});
});

describe("a Recipe with fluids", () => {
	it("balances fluid Ingredients and Outputs in mB", () => {
		const milk = "minecraft:milk";
		const sugar = "minecraft:sugar";
		const cocoa = "minecraft:cocoa_beans";
		const chocolate = "create:chocolate";
		const mixing: Recipe = {
			machine: "Mixing (Heated)",
			ingredients: [
				{ item: milk, amount: 250 },
				{ item: sugar, amount: 1 },
				{ item: cocoa, amount: 1 },
			],
			outputs: [{ item: chocolate, amount: 250 }],
		};
		const allInPieces = bundleOf([mixing], {
			targets: [target(chocolate, 600)],
			processes: [{ recipe: 0, item: chocolate }],
		});
		const bundle = [milk, chocolate].reduce(
			(bundle, fluid) => setItemUnit(bundle, fluid, "mB"),
			allInPieces,
		);

		expect(bundle.items.map(({ id, unit }) => [id, unit])).toEqual([
			[milk, "mB"],
			[sugar, "pieces"],
			[cocoa, "pieces"],
			[chocolate, "mB"],
		]);
		expect(show(solveFirst(bundle))).toEqual({
			// 600 mB of Chocolate at 250 mB per Run
			runs: ["3"],
			inputs: [
				[milk, "750"],
				[sugar, "3"],
				[cocoa, "3"],
			],
			leftovers: [[chocolate, "150"]],
		});
	});
});

describe("a Flowsheet that sends Byproducts into Streams", () => {
	const sawdust = "mekanism:sawdust";
	/** Sawdust three ways, each Recipe at the index named below. */
	const sawmilling = [
		{
			machine: "Precision Sawmill",
			ingredients: [{ item: log, amount: 1 }],
			outputs: [
				{ item: planks, amount: 6 },
				{ item: sawdust, amount: 1 },
			],
		},
		{
			machine: "Crusher",
			ingredients: [{ item: log, amount: 1 }],
			outputs: [{ item: sawdust, amount: 4 }],
		},
		crafting([[planks, 1]], [[sawdust, 2]]),
	];
	const [sawPlanks, crushLogs, crushPlanks] = [0, 1, 2];

	/**
	 * A Bundle of `sawmilling` whose one Flowsheet is `flowsheet`, with its first
	 * Process sending its Sawdust into the Sawdust Stream.
	 */
	function sawdustSent(flowsheet: Partial<Flowsheet>): Bundle {
		return bundleOf(
			sawmilling,
			sendByproduct({ ...emptyFlowsheet, ...flowsheet }, 0, sawdust),
		);
	}

	it("in rate mode, runs the Process that fills a Stream for exactly what its Byproducts don't cover", () => {
		const bundle = sawdustSent({
			mode: "rate",
			rateUnit: "minute",
			targets: [target(planks, 9), target(sawdust, 6)],
			processes: [
				{ recipe: sawPlanks, item: planks },
				{ recipe: crushLogs, item: sawdust },
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 3/2 sawing Runs give 3/2 Sawdust, so 9/2 are left for the Crusher
			runs: ["3/2", "9/8"],
			inputs: [[log, "21/8"]],
			leftovers: [],
		});
	});

	it("runs the Process that fills a Stream only for what its Byproducts don't cover", () => {
		const bundle = sawdustSent({
			targets: [target(planks, 12), target(sawdust, 6)],
			processes: [
				{ recipe: sawPlanks, item: planks },
				{ recipe: crushLogs, item: sawdust },
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 2 Sawdust come from sawing, so 4 are left for 1 Crusher Run
			runs: ["2", "1"],
			inputs: [[log, "3"]],
			leftovers: [],
		});
	});

	it("gathers what Byproducts don't cover when no Process fills the Stream", () => {
		const bundle = sawdustSent({
			targets: [target(planks, 12), target(sawdust, 6)],
			processes: [{ recipe: sawPlanks, item: planks }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [
				[sawdust, "4"],
				[log, "2"],
			],
			leftovers: [],
		});
	});

	it("runs the Process that fills a Stream 0 times when Byproducts make more than is drawn, and leaves the rest over", () => {
		const bundle = sawdustSent({
			targets: [target(planks, 30), target(sawdust, 3)],
			processes: [
				{ recipe: sawPlanks, item: planks },
				{ recipe: crushLogs, item: sawdust },
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["5", "0"],
			inputs: [[log, "5"]],
			leftovers: [[sawdust, "2"]],
		});
	});

	it("leaves Byproducts over when no Stream draws them", () => {
		const bundle = sawdustSent({
			targets: [target(planks, 12)],
			processes: [{ recipe: sawPlanks, item: planks }],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [[log, "2"]],
			leftovers: [[sawdust, "2"]],
		});
	});

	describe("Processes whose Runs Byproducts make depend on each other", () => {
		// Crushing Planks needs sawing, and sawing gives Sawdust to the Stream
		// that crushing fills, so each Process's Runs depend on the other's.
		// Nothing flows back into a Process, so this isn't a Loop.
		const crushingSawnPlanks = (flowsheet: Partial<Flowsheet>) =>
			bundleOf(
				sawmilling,
				sendByproduct(
					{
						...emptyFlowsheet,
						targets: [target(sawdust, 10)],
						...flowsheet,
						processes: [
							{ recipe: crushPlanks, item: sawdust },
							{ recipe: sawPlanks, item: planks },
						],
					},
					1,
					sawdust,
				),
			);

		it("are solved together in rate mode", () => {
			const bundle = crushingSawnPlanks({ mode: "rate" });

			expect(show(solveFirst(bundle))).toEqual({
				// 2 × 60/13 crushed + 10/13 from sawing = 10 Sawdust, and
				// 6 × 10/13 sawn = the 60/13 Planks crushing draws.
				runs: ["60/13", "10/13"],
				inputs: [[log, "10/13"]],
				leftovers: [],
			});
		});

		it("are solved together in total mode, each rounded up", () => {
			const bundle = crushingSawnPlanks({});

			expect(show(solveFirst(bundle))).toEqual({
				// 5 Runs crush 5 of the 6 Planks 1 Run saws, and make 10 Sawdust,
				// so with the 1 from sawing, 1 is left over.
				runs: ["5", "1"],
				inputs: [[log, "1"]],
				leftovers: [
					[sawdust, "1"],
					[planks, "1"],
				],
			});
		});

		it("run the Process that fills a Stream 0 times when Byproducts make more than is drawn from it", () => {
			const bundle = crushingSawnPlanks({
				targets: [target(planks, 30), target(sawdust, 3)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				// Sawing 30 Planks gives 5 Sawdust, 2 more than the Target draws.
				runs: ["0", "5"],
				inputs: [[log, "5"]],
				leftovers: [[sawdust, "2"]],
			});
		});
	});

	it("leaves a Byproduct over again when the player takes it back out of the Stream", () => {
		const sent = sawdustSent({
			targets: [target(planks, 12), target(sawdust, 6)],
			processes: [
				{ recipe: sawPlanks, item: planks },
				{ recipe: crushLogs, item: sawdust },
			],
		});
		const left = changeFlowsheet(sent, 0, (flowsheet) =>
			leaveByproduct(flowsheet, 0, sawdust),
		);

		expect(show(solveFirst(left))).toEqual({
			runs: ["2", "2"],
			inputs: [[log, "4"]],
			leftovers: [[sawdust, "4"]],
		});
	});

	it("forgets where a Byproduct went once its Recipe no longer makes it", () => {
		const sent = sawdustSent({
			targets: [target(planks, 12), target(sawdust, 6)],
			processes: [
				{ recipe: sawPlanks, item: planks },
				{ recipe: crushLogs, item: sawdust },
			],
		});
		const withoutSawdust = replaceRecipe(
			sent,
			sawPlanks,
			crafting([[log, 1]], [[planks, 6]]),
		);
		const withSawdustAgain = replaceRecipe(
			withoutSawdust,
			sawPlanks,
			sawmilling[sawPlanks] as Recipe,
		);

		expect(show(solveFirst(withSawdustAgain))).toEqual({
			runs: ["2", "2"],
			inputs: [[log, "4"]],
			leftovers: [[sawdust, "4"]],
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

	it("leaves a Process out when its Recipe no longer makes the Item it was added for, so that Item is an Input", () => {
		const ladder = "minecraft:ladder";
		const edited = replaceRecipe(
			pickaxeBundle,
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);

		expect(show(solveFirst(edited))).toEqual({
			runs: ["1", { kind: "noLongerMakes" }, "1"],
			inputs: [
				[stick, "2"],
				[log, "1"],
			],
			leftovers: [[planks, "1"]],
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

describe("removing a Process", () => {
	/** `bundle` with the Process at `index` of its first Flowsheet removed. */
	const removeFirst = (bundle: Bundle, index: number) =>
		changeFlowsheet(bundle, 0, (flowsheet) =>
			removeProcess(flowsheet, index, bundle.recipes),
		);

	it("removes the Processes that only fed it, and its Item is an Input again", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target(pickaxe, 1)],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makeSticks, item: stick },
				{ recipe: makePlanks, item: planks },
			],
		});

		const removed = removeFirst(bundle, 0);

		expect(removed.flowsheets[0]?.processes).toEqual([]);
		// Nothing draws from the Stick, Planks, and Log Streams any more.
		expect(show(solveFirst(removed))).toEqual({
			runs: [],
			inputs: [[pickaxe, "1"]],
			leftovers: [],
		});
	});

	it("keeps a Process that still leads to a Target, such as Sticks shared by a pickaxe and a sword", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target(pickaxe, 1), target(sword, 1)],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makeSword, item: sword },
				{ recipe: makeSticks, item: stick },
				{ recipe: makePlanks, item: planks },
			],
		});

		const removed = removeFirst(bundle, 0);

		expect(removed.flowsheets[0]?.processes).toEqual([
			{ recipe: makeSword, item: sword },
			{ recipe: makeSticks, item: stick },
			{ recipe: makePlanks, item: planks },
		]);
		expect(show(solveFirst(removed))).toEqual({
			runs: ["1", "1", "1"],
			inputs: [
				[pickaxe, "1"],
				[log, "1"],
			],
			leftovers: [[stick, "3"]],
		});
	});

	it("lists what its Stream lacks as an Input, while the Processes it drew from stay for others", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target(pickaxe, 1)],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makeSticks, item: stick },
				{ recipe: makePlanks, item: planks },
			],
		});

		expect(show(solveFirst(removeFirst(bundle, 1)))).toEqual({
			runs: ["1", "1"],
			inputs: [
				[stick, "2"],
				[log, "1"],
			],
			leftovers: [[planks, "1"]],
		});
	});

	it("removes every Process no Target needs, also one kept when its Target was removed", () => {
		const bundle = bundleOf(woodworking, {
			// The sword was a Target too, and the player removed it.
			targets: [target(pickaxe, 1)],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makeSword, item: sword },
				{ recipe: makeSticks, item: stick },
				{ recipe: makePlanks, item: planks },
			],
		});

		expect(removeFirst(bundle, 0).flowsheets[0]?.processes).toEqual([]);
	});

	it("names the Processes it removes, for the player to confirm", () => {
		const flowsheet: Flowsheet = {
			...emptyFlowsheet,
			targets: [target(pickaxe, 1)],
			processes: [
				{ recipe: makePickaxe, item: pickaxe },
				{ recipe: makePlanks, item: planks },
				{ recipe: makeSticks, item: stick },
			],
		};
		const recipes = bundleOf(woodworking, flowsheet).recipes;

		expect(processesRemovedWith(flowsheet, 2, recipes)).toEqual([2]);
		expect(processesRemovedWith(flowsheet, 0, recipes)).toEqual([0, 1, 2]);
	});
});

describe("a Flowsheet with a Loop", () => {
	const ingot = "minecraft:iron_ingot";
	const block = "minecraft:iron_block";
	const rawIron = "minecraft:raw_iron";
	const storage = [
		crafting([[ingot, 9]], [[block, 1]]),
		crafting([[block, 1]], [[ingot, 9]]),
	];

	describe("Iron Ingots made from Iron Blocks made from those Iron Ingots", () => {
		// Each Ingot needs 9 Ingots back, so the Loop needs as much as it makes.
		const ingotsFromBlocks = (flowsheet: Partial<Flowsheet>) =>
			bundleOf(storage, {
				...flowsheet,
				processes: [
					{ recipe: 1, item: ingot },
					{ recipe: 0, item: block },
				],
			});
		const loop = { kind: "loop", items: [ingot, block], processes: [0, 1] };

		it("is a Loop that can't balance in total mode, left out with the Streams and Processes in it", () => {
			const bundle = ingotsFromBlocks({ targets: [target(ingot, 1)] });

			expect(show(solveFirst(bundle))).toEqual({
				runs: [loop, loop],
				inputs: [[ingot, "1"]],
				leftovers: [],
			});
		});

		it("runs 0 times when nothing draws from it, like any Process no Target needs", () => {
			const bundle = ingotsFromBlocks({ targets: [] });

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["0", "0"],
				inputs: [],
				leftovers: [],
			});
		});

		it("is a Loop that can't balance in rate mode too", () => {
			const bundle = ingotsFromBlocks({
				mode: "rate",
				targets: [target(ingot, 1)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				runs: [loop, loop],
				inputs: [[ingot, "1"]],
				leftovers: [],
			});
		});
	});

	it("names a Loop's Streams in the direction they flow, from the Stream its first Process in the Flowsheet fills", () => {
		const bundle = bundleOf(storage, {
			targets: [target(block, 1)],
			processes: [
				{ recipe: 0, item: block },
				{ recipe: 1, item: ingot },
			],
		});
		const loop = { kind: "loop", items: [block, ingot], processes: [0, 1] };

		expect(show(solveFirst(bundle))).toEqual({
			runs: [loop, loop],
			inputs: [[block, "1"]],
			leftovers: [],
		});
	});

	it("solves the Processes outside the Loop, naming the Loop from its first Process in the Flowsheet", () => {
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
		const loop = { kind: "loop", items: [block, ingot], processes: [1, 2] };

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", loop, loop],
			inputs: [[ingot, "1"]],
			leftovers: [],
		});
	});

	it("names the Loop that can't balance, and solves another Loop that shares Processes with it", () => {
		const glue = "create:super_glue";
		// Gluing Iron Blocks draws Glue, and making Glue draws Iron Ingots, so
		// the Glue Loop and the Iron Loop depend on each other.
		const bundle = bundleOf(
			[
				...storage,
				{
					machine: "Mixing",
					ingredients: [
						{ item: glue, amount: 1 },
						{ item: ingot, amount: 1 },
					],
					outputs: [{ item: glue, amount: 2 }],
				},
				crafting(
					[
						[ingot, 9],
						[glue, 1],
					],
					[[block, 1]],
				),
			],
			{
				targets: [target(ingot, 1)],
				processes: [
					{ recipe: 2, item: glue },
					{ recipe: 1, item: ingot },
					{ recipe: 3, item: block },
				],
			},
		);
		const loop = { kind: "loop", items: [ingot, block], processes: [1, 2] };

		expect(show(solveFirst(bundle))).toEqual({
			// Without the Iron Loop, nothing draws Glue.
			runs: ["0", loop, loop],
			inputs: [[ingot, "1"]],
			leftovers: [],
		});
	});

	describe("a tree farm that replants its own Saplings", () => {
		const sapling = "minecraft:oak_sapling";
		const farm: Recipe = {
			machine: "Tree Farm",
			ingredients: [{ item: sapling, amount: 1 }],
			outputs: [
				{ item: log, amount: 4 },
				{ item: sapling, amount: 2 },
			],
		};
		/** The farm filling the Log Stream, its Saplings sent back into the Sapling Stream. */
		const replanting = (flowsheet: Partial<Flowsheet>) =>
			bundleOf(
				[farm],
				sendByproduct(
					{
						...emptyFlowsheet,
						...flowsheet,
						processes: [{ recipe: 0, item: log }],
					},
					0,
					sapling,
				),
			);

		it("runs 3 times for 9 Logs in total mode, needing no Saplings and leaving 3 Logs and 3 Saplings", () => {
			const bundle = replanting({ targets: [target(log, 9)] });

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["3"],
				inputs: [[sapling, "0"]],
				leftovers: [
					[log, "3"],
					[sapling, "3"],
				],
			});
		});

		it("runs 2 times per minute for 8 Logs per minute in rate mode", () => {
			const bundle = replanting({
				mode: "rate",
				rateUnit: "minute",
				targets: [target(log, 8)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["2"],
				inputs: [[sapling, "0"]],
				leftovers: [[sapling, "2"]],
			});
		});
	});

	describe("Bone Meal from composting the Wheat Seeds that Bone Meal grows", () => {
		const boneMeal = "minecraft:bone_meal";
		const seeds = "minecraft:wheat_seeds";
		const farming: Recipe[] = [
			{
				machine: "Composter",
				ingredients: [{ item: seeds, amount: 7 }],
				outputs: [{ item: boneMeal, amount: 1 }],
			},
			{
				machine: "Wheat Farm",
				ingredients: [{ item: boneMeal, amount: 2 }],
				outputs: [{ item: seeds, amount: 16 }],
			},
		];
		const composting = (flowsheet: Partial<Flowsheet>) =>
			bundleOf(farming, {
				...flowsheet,
				targets: [target(boneMeal, 1)],
				processes: [
					{ recipe: 0, item: boneMeal },
					{ recipe: 1, item: seeds },
				],
			});

		it("is solved exactly in rate mode, though repeating the calculation would only get there in the limit", () => {
			// Composting once for the Target draws Seeds, growing them draws Bone
			// Meal, which means composting more: 1, 1 + 7/8, 1 + 7/8 + 49/64, …
			const bundle = composting({ mode: "rate", rateUnit: "minute" });

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["8", "7/2"],
				inputs: [],
				leftovers: [],
			});
		});

		it("in total mode, runs each Process more when rounding up another's Runs makes its Stream lack more", () => {
			// Rounding 8 and 7/2 up to 8 and 4 grows with 8 Bone Meal, which
			// leaves none for the Target, so the Composter runs once more.
			const bundle = composting({});

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["9", "4"],
				inputs: [],
				leftovers: [[seeds, "1"]],
			});
		});
	});

	it("solves a Loop that a Byproduct closes", () => {
		const nugget = "minecraft:iron_nugget";
		// Smelting Raw Iron gives a Nugget, which goes back into making Raw Iron.
		const bundle = bundleOf(
			[
				...storage,
				crafting(
					[[rawIron, 1]],
					[
						[ingot, 1],
						[nugget, 1],
					],
				),
				crafting([[nugget, 9]], [[rawIron, 1]]),
			],
			sendByproduct(
				{
					...emptyFlowsheet,
					targets: [target(ingot, 1)],
					processes: [
						{ recipe: 2, item: ingot },
						{ recipe: 3, item: rawIron },
					],
				},
				0,
				nugget,
			),
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1"],
			// The Nugget from smelting covers 1 of the 9 that making Raw Iron draws.
			inputs: [[nugget, "8"]],
			leftovers: [],
		});
	});

	it("solves a Process that draws from the Stream it fills", () => {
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

		expect(show(solveFirst(bundle))).toEqual({
			// Each Run puts 2 Saplings into the Stream it draws 1 from.
			runs: ["1"],
			inputs: [],
			leftovers: [[log, "6"]],
		});
	});

	it("is cut by removing one of its Processes, keeping the rest that leads to a Target", () => {
		const bundle = bundleOf(storage, {
			targets: [target(ingot, 1)],
			processes: [
				{ recipe: 1, item: ingot },
				{ recipe: 0, item: block },
			],
		});
		const removeAt = (index: number) =>
			changeFlowsheet(bundle, 0, (flowsheet) =>
				removeProcess(flowsheet, index, bundle.recipes),
			);

		expect(show(solveFirst(removeAt(1)))).toEqual({
			runs: ["1"],
			inputs: [[block, "1"]],
			leftovers: [[ingot, "8"]],
		});
		// The Iron Block Process only fed the Iron Ingot Process.
		expect(removeAt(0).flowsheets[0]?.processes).toEqual([]);
	});
});
