import { describe, expect, it } from "vitest";
import {
	type Bundle,
	changeFlowsheet,
	changeMode,
	changeRateUnit,
	changeTimePerRun,
	deleteRecipe,
	emptyFlowsheet,
	type Flowsheet,
	leaveByproduct,
	processesRemovedWith,
	type Recipe,
	removeProcess,
	replaceRecipe,
	sendByproduct,
	setItemUnit,
} from "../bundle";
import { Fraction } from "../fraction";
import {
	bundleOf,
	crafting,
	fills,
	log,
	makePickaxe,
	makePlanks,
	makeSticks,
	makeSword,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	type StreamTuple,
	separateSticks,
	stick,
	sword,
	target,
	woodworking,
} from "../testing/woodworking";
import { type Solution, solve } from "./solve";

/**
 * `solution` with every amount written out, as the player reads it. A Process
 * left out of the results shows its problem in place of its Runs.
 */
function show(solution: Solution) {
	return {
		runs: solution.processes.map((result) =>
			result.kind === "runs" ? result.runs.toString() : result,
		),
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

/**
 * The Machine count of each Process in `solution`, or null where it has none.
 * A Process left out of the results shows its problem.
 */
function machines(solution: Solution) {
	return solution.processes.map((result) =>
		result.kind === "runs" ? (result.machines?.toString() ?? null) : result,
	);
}

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

function solveFirst(bundle: Bundle): Solution {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return solve(bundle, flowsheet);
}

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
		const bundle = bundleOf(woodworking, separateSticks);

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
			targets: [target([sheet, 1], 30)],
			processes: [fills(0, [sheet, 1], [[ingot, 1]])],
		});

		const solution = solveFirst(bundle);
		expect(show(solution)).toEqual({
			// per minute: 0.5 Runs per second
			runs: ["30"],
			inputs: [[ingot, 1, "30"]],
			leftovers: [],
		});
		// 0.5 Runs per second × 2.5 seconds = 1.25, rounded up
		expect(machines(solution)).toEqual(["2"]);
	});

	it("keeps each Target's rate when the rate unit changes, and gives Runs per the new unit", () => {
		const bundle = bundleOf([pressing], {
			mode: "rate",
			rateUnit: "minute",
			targets: [target([sheet, 1], 30)],
			processes: [fills(0, [sheet, 1], [[ingot, 1]])],
		});
		const perSecond = changeFlowsheet(bundle, 0, (flowsheet) =>
			changeRateUnit(flowsheet, "second"),
		);

		const solution = solveFirst(perSecond);
		expect(perSecond.flowsheets[0]?.targets).toEqual([
			target([sheet, 1], decimal("0.5")),
		]);
		expect(show(solution)).toEqual({
			runs: ["1/2"],
			inputs: [[ingot, 1, "1/2"]],
			leftovers: [],
		});
		expect(machines(solution)).toEqual(["2"]);
	});

	it("keeps a Target's rate exactly, even where the new unit can't write it as a decimal", () => {
		const bundle = bundleOf([pressing], {
			mode: "rate",
			rateUnit: "minute",
			targets: [target([sheet, 1], 1)],
			processes: [fills(0, [sheet, 1], [[ingot, 1]])],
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
		expect(perMinute.flowsheets[0]?.targets).toEqual([target([sheet, 1], 1)]);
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
		targets: [target([sheet, 1], 30)],
		processes: [
			fills(0, [sheet, 1], [[ingot, 1]]),
			fills(1, [ingot, 1], [["minecraft:raw_iron", 1]]),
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
		targets: [target([stick, 1], 60)],
		processes: [fills(makeSticks, [stick, 1], [[planks, 1]])],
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
			targets: [target([hydrogen, 1], 3)],
			processes: [fills(0, [hydrogen, 1], [[water, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["3/2"],
			inputs: [[water, 1, "3"]],
			leftovers: [[oxygen, "3/2"]],
		});
	});

	describe("switching modes", () => {
		it("rounds each Target up to a whole number when switching to total mode, and counts no Machines", () => {
			const bundle = bundleOf([pressing], {
				mode: "rate",
				rateUnit: "second",
				targets: [target([sheet, 1], decimal("0.5"))],
				processes: [fills(0, [sheet, 1], [[ingot, 1]])],
			});
			const total = changeFlowsheet(bundle, 0, (flowsheet) =>
				changeMode(flowsheet, "total"),
			);

			const solution = solveFirst(total);
			expect(total.flowsheets[0]?.targets).toEqual([target([sheet, 1], 1)]);
			expect(show(solution)).toEqual({
				runs: ["1"],
				inputs: [[ingot, 1, "1"]],
				leftovers: [],
			});
			expect(machines(solution)).toEqual([null]);
		});

		it("keeps each Target's number when switching to rate mode, as a rate per the rate unit", () => {
			const bundle = bundleOf([pressing], {
				mode: "total",
				rateUnit: "minute",
				targets: [target([sheet, 1], 64)],
				processes: [fills(0, [sheet, 1], [[ingot, 1]])],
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
	const cobblestone = "minecraft:cobblestone";
	/** Crushing Cobblestone into Gravel, with a 10% chance of Flint. */
	const crushing: Recipe = {
		machine: "Crushing",
		ingredients: [{ item: cobblestone, amount: 1 }],
		outputs: [
			{ item: gravel, amount: 1 },
			{ item: flint, amount: 1, chance: 10 },
		],
	};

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
			targets: [target([nugget, 1], 2)],
			processes: [fills(0, [nugget, 1], [[gravel, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 2 Iron Nuggets at 1/8 per Run, and 1/4 Flint per Run
			runs: ["16"],
			inputs: [[gravel, 1, "16"]],
			leftovers: [[flint, "4"]],
		});
	});

	it("counts Chance Outputs without floating-point error", () => {
		const bundle = bundleOf([crushing], {
			targets: [target([flint, 1], 3)],
			processes: [fills(0, [flint, 1], [[cobblestone, 1]])],
		});

		// In floating point, 3 / 0.1 is 30.000000000000004, which rounds up to 31.
		expect(show(solveFirst(bundle))).toEqual({
			runs: ["30"],
			inputs: [[cobblestone, 1, "30"]],
			leftovers: [[gravel, "30"]],
		});
	});

	it("counts a Chance Output sent into a Stream at its expected amount", () => {
		const bundle = bundleOf(
			[crushing],
			sendByproduct(
				{
					...emptyFlowsheet,
					targets: [target([gravel, 1], 30), target([flint, 1], 5)],
					processes: [fills(0, [gravel, 1], [[cobblestone, 1]])],
				},
				0,
				{ item: flint, stream: 1 },
			),
		);

		// 30 Runs send 3 Flint, not the 3.0000000000000004 of floating point.
		expect(show(solveFirst(bundle))).toEqual({
			runs: ["30"],
			inputs: [
				[flint, 1, "2"],
				[cobblestone, 1, "30"],
			],
			leftovers: [],
		});
	});

	it("adds up a guaranteed Output and a Chance Output of the same Item", () => {
		const ore = "minecraft:iron_ore";
		const crushed = "create:crushed_raw_iron";
		const experience = "create:experience_nugget";
		const oreCrushing: Recipe = {
			machine: "Crushing",
			ingredients: [{ item: ore, amount: 1 }],
			outputs: [
				{ item: crushed, amount: 1 },
				{ item: crushed, amount: 1, chance: 75 },
				{ item: experience, amount: 1, chance: 75 },
			],
		};
		const bundle = bundleOf([oreCrushing], {
			targets: [target([crushed, 1], 10)],
			processes: [fills(0, [crushed, 1], [[ore, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 1.75 Crushed Raw Iron per Run
			runs: ["6"],
			inputs: [[ore, 1, "6"]],
			leftovers: [
				[crushed, 1, "1/2"],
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
			targets: [target([chocolate, 1], 600)],
			processes: [
				fills(
					0,
					[chocolate, 1],
					[
						[milk, 1],
						[sugar, 1],
						[cocoa, 1],
					],
				),
			],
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
				[milk, 1, "750"],
				[sugar, 1, "3"],
				[cocoa, 1, "3"],
			],
			leftovers: [[chocolate, 1, "150"]],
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
	const sawdust1 = { item: sawdust, stream: 1 };

	/**
	 * A Bundle of `sawmilling` whose one Flowsheet is `flowsheet`, with its first
	 * Process sending its Sawdust into Sawdust 1.
	 */
	function sawdustSent(flowsheet: Flowsheet): Bundle {
		return bundleOf(sawmilling, sendByproduct(flowsheet, 0, sawdust1));
	}

	/** Sawing 12 Planks and crushing Logs for 6 Sawdust. */
	const sawingAndCrushing: Flowsheet = {
		...emptyFlowsheet,
		targets: [target([planks, 1], 12), target([sawdust, 1], 6)],
		processes: [
			fills(sawPlanks, [planks, 1], [[log, 1]]),
			fills(crushLogs, [sawdust, 1], [[log, 1]]),
		],
	};

	it("in rate mode, runs the Process that fills a Stream for exactly what its Byproducts don't cover", () => {
		const bundle = sawdustSent({
			...sawingAndCrushing,
			mode: "rate",
			rateUnit: "minute",
			targets: [target([planks, 1], 9), target([sawdust, 1], 6)],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 3/2 sawing Runs give 3/2 Sawdust, so 9/2 are left for the Crusher
			runs: ["3/2", "9/8"],
			inputs: [[log, 1, "21/8"]],
			leftovers: [],
		});
	});

	it("runs the Process that fills a Stream only for what its Byproducts don't cover", () => {
		expect(show(solveFirst(sawdustSent(sawingAndCrushing)))).toEqual({
			// 2 Sawdust come from sawing, so 4 are left for 1 Crusher Run
			runs: ["2", "1"],
			inputs: [[log, 1, "3"]],
			leftovers: [],
		});
	});

	it("gathers what Byproducts don't cover when no Process fills the Stream", () => {
		const bundle = sawdustSent({
			...sawingAndCrushing,
			processes: [fills(sawPlanks, [planks, 1], [[log, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [
				[sawdust, 1, "4"],
				[log, 1, "2"],
			],
			leftovers: [],
		});
	});

	it("runs the Process that fills a Stream 0 times when Byproducts make more than is drawn, and leaves the rest over", () => {
		const bundle = sawdustSent({
			...sawingAndCrushing,
			targets: [target([planks, 1], 30), target([sawdust, 1], 3)],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["5", "0"],
			inputs: [[log, 1, "5"]],
			leftovers: [[sawdust, 1, "2"]],
		});
	});

	it("leaves Byproducts over when no Stream draws them", () => {
		const bundle = sawdustSent({
			...emptyFlowsheet,
			targets: [target([planks, 1], 12)],
			processes: [fills(sawPlanks, [planks, 1], [[log, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [[log, 1, "2"]],
			leftovers: [[sawdust, 1, "2"]],
		});
	});

	it("supplies only the Stream a Byproduct is sent into, not another Stream of its Item", () => {
		const bundle = bundleOf(
			sawmilling,
			sendByproduct(
				{
					...sawingAndCrushing,
					targets: [...sawingAndCrushing.targets, target([sawdust, 2], 3)],
				},
				0,
				{ item: sawdust, stream: 2 },
			),
		);

		expect(show(solveFirst(bundle))).toEqual({
			// Sawdust 1 gets nothing from sawing, so crushing makes all 6.
			runs: ["2", "2"],
			inputs: [
				[sawdust, 2, "1"],
				[log, 1, "4"],
			],
			leftovers: [[sawdust, 1, "2"]],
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
						targets: [target([sawdust, 1], 10)],
						...flowsheet,
						processes: [
							fills(crushPlanks, [sawdust, 1], [[planks, 1]]),
							fills(sawPlanks, [planks, 1], [[log, 1]]),
						],
					},
					1,
					sawdust1,
				),
			);

		it("are solved together in rate mode", () => {
			const bundle = crushingSawnPlanks({ mode: "rate" });

			expect(show(solveFirst(bundle))).toEqual({
				// 2 × 60/13 crushed + 10/13 from sawing = 10 Sawdust, and
				// 6 × 10/13 sawn = the 60/13 Planks crushing draws.
				runs: ["60/13", "10/13"],
				inputs: [[log, 1, "10/13"]],
				leftovers: [],
			});
		});

		it("are solved together in total mode, each rounded up", () => {
			const bundle = crushingSawnPlanks({});

			expect(show(solveFirst(bundle))).toEqual({
				// 5 Runs crush 5 of the 6 Planks 1 Run saws, and make 10 Sawdust,
				// so with the 1 from sawing, 1 is left over.
				runs: ["5", "1"],
				inputs: [[log, 1, "1"]],
				leftovers: [
					[sawdust, 1, "1"],
					[planks, 1, "1"],
				],
			});
		});

		it("run the Process that fills a Stream 0 times when Byproducts make more than is drawn from it", () => {
			const bundle = crushingSawnPlanks({
				targets: [target([planks, 1], 30), target([sawdust, 1], 3)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				// Sawing 30 Planks gives 5 Sawdust, 2 more than the Target draws.
				runs: ["0", "5"],
				inputs: [[log, 1, "5"]],
				leftovers: [[sawdust, 1, "2"]],
			});
		});
	});

	/** What sawing and crushing need and leave when sawing leaves its Sawdust over. */
	const sawdustLeftOver = {
		runs: ["2", "2"],
		inputs: [[log, 1, "4"]],
		leftovers: [
			[sawdust, 1, "2"],
			[sawdust, "2"],
		],
	};

	it("leaves a Byproduct over again when the player takes it back out of the Stream", () => {
		const left = changeFlowsheet(
			sawdustSent(sawingAndCrushing),
			0,
			(flowsheet) => leaveByproduct(flowsheet, 0, sawdust),
		);

		expect(show(solveFirst(left))).toEqual(sawdustLeftOver);
	});

	it("forgets where a Byproduct went once its Recipe no longer makes it", () => {
		const withoutSawdust = replaceRecipe(
			sawdustSent(sawingAndCrushing),
			sawPlanks,
			crafting([[log, 1]], [[planks, 6]]),
		);
		const withSawdustAgain = replaceRecipe(
			withoutSawdust,
			sawPlanks,
			sawmilling[sawPlanks] as Recipe,
		);

		expect(show(solveFirst(withSawdustAgain))).toEqual(sawdustLeftOver);
	});
});

describe("the Streams of a solved Flowsheet", () => {
	/** What each Stream carries, by its Item and number, as the player reads it. */
	function streamsOf(solution: Solution) {
		return Object.fromEntries(
			solution.streams.map(({ item, stream, putIn, leftover }) => [
				`${item} ${stream}`,
				`${putIn} put in, ${leftover} left over`,
			]),
		);
	}

	it("says how much each Stream is put in, and how much of that is left over", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(streamsOf(solveFirst(bundle))).toEqual({
			[`${pickaxe} 1`]: "1 put in, 0 left over",
			// 1 Stick Run makes 4; the pickaxe draws 2.
			[`${stick} 1`]: "4 put in, 2 left over",
			// 2 Plank Runs make 8; the pickaxe draws 3, and the Stick Run 2.
			[`${planks} 1`]: "8 put in, 3 left over",
			// An Input covers exactly what is drawn.
			[`${log} 1`]: "2 put in, 0 left over",
		});
	});

	it("balances the Streams of a Loop, such as the Saplings a tree farm replants", () => {
		const sapling = "minecraft:oak_sapling";
		const bundle = bundleOf(
			[
				crafting(
					[[sapling, 1]],
					[
						[log, 4],
						[sapling, 2],
					],
				),
			],
			sendByproduct(
				{
					...emptyFlowsheet,
					targets: [target([log, 1], 9)],
					processes: [fills(0, [log, 1], [[sapling, 1]])],
				},
				0,
				{ item: sapling, stream: 1 },
			),
		);

		expect(streamsOf(solveFirst(bundle))).toEqual({
			// 3 Runs make 12 Logs for the Target's 9.
			[`${log} 1`]: "12 put in, 3 left over",
			// They put 6 Saplings back, and draw 3 of them.
			[`${sapling} 1`]: "6 put in, 3 left over",
		});
	});

	it("keeps separate Streams of the same Item apart", () => {
		const bundle = bundleOf(woodworking, separateSticks);

		expect(streamsOf(solveFirst(bundle))).toMatchObject({
			// The pickaxe draws 2 Sticks, and the sword 1.
			[`${stick} 1`]: "4 put in, 2 left over",
			[`${stick} 2`]: "4 put in, 3 left over",
		});
	});

	it("includes the Stream of a Process that nothing draws from", () => {
		const bundle = bundleOf(woodworking, {
			// The Target was Planks, and the player changed it to Sticks.
			targets: [target([stick, 1], 4)],
			processes: [fills(makePlanks, [planks, 1], [[log, 1]])],
		});

		expect(streamsOf(solveFirst(bundle))).toEqual({
			[`${stick} 1`]: "4 put in, 0 left over",
			[`${planks} 1`]: "0 put in, 0 left over",
			[`${log} 1`]: "0 put in, 0 left over",
		});
	});

	describe("with Byproducts sent into them", () => {
		const sawdust = "mekanism:sawdust";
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
		];
		const [sawPlanks, crushLogs] = [0, 1];
		const sawing = {
			...fills(sawPlanks, [planks, 1], [[log, 1]]),
			sentByproducts: { [sawdust]: 1 },
		};

		it("counts what Byproducts send in next to what the Process that fills the Stream makes", () => {
			const bundle = bundleOf(sawmilling, {
				targets: [target([planks, 1], 12), target([sawdust, 1], 6)],
				processes: [sawing, fills(crushLogs, [sawdust, 1], [[log, 1]])],
			});

			expect(streamsOf(solveFirst(bundle))).toMatchObject({
				// 2 sawing Runs send 2, and 1 crushing Run makes 4.
				[`${sawdust} 1`]: "6 put in, 0 left over",
			});
		});

		it("counts what Byproducts send into a Stream no Process fills, with what is beyond what is drawn left over", () => {
			const bundle = bundleOf(sawmilling, {
				targets: [target([planks, 1], 30), target([sawdust, 1], 3)],
				processes: [sawing],
			});

			expect(streamsOf(solveFirst(bundle))).toMatchObject({
				// 5 sawing Runs send 5; the Target draws 3, so no Input is needed.
				[`${sawdust} 1`]: "5 put in, 2 left over",
			});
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
				[stick, 1, "2"],
				[log, 1, "1"],
			],
			leftovers: [[planks, 1, "1"]],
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

describe("removing a Process", () => {
	/** `bundle` with the Process at `index` of its first Flowsheet removed. */
	const removeFirst = (bundle: Bundle, index: number) =>
		changeFlowsheet(bundle, 0, (flowsheet) =>
			removeProcess(flowsheet, index, bundle.recipes),
		);

	it("removes the Processes that only fed it, and its Item is an Input again", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		const removed = removeFirst(bundle, 0);

		expect(removed.flowsheets[0]?.processes).toEqual([]);
		// Nothing draws from the Stick, Planks, and Log Streams any more.
		expect(show(solveFirst(removed))).toEqual({
			runs: [],
			inputs: [[pickaxe, 1, "1"]],
			leftovers: [],
		});
	});

	it("keeps a Process that still leads to a Target, such as Sticks shared by a pickaxe and a sword", () => {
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
				fills(makePlanks, [planks, 1], [[log, 1]]),
			],
		});

		const removed = removeFirst(bundle, 0);

		expect(removed.flowsheets[0]?.processes).toEqual([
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
		]);
		expect(show(solveFirst(removed))).toEqual({
			runs: ["1", "1", "1"],
			inputs: [
				[pickaxe, 1, "1"],
				[log, 1, "1"],
			],
			leftovers: [[stick, 1, "3"]],
		});
	});

	it("removes a Stream's Process that only fed it, while another Stream of the same Item keeps its own", () => {
		const bundle = bundleOf(woodworking, separateSticks);

		// Removing the sword's Process removes Stick 2's, and Stick 1's stays.
		expect(removeFirst(bundle, 1).flowsheets[0]?.processes).toEqual([
			fills(
				makePickaxe,
				[pickaxe, 1],
				[
					[planks, 1],
					[stick, 1],
				],
			),
			fills(makeSticks, [stick, 1], [[planks, 1]]),
		]);
	});

	it("lists what its Stream lacks as an Input, while the Processes it drew from stay for others", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(show(solveFirst(removeFirst(bundle, 1)))).toEqual({
			runs: ["1", "1"],
			inputs: [
				[stick, 1, "2"],
				[log, 1, "1"],
			],
			leftovers: [[planks, 1, "1"]],
		});
	});

	it("removes every Process no Target needs, also one kept when its Target was removed", () => {
		const bundle = bundleOf(woodworking, {
			// The sword was a Target too, and the player removed it.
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
		});

		expect(removeFirst(bundle, 0).flowsheets[0]?.processes).toEqual([]);
	});

	it("names the Processes it removes, for the player to confirm", () => {
		const flowsheet: Flowsheet = {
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
				fills(makePlanks, [planks, 1], [[log, 1]]),
				fills(makeSticks, [stick, 1], [[planks, 1]]),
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
	const ingot1 = { item: ingot, stream: 1 };
	const block1 = { item: block, stream: 1 };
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
					fills(1, [ingot, 1], [[block, 1]]),
					fills(0, [block, 1], [[ingot, 1]]),
				],
			});
		const loop = { kind: "loop", streams: [ingot1, block1], processes: [0, 1] };

		it("is a Loop that can't balance in total mode, left out with the Streams and Processes in it", () => {
			const bundle = ingotsFromBlocks({ targets: [target([ingot, 1], 1)] });

			expect(show(solveFirst(bundle))).toEqual({
				runs: [loop, loop],
				inputs: [[ingot, 1, "1"]],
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
				targets: [target([ingot, 1], 1)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				runs: [loop, loop],
				inputs: [[ingot, 1, "1"]],
				leftovers: [],
			});
		});
	});

	it("names a Loop's Streams in the direction they flow, from the Stream its first Process in the Flowsheet fills", () => {
		const bundle = bundleOf(storage, {
			targets: [target([block, 1], 1)],
			processes: [
				fills(0, [block, 1], [[ingot, 1]]),
				fills(1, [ingot, 1], [[block, 1]]),
			],
		});
		const loop = { kind: "loop", streams: [block1, ingot1], processes: [0, 1] };

		expect(show(solveFirst(bundle))).toEqual({
			runs: [loop, loop],
			inputs: [[block, 1, "1"]],
			leftovers: [],
		});
	});

	it("solves the Processes outside the Loop, naming the Loop from its first Process in the Flowsheet", () => {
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
		const loop = { kind: "loop", streams: [block1, ingot1], processes: [1, 2] };

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", loop, loop],
			inputs: [[ingot, 1, "1"]],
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
				targets: [target([ingot, 1], 1)],
				processes: [
					fills(
						2,
						[glue, 1],
						[
							[glue, 1],
							[ingot, 1],
						],
					),
					fills(1, [ingot, 1], [[block, 1]]),
					fills(
						3,
						[block, 1],
						[
							[ingot, 1],
							[glue, 1],
						],
					),
				],
			},
		);
		const loop = { kind: "loop", streams: [ingot1, block1], processes: [1, 2] };

		expect(show(solveFirst(bundle))).toEqual({
			// Without the Iron Loop, nothing draws Glue.
			runs: ["0", loop, loop],
			inputs: [[ingot, 1, "1"]],
			leftovers: [],
		});
	});

	const sapling = "minecraft:oak_sapling";

	describe("a tree farm that replants its own Saplings", () => {
		/**
		 * The tree farm, filling Oak Log 1 from Sapling 1, with its Saplings sent
		 * into `saplings`, for 9 Logs unless `flowsheet` says otherwise.
		 */
		const replanting = (
			saplings: StreamTuple,
			flowsheet: Partial<Flowsheet> = {},
		) =>
			bundleOf(
				[
					crafting(
						[[sapling, 1]],
						[
							[log, 4],
							[sapling, 2],
						],
					),
				],
				sendByproduct(
					{
						...emptyFlowsheet,
						targets: [target([log, 1], 9)],
						...flowsheet,
						processes: [fills(0, [log, 1], [[sapling, 1]])],
					},
					0,
					{ item: saplings[0], stream: saplings[1] },
				),
			);

		it("runs 3 times for 9 Logs in total mode, needing no Saplings and leaving 3 Logs and 3 Saplings", () => {
			expect(show(solveFirst(replanting([sapling, 1])))).toEqual({
				runs: ["3"],
				inputs: [[sapling, 1, "0"]],
				leftovers: [
					[log, 1, "3"],
					[sapling, 1, "3"],
				],
			});
		});

		it("runs 2 times per minute for 8 Logs per minute in rate mode", () => {
			const bundle = replanting([sapling, 1], {
				mode: "rate",
				rateUnit: "minute",
				targets: [target([log, 1], 8)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["2"],
				inputs: [[sapling, 1, "0"]],
				leftovers: [[sapling, 1, "2"]],
			});
		});

		it("has no Loop when the Saplings go into another Stream of Saplings than the one it draws", () => {
			expect(show(solveFirst(replanting([sapling, 2])))).toEqual({
				runs: ["3"],
				inputs: [[sapling, 1, "3"]],
				leftovers: [
					[log, 1, "3"],
					[sapling, 2, "6"],
				],
			});
		});
	});

	const farm: Recipe = {
		machine: "Tree Farm",
		ingredients: [{ item: sapling, amount: 1 }],
		outputs: [
			{ item: sapling, amount: 2 },
			{ item: log, amount: 6 },
		],
	};

	it("solves a Process that draws from the Stream it fills", () => {
		const bundle = bundleOf([farm], {
			targets: [target([sapling, 1], 1)],
			processes: [fills(0, [sapling, 1], [[sapling, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// Each Run puts 2 Saplings into the Stream it draws 1 from.
			runs: ["1"],
			inputs: [],
			leftovers: [[log, "6"]],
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
				targets: [target([boneMeal, 1], 1)],
				processes: [
					fills(0, [boneMeal, 1], [[seeds, 1]]),
					fills(1, [seeds, 1], [[boneMeal, 1]]),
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
				leftovers: [[seeds, 1, "1"]],
			});
		});
	});

	it("solves a Loop that a Byproduct closes", () => {
		const rawIron = "minecraft:raw_iron";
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
					targets: [target([ingot, 1], 1)],
					processes: [
						fills(2, [ingot, 1], [[rawIron, 1]]),
						fills(3, [rawIron, 1], [[nugget, 1]]),
					],
				},
				0,
				{ item: nugget, stream: 1 },
			),
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1"],
			// The Nugget from smelting covers 1 of the 9 that making Raw Iron draws.
			inputs: [[nugget, 1, "8"]],
			leftovers: [],
		});
	});

	it("is cut by removing one of its Processes, keeping the rest that leads to a Target", () => {
		const bundle = bundleOf(storage, {
			targets: [target([ingot, 1], 1)],
			processes: [
				fills(1, [ingot, 1], [[block, 1]]),
				fills(0, [block, 1], [[ingot, 1]]),
			],
		});
		const removeAt = (index: number) =>
			changeFlowsheet(bundle, 0, (flowsheet) =>
				removeProcess(flowsheet, index, bundle.recipes),
			);

		expect(show(solveFirst(removeAt(1)))).toEqual({
			runs: ["1"],
			inputs: [[block, 1, "1"]],
			leftovers: [[ingot, 1, "8"]],
		});
		// The Iron Block Process only fed the Iron Ingot Process.
		expect(removeAt(0).flowsheets[0]?.processes).toEqual([]);
	});
});
