import { describe, expect, it } from "vitest";
import {
	addDraw,
	addItemToTag,
	type Bundle,
	type Connection,
	changeConnections,
	changeFlowsheet,
	changeRateUnit,
	deleteRecipe,
	disconnect,
	expandIngredient,
	expandItem,
	type Flowsheet,
	fixProcess,
	fixStream,
	type ItemId,
	type Recipe,
	removeItemFromTag,
	removeProcess,
	removeTarget,
	replaceRecipe,
	replaceTarget,
	type Stream,
	setItemUnit,
	setOutputStream,
	setTagUnit,
	type Tag,
	type Target,
} from "../bundle";
import { Fraction } from "../fraction";
import {
	anyPlanks,
	bundleOf,
	crafting,
	type DrawTuple,
	type FlowsheetSketch,
	fills,
	flowsheetOf,
	log,
	makePickaxe,
	makePlanks,
	makeSticks,
	makeSword,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	planksTag,
	process,
	type StreamTuple,
	separateSticks,
	spruceLog,
	sprucePlanks,
	stick,
	sticksFromAny,
	sticksFromBoth,
	sword,
	target,
	woodenTools,
	woodworking,
} from "../testing/woodworking";
import { type Solution, solve } from "./solve";

/**
 * `solution` with every amount written out, as the player reads it. What is
 * gathered at Ingredients shows only when some Ingredient draws from no
 * Stream, and what is left over at Outputs only when some Output goes into
 * none.
 */
function show(solution: Solution) {
	const amounts = (list: Solution["inputs"]) =>
		list.map(({ item, stream, amount }) => [item, stream, amount.toString()]);
	const atProcesses = (
		list: (
			| Solution["gathered"][number]
			| Solution["outputLeftovers"][number]
		)[],
	) =>
		list.map((at) => [
			at.process,
			"tag" in at ? at.tag : at.item,
			at.amount.toString(),
		]);
	return {
		runs: solution.processes.map(({ runs }) => runs.toString()),
		inputs: amounts(solution.inputs),
		leftovers: amounts(solution.leftovers),
		...(solution.gathered.length > 0 && {
			gathered: atProcesses(solution.gathered),
		}),
		...(solution.outputLeftovers.length > 0 && {
			outputLeftovers: atProcesses(solution.outputLeftovers),
		}),
	};
}

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

/** The Bundle's first Flowsheet. */
function first(bundle: Bundle): Flowsheet {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return flowsheet;
}

function solveFirst(bundle: Bundle): Solution {
	return solve(bundle, first(bundle));
}

/** `bundle` with its first Flowsheet's Process at `index` sending its `stream.item` Output into `stream`. */
function sendOutput(bundle: Bundle, index: number, stream: Stream): Bundle {
	return changeFlowsheet(bundle, 0, (flowsheet) =>
		setOutputStream(flowsheet, index, stream),
	);
}

/** A Recipe of `machine`, with its Ingredients and Outputs as [Item, amount]. */
function recipe(
	machine: string,
	ingredients: [ItemId, number][],
	outputs: [ItemId, number][],
): Recipe {
	return { ...crafting(ingredients, outputs), machine };
}

describe("solving a Flowsheet in total mode", () => {
	it("chooses whole Runs, so the Streams that feed a Process cover them", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [[log, 1, "2"]],
			leftovers: [
				[planks, 1, "3"],
				[stick, 1, "2"],
			],
		});
	});

	it("needs no Input for a Recipe without Ingredients", () => {
		const cobblestone = "minecraft:cobblestone";
		const generator = recipe("Cobblestone Generator", [], [[cobblestone, 1]]);
		const bundle = bundleOf([generator], {
			targets: [target([cobblestone, 1], 64)],
			processes: [fills(0, [cobblestone, 1], [])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["64"],
			inputs: [],
			leftovers: [],
		});
	});

	it("leaves an Output that nothing draws over in its own Stream", () => {
		const water = "minecraft:water";
		const hydrogen = "mekanism:hydrogen";
		const oxygen = "mekanism:oxygen";
		const electrolysis = recipe(
			"Electrolytic Separator",
			[[water, 2]],
			[
				[hydrogen, 2],
				[oxygen, 1],
			],
		);
		const bundle = bundleOf([electrolysis], {
			targets: [target([hydrogen, 1], 3)],
			processes: [
				process(
					0,
					[[water, 1]],
					[
						[hydrogen, 1],
						[oxygen, 1],
					],
				),
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [[water, 1, "4"]],
			leftovers: [
				[hydrogen, 1, "1"],
				[oxygen, 1, "2"],
			],
		});
	});

	it("lists every Stream that something draws from and nothing puts into as an Input, even when none of it is needed", () => {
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

describe("choosing how the Processes run", () => {
	const [a, a2, b, c, d, e] = ["a", "a2", "b", "c", "d", "e"].map(
		(name) => `test:${name}`,
	) as [ItemId, ItemId, ItemId, ItemId, ItemId, ItemId];

	describe("A → C, B → C + D, C + D → E", () => {
		const recipes = [
			crafting([[a, 1]], [[c, 3]]),
			crafting(
				[[b, 1]],
				[
					[c, 1],
					[d, 1],
				],
			),
			crafting(
				[
					[c, 2],
					[d, 1],
				],
				[[e, 1]],
			),
		];
		/** The Processes in the order of the Recipes above. */
		const sketch: FlowsheetSketch = {
			targets: [target([e, 1], 3)],
			processes: [
				fills(0, [c, 1], [[a, 1]]),
				process(
					1,
					[[b, 1]],
					[
						[c, 1],
						[d, 1],
					],
				),
				fills(
					2,
					[e, 1],
					[
						[c, 1],
						[d, 1],
					],
				),
			],
		};
		const expected = {
			// What E needs of D sets B's Runs, and A covers only the C that B doesn't.
			runs: ["1", "3", "3"],
			inputs: [
				[a, 1, "1"],
				[b, 1, "3"],
			],
			leftovers: [],
		};

		it("covers what E needs of C with B's C first, and A's for the rest, in total mode", () => {
			expect(show(solveFirst(bundleOf(recipes, sketch)))).toEqual(expected);
		});

		it("gives the same numbers per minute in rate mode", () => {
			const bundle = bundleOf(recipes, { ...sketch, mode: "rate" });

			expect(show(solveFirst(bundle))).toEqual(expected);
		});
	});

	it("lets the Process added first cover the need when two need the same", () => {
		const bundle = bundleOf(
			[crafting([[a, 1]], [[c, 1]]), crafting([[a2, 1]], [[c, 1]])],
			{
				targets: [target([c, 1], 4)],
				processes: [fills(0, [c, 1], [[a, 1]]), fills(1, [c, 1], [[a2, 1]])],
			},
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["4", "0"],
			inputs: [
				[a, 1, "4"],
				[a2, 1, "0"],
			],
			leftovers: [],
		});
	});

	it("runs the Process that needs the least Input, even when it leaves something over", () => {
		const bundle = bundleOf(
			[
				crafting([[a, 100]], [[c, 1]]),
				crafting(
					[[b, 1]],
					[
						[c, 1],
						[d, 1],
					],
				),
			],
			{
				targets: [target([c, 1], 1)],
				processes: [fills(0, [c, 1], [[a, 1]]), fills(1, [c, 1], [[b, 1]])],
			},
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["0", "1"],
			inputs: [
				[a, 1, "0"],
				[b, 1, "1"],
			],
			leftovers: [],
			outputLeftovers: [[1, d, "1"]],
		});
	});

	it("counts 1000 mB of a fluid as one Item", () => {
		const water = "minecraft:water";
		const iron = "minecraft:iron_ingot";
		const bundle = setItemUnit(
			bundleOf(
				[crafting([[iron, 2]], [[c, 1]]), crafting([[water, 1000]], [[c, 1]])],
				{
					targets: [target([c, 1], 1)],
					processes: [
						fills(0, [c, 1], [[iron, 1]]),
						fills(1, [c, 1], [[water, 1]]),
					],
				},
			),
			water,
			"mB",
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["0", "1"],
			inputs: [
				[iron, 1, "0"],
				[water, 1, "1000"],
			],
			leftovers: [],
		});
	});

	it("runs a Process rather than gathering what it makes, such as 9 Nuggets in place of 1 Ingot", () => {
		const nugget = "minecraft:iron_nugget";
		const ingot = "minecraft:iron_ingot";
		const bundle = bundleOf([crafting([[nugget, 9]], [[ingot, 1]])], {
			targets: [target([ingot, 1], 1)],
			processes: [fills(0, [ingot, 1], [[nugget, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1"],
			inputs: [[nugget, 1, "9"]],
			leftovers: [],
		});
	});

	it("runs a Process with two needed Outputs enough for the one needed most", () => {
		const [p, q] = ["test:p", "test:q"];
		const bundle = bundleOf(
			[
				crafting(
					[[a, 1]],
					[
						[p, 1],
						[q, 1],
					],
				),
			],
			{
				targets: [target([p, 1], 3), target([q, 1], 5)],
				processes: [
					process(
						0,
						[[a, 1]],
						[
							[p, 1],
							[q, 1],
						],
					),
				],
			},
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["5"],
			inputs: [[a, 1, "5"]],
			leftovers: [[p, 1, "2"]],
		});
	});

	it("draws an Ingredient from whichever of its Streams needs the least Input", () => {
		const bundle = bundleOf(
			[crafting([[c, 1]], [[e, 1]]), crafting([[a, 1]], [[c, 2]])],
			{
				mode: "rate",
				targets: [target([e, 1], 4)],
				processes: [
					fills(
						0,
						[e, 1],
						[
							[c, 1],
							[c, 2],
						],
					),
					fills(1, [c, 1], [[a, 1]]),
				],
			},
		);

		const solution = solveFirst(bundle);
		expect(show(solution)).toEqual({
			runs: ["4", "2"],
			inputs: [
				[c, 2, "0"],
				[a, 1, "2"],
			],
			leftovers: [],
		});
		expect(solution.streams).toContainEqual({
			item: c,
			stream: 2,
			made: Fraction.zero,
			putIn: Fraction.zero,
			leftover: Fraction.zero,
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
	/** Makes 1 Iron Sheet per Run. */
	const pressing: Recipe = {
		machine: "Pressing",
		ingredients: [{ item: ingot, amount: 1 }],
		outputs: [{ item: sheet, amount: 1 }],
	};

	it("needs 30 Runs per minute for 30 per minute from a Recipe that makes 1 per Run", () => {
		const bundle = bundleOf([pressing], {
			mode: "rate",
			rateUnit: "minute",
			targets: [target([sheet, 1], 30)],
			processes: [fills(0, [sheet, 1], [[ingot, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["30"],
			inputs: [[ingot, 1, "30"]],
			leftovers: [],
		});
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

		expect(perSecond.flowsheets[0]?.targets).toEqual([
			target([sheet, 1], decimal("0.5")),
		]);
		expect(show(solveFirst(perSecond))).toEqual({
			runs: ["1/2"],
			inputs: [[ingot, 1, "1/2"]],
			leftovers: [],
		});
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

	it("doesn't round Runs, and gives Inputs and Leftovers per the rate unit", () => {
		const water = "minecraft:water";
		const hydrogen = "mekanism:hydrogen";
		const oxygen = "mekanism:oxygen";
		const electrolysis = recipe(
			"Electrolytic Separator",
			[[water, 2]],
			[
				[hydrogen, 2],
				[oxygen, 1],
			],
		);
		const bundle = bundleOf([electrolysis], {
			mode: "rate",
			rateUnit: "second",
			targets: [target([hydrogen, 1], 3)],
			processes: [fills(0, [hydrogen, 1], [[water, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["3/2"],
			inputs: [[water, 1, "3"]],
			leftovers: [],
			outputLeftovers: [[0, oxygen, "3/2"]],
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
			leftovers: [],
			outputLeftovers: [[0, flint, "4"]],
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
			leftovers: [],
			outputLeftovers: [[0, gravel, "30"]],
		});
	});

	it("runs for what is drawn from the Stream a Chance Output goes into, counting it at its expected amount", () => {
		const bundle = bundleOf([crushing], {
			targets: [target([gravel, 1], 30), target([flint, 1], 5)],
			processes: [
				process(
					0,
					[[cobblestone, 1]],
					[
						[gravel, 1],
						[flint, 1],
					],
				),
			],
		});

		// The Process covers Flint 1 rather than gathering Flint: 5 Flint at
		// 1/10 per Run takes 50 Runs, which make 20 more Gravel than is drawn.
		expect(show(solveFirst(bundle))).toEqual({
			runs: ["50"],
			inputs: [[cobblestone, 1, "50"]],
			leftovers: [[gravel, 1, "20"]],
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
			leftovers: [[crushed, 1, "1/2"]],
			outputLeftovers: [[0, experience, "9/2"]],
		});
	});
});

describe("an Output that goes into no Stream", () => {
	const wheat = "minecraft:wheat";
	const flour = "create:wheat_flour";
	const seeds = "minecraft:wheat_seeds";
	/** Millstone: 1 Wheat → 1 Wheat Flour, 1 Wheat Seeds (25%). */
	const millstone: Recipe = {
		machine: "Millstone",
		ingredients: [{ item: wheat, amount: 1 }],
		outputs: [
			{ item: flour, amount: 1 },
			{ item: seeds, amount: 1, chance: 25 },
		],
	};

	it("is left over at the Output, all it makes", () => {
		const bundle = bundleOf([millstone], {
			targets: [target([flour, 1], 4)],
			processes: [fills(0, [flour, 1], [])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["4"],
			inputs: [],
			leftovers: [],
			gathered: [[0, wheat, "4"]],
			outputLeftovers: [[0, seeds, "1"]],
		});
	});

	it("leaves a Process whose Outputs all go into no Stream at 0 Runs, until the player fixes its Runs", () => {
		const bundle = bundleOf([millstone], {
			targets: [target([flour, 1], 4)],
			processes: [fills(0, [flour, 1], []), process(0, [], [])],
		});
		const fixed = changeFlowsheet(bundle, 0, (flowsheet) =>
			fixProcess(flowsheet, 1, { runs: Fraction.of(2) }, bundle.recipes),
		);

		expect(show(solveFirst(bundle))).toMatchObject({
			runs: ["4", "0"],
			outputLeftovers: [
				[0, seeds, "1"],
				[1, flour, "0"],
				[1, seeds, "0"],
			],
		});
		expect(show(solveFirst(fixed))).toMatchObject({
			runs: ["4", "2"],
			outputLeftovers: [
				[0, seeds, "1"],
				[1, flour, "2"],
				[1, seeds, "1/2"],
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

describe("several Processes putting into one Stream", () => {
	const sawdust = "mekanism:sawdust";
	/** Sawdust three ways, each Recipe at the index named below. */
	const sawmilling = [
		recipe(
			"Precision Sawmill",
			[[log, 1]],
			[
				[planks, 6],
				[sawdust, 1],
			],
		),
		recipe("Crusher", [[log, 1]], [[sawdust, 4]]),
		crafting([[planks, 1]], [[sawdust, 2]]),
	];
	const [sawPlanks, crushLogs, crushPlanks] = [0, 1, 2];
	/** Sawing Logs, putting the Planks into Oak Planks 1 and the Sawdust into the Sawdust Stream numbered `sawdustStream`. */
	const sawing = (sawdustStream = 1) =>
		process(
			sawPlanks,
			[[log, 1]],
			[
				[planks, 1],
				[sawdust, sawdustStream],
			],
		);

	/** Sawing 12 Planks and crushing Logs for 6 Sawdust. */
	const sawingAndCrushing: FlowsheetSketch = {
		targets: [target([planks, 1], 12), target([sawdust, 1], 6)],
		processes: [sawing(), fills(crushLogs, [sawdust, 1], [[log, 1]])],
	};

	it("in rate mode, runs another Process for exactly what one doesn't cover", () => {
		const bundle = bundleOf(sawmilling, {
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

	it("runs another Process only for what one doesn't cover", () => {
		expect(show(solveFirst(bundleOf(sawmilling, sawingAndCrushing)))).toEqual({
			// 2 Sawdust come from sawing, so 4 are left for 1 Crusher Run
			runs: ["2", "1"],
			inputs: [[log, 1, "3"]],
			leftovers: [],
		});
	});

	it("runs a Process for each Stream it puts into, rather than gathering what it makes there", () => {
		const bundle = bundleOf(sawmilling, {
			...sawingAndCrushing,
			processes: [sawing()],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// 6 Runs for the 6 Sawdust saw 36 Planks.
			runs: ["6"],
			inputs: [[log, 1, "6"]],
			leftovers: [[planks, 1, "24"]],
		});
	});

	it("runs a Process 0 times when another puts in more than is drawn, and leaves the rest over", () => {
		const bundle = bundleOf(sawmilling, {
			...sawingAndCrushing,
			targets: [target([planks, 1], 30), target([sawdust, 1], 3)],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["5", "0"],
			inputs: [[log, 1, "5"]],
			leftovers: [[sawdust, 1, "2"]],
		});
	});

	it("leaves an Output over in its Stream when nothing draws from it", () => {
		const bundle = bundleOf(sawmilling, {
			targets: [target([planks, 1], 12)],
			processes: [sawing()],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [[log, 1, "2"]],
			leftovers: [[sawdust, 1, "2"]],
		});
	});

	it("puts an Output only into its Stream, not into another Stream of its Item", () => {
		const bundle = bundleOf(sawmilling, {
			targets: [...(sawingAndCrushing.targets ?? []), target([sawdust, 2], 3)],
			processes: [sawing(2), fills(crushLogs, [sawdust, 1], [[log, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// Sawing 3 times for Sawdust 2 saws 18 Planks; crushing makes Sawdust 1's 6.
			runs: ["3", "2"],
			inputs: [[log, 1, "5"]],
			leftovers: [
				[planks, 1, "6"],
				[sawdust, 1, "2"],
			],
		});
	});

	describe("Processes whose Runs depend on each other", () => {
		// Crushing Planks needs sawing, and sawing puts Sawdust into the Stream
		// that crushing puts into, so each Process's Runs depend on the other's.
		// Nothing flows back into a Process, so this isn't a Loop.
		const crushingSawnPlanks = (sketch: FlowsheetSketch) =>
			bundleOf(sawmilling, {
				targets: [target([sawdust, 1], 10)],
				...sketch,
				processes: [fills(crushPlanks, [sawdust, 1], [[planks, 1]]), sawing()],
			});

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

		it("are solved together in total mode, in whole Runs", () => {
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

		it("run a Process 0 times when another puts in more than is drawn", () => {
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

	it("leaves an Output over in a new Stream when the player sends it there", () => {
		const bundle = sendOutput(bundleOf(sawmilling, sawingAndCrushing), 0, {
			item: sawdust,
			stream: 2,
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2", "2"],
			inputs: [[log, 1, "4"]],
			leftovers: [
				[sawdust, 1, "2"],
				[sawdust, 2, "2"],
			],
		});
	});

	it("carries nothing along a connection to an Output the Recipe no longer has, until it has it again", () => {
		const bundle = bundleOf(sawmilling, sawingAndCrushing);
		const withoutSawdust = replaceRecipe(
			bundle,
			sawPlanks,
			crafting([[log, 1]], [[planks, 6]]),
		);
		const withSawdustAgain = replaceRecipe(
			withoutSawdust,
			sawPlanks,
			sawmilling[sawPlanks] as Recipe,
		);

		expect(show(solveFirst(withoutSawdust))).toEqual({
			runs: ["2", "2"],
			inputs: [[log, 1, "4"]],
			leftovers: [[sawdust, 1, "2"]],
		});
		expect(show(solveFirst(withSawdustAgain))).toEqual(
			show(solveFirst(bundle)),
		);
	});
});

describe("making an Input with a Recipe", () => {
	const sawdust = "mekanism:sawdust";
	const sawmill = recipe(
		"Precision Sawmill",
		[[log, 1]],
		[
			[planks, 6],
			[sawdust, 1],
		],
	);

	it("leaves a second Output over at the Output, which the player can send into a Stream of its Item", () => {
		const gathered = bundleOf([sawmill], {
			targets: [target([planks, 1], 6), target([sawdust, 1], 1)],
		});
		const made = expandItem(gathered, 0, { item: planks, stream: 1 }, 0, {});
		const sent = sendOutput(made, 0, { item: sawdust, stream: 1 });

		expect(show(solveFirst(made))).toEqual({
			runs: ["1"],
			inputs: [[sawdust, 1, "1"]],
			leftovers: [],
			gathered: [[0, log, "1"]],
			outputLeftovers: [[0, sawdust, "1"]],
		});
		expect(show(solveFirst(sent))).toEqual({
			runs: ["1"],
			inputs: [],
			leftovers: [],
			gathered: [[0, log, "1"]],
		});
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

	it("says how much of what is put in the Processes make, which a fixed Stream counts beyond its amount as left over", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([stick, 1], 12)],
			processes: [fills(makeSticks, [stick, 1], [[planks, 1]])],
		});
		const fixed = changeFlowsheet(bundle, 0, (flowsheet) =>
			fixStream(flowsheet, { item: stick, stream: 1 }, Fraction.of(10)),
		);
		const made = (solution: Solution) =>
			solution.streams.map(({ item, made }) => [item, made.toString()]);

		expect(made(solveFirst(bundle))).toEqual([
			[stick, "12"],
			[planks, "0"],
		]);
		// 3 Runs make 12 Sticks, 2 beyond the 10 fixed; an Input of 2 makes up
		// the 12 taken out.
		expect(made(solveFirst(fixed))).toEqual([
			[stick, "12"],
			[planks, "0"],
		]);
		expect(streamsOf(solveFirst(fixed))).toMatchObject({
			[`${stick} 1`]: "14 put in, 2 left over",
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
			{
				targets: [target([log, 1], 9)],
				processes: [
					process(
						0,
						[[sapling, 1]],
						[
							[log, 1],
							[sapling, 1],
						],
					),
				],
			},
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

	it("includes every Stream of the Flowsheet, even one that nothing draws from", () => {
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

	it("says how much each Process draws from each Stream", () => {
		const bundle = bundleOf(woodworking, woodenTools);
		const drawn = (solution: Solution) =>
			solution.draws.map(({ process, item, stream, amount }) => [
				process,
				`${item} ${stream}`,
				amount.toString(),
			]);

		expect(drawn(solveFirst(bundle))).toEqual([
			[0, `${planks} 1`, "3"],
			[0, `${stick} 1`, "2"],
			[1, `${planks} 1`, "2"],
			[1, `${stick} 1`, "1"],
			[2, `${planks} 1`, "2"],
			[3, `${log} 1`, "2"],
		]);
	});

	it("says how much an Ingredient draws from each of its Streams", () => {
		const [a, c, e] = ["test:a", "test:c", "test:e"];
		const bundle = bundleOf(
			[crafting([[c, 1]], [[e, 1]]), crafting([[a, 1]], [[c, 2]])],
			{
				targets: [target([e, 1], 4)],
				processes: [
					fills(
						0,
						[e, 1],
						[
							[c, 1],
							[c, 2],
						],
					),
					fills(1, [c, 1], [[a, 1]]),
				],
			},
		);

		expect(
			solveFirst(bundle).draws.map(({ process, stream, amount }) => [
				process,
				stream,
				amount.toString(),
			]),
		).toEqual([
			// Stream 1 is made, so Stream 2 gathers nothing.
			[0, 1, "4"],
			[0, 2, "0"],
			[1, 1, "2"],
		]);
	});

	it("leaves out a connection to an Ingredient the Recipe no longer has", () => {
		const withoutSticks = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makePickaxe,
			crafting([[planks, 3]], [[pickaxe, 1]]),
		);

		expect(
			solveFirst(withoutSticks).draws.map(({ item }) => item),
		).not.toContain(stick);
	});

	describe("that several Processes put into", () => {
		const sawdust = "mekanism:sawdust";
		const sawmilling = [
			recipe(
				"Precision Sawmill",
				[[log, 1]],
				[
					[planks, 6],
					[sawdust, 1],
				],
			),
			recipe("Crusher", [[log, 1]], [[sawdust, 4]]),
		];
		const [sawPlanks, crushLogs] = [0, 1];
		const sawing = process(
			sawPlanks,
			[[log, 1]],
			[
				[planks, 1],
				[sawdust, 1],
			],
		);

		it("counts what each Process puts in", () => {
			const bundle = bundleOf(sawmilling, {
				targets: [target([planks, 1], 12), target([sawdust, 1], 6)],
				processes: [sawing, fills(crushLogs, [sawdust, 1], [[log, 1]])],
			});

			expect(streamsOf(solveFirst(bundle))).toMatchObject({
				// 2 sawing Runs put in 2, and 1 crushing Run 4.
				[`${sawdust} 1`]: "6 put in, 0 left over",
			});
		});

		it("leaves over what is put in beyond what is drawn", () => {
			const bundle = bundleOf(sawmilling, {
				targets: [target([planks, 1], 30), target([sawdust, 1], 3)],
				processes: [sawing],
			});

			expect(streamsOf(solveFirst(bundle))).toMatchObject({
				// 5 sawing Runs put in 5; the Target draws 3, so no Input is needed.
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

	it("keeps a Process whose Recipe no longer has an Output, its connection carrying nothing, so what that Stream lacks is Input", () => {
		const ladder = "minecraft:ladder";
		const edited = replaceRecipe(
			pickaxeBundle,
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);

		expect(edited.flowsheets[0]?.processes).toHaveLength(3);
		expect(show(solveFirst(edited))).toEqual({
			runs: ["1", "0", "1"],
			inputs: [
				[stick, 1, "2"],
				[log, 1, "1"],
			],
			leftovers: [[planks, 1, "1"]],
			outputLeftovers: [[1, ladder, "0"]],
		});
	});

	it("draws an Ingredient added to the Recipe from the first Stream of its Item", () => {
		// The Planks come from a second Log Stream, the only one there is.
		const bundle = bundleOf(woodworking, {
			...pickaxeFlowsheet,
			processes: [
				...(pickaxeFlowsheet.processes ?? []).slice(0, 2),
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
				[planks, 1, "3"],
				[stick, 1, "2"],
			],
		});
	});

	const pickaxeSolution = {
		runs: ["1", "1", "2"],
		inputs: [[log, 1, "2"]],
		leftovers: [
			[planks, 1, "3"],
			[stick, 1, "2"],
		],
	};

	it("loses the Processes of a Recipe the player deletes, so what they made is an Input", () => {
		const bundle = bundleOf(woodworking, woodenTools);

		const deleted = deleteRecipe(bundle, makeSticks);

		// The pickaxe, the sword, and the Planks run; the Sticks are an Input.
		expect(show(solveFirst(deleted))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [
				[stick, 1, "3"],
				[log, 1, "2"],
			],
			leftovers: [[planks, 1, "3"]],
		});
	});

	it("keeps each Process on its own Recipe when a Recipe listed before it is deleted", () => {
		const charcoal = crafting([[log, 1]], [["minecraft:charcoal", 1]]);
		const bundle = bundleOf([charcoal, ...woodworking], {
			...pickaxeFlowsheet,
			processes: (pickaxeFlowsheet.processes ?? []).map((process) => ({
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
		changeFlowsheet(bundle, 0, (flowsheet) => removeProcess(flowsheet, index));

	it("removes the Processes that only fed it, with their Streams, and its Item is an Input again", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		const removed = removeFirst(bundle, 0);

		expect(removed.flowsheets[0]).toMatchObject({
			streams: [{ item: pickaxe, stream: 1 }],
			processes: [],
			draws: [],
			puts: [],
		});
		expect(show(solveFirst(removed))).toEqual({
			runs: [],
			inputs: [[pickaxe, 1, "1"]],
			leftovers: [],
		});
	});

	it("keeps a Process that still leads to a Target, such as Sticks shared by a pickaxe and a sword", () => {
		const bundle = bundleOf(woodworking, woodenTools);

		const removed = removeFirst(bundle, 0);

		expect(removed.flowsheets[0]).toEqual(
			flowsheetOf({
				...woodenTools,
				processes: (woodenTools.processes ?? []).slice(1),
			}),
		);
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
		const [toPickaxe, , toStick1] = separateSticks.processes ?? [];
		if (!toPickaxe || !toStick1) throw new Error("No Processes");

		// Removing the sword's Process removes Stick 2's, and Stick 1's stays.
		expect(removeFirst(bundle, 1).flowsheets[0]).toEqual(
			flowsheetOf({ ...separateSticks, processes: [toPickaxe, toStick1] }),
		);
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
			...woodenTools,
			// The sword was a Target too, and the player removed it.
			targets: [target([pickaxe, 1], 1)],
		});

		expect(removeFirst(bundle, 0).flowsheets[0]?.processes).toEqual([]);
	});
});

describe("a Flowsheet with a Loop", () => {
	const ingot = "minecraft:iron_ingot";
	const block = "minecraft:iron_block";
	const storage = [
		crafting([[ingot, 9]], [[block, 1]]),
		crafting([[block, 1]], [[ingot, 9]]),
	];
	const [packIngots, unpackBlock] = [0, 1];

	describe("Iron Ingots made from Iron Blocks made from those Iron Ingots", () => {
		// Each Ingot needs 9 Ingots back, so the Loop needs as much as it makes.
		const ingotsFromBlocks = (sketch: FlowsheetSketch) =>
			bundleOf(storage, {
				...sketch,
				processes: [
					fills(unpackBlock, [ingot, 1], [[block, 1]]),
					fills(packIngots, [block, 1], [[ingot, 1]]),
				],
			});

		it("needs its Input as far from the Target as the Loop goes, covering the Stream the Target takes from", () => {
			const bundle = ingotsFromBlocks({ targets: [target([ingot, 1], 9)] });

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["1", "0"],
				inputs: [[block, 1, "1"]],
				leftovers: [],
			});
		});

		it("runs in whole Runs in total mode, leaving the rest over", () => {
			const bundle = ingotsFromBlocks({ targets: [target([ingot, 1], 1)] });

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["1", "0"],
				inputs: [[block, 1, "1"]],
				leftovers: [[ingot, 1, "8"]],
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

		it("is solved in rate mode too", () => {
			const bundle = ingotsFromBlocks({
				mode: "rate",
				targets: [target([ingot, 1], 1)],
			});

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["1/9", "0"],
				inputs: [[block, 1, "1/9"]],
				leftovers: [],
			});
		});
	});

	it("covers the Stream the Target takes from, whichever Stream of the Loop that is", () => {
		const bundle = bundleOf(storage, {
			targets: [target([block, 1], 1)],
			processes: [
				fills(packIngots, [block, 1], [[ingot, 1]]),
				fills(unpackBlock, [ingot, 1], [[block, 1]]),
			],
		});

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "0"],
			inputs: [[ingot, 1, "9"]],
			leftovers: [],
		});
	});

	it("solves the Processes outside the Loop with it", () => {
		const nugget = "minecraft:iron_nugget";
		const bundle = bundleOf(
			[...storage, crafting([[ingot, 1]], [[nugget, 9]])],
			{
				targets: [target([nugget, 1], 9)],
				processes: [
					fills(2, [nugget, 1], [[ingot, 1]]),
					fills(packIngots, [block, 1], [[ingot, 1]]),
					fills(unpackBlock, [ingot, 1], [[block, 1]]),
				],
			},
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["1", "0", "1"],
			inputs: [[block, 1, "1"]],
			leftovers: [[ingot, 1, "8"]],
		});
	});

	it("solves two Loops that share Processes", () => {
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
					fills(unpackBlock, [ingot, 1], [[block, 1]]),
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

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["0", "1", "0"],
			inputs: [[block, 1, "1"]],
			leftovers: [[ingot, 1, "8"]],
		});
	});

	const sapling = "minecraft:oak_sapling";

	describe("a tree farm that replants its own Saplings", () => {
		/**
		 * The tree farm, putting Logs into Oak Log 1 and drawing from Sapling 1,
		 * with its Saplings going into `saplings`, for 9 Logs unless `sketch`
		 * says otherwise.
		 */
		const replanting = (saplings: StreamTuple, sketch: FlowsheetSketch = {}) =>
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
				{
					targets: [target([log, 1], 9)],
					...sketch,
					processes: [process(0, [[sapling, 1]], [[log, 1], saplings])],
				},
			);

		it("runs 3 times for 9 Logs in total mode, needing no Saplings and leaving 3 Logs and 3 Saplings", () => {
			expect(show(solveFirst(replanting([sapling, 1])))).toEqual({
				runs: ["3"],
				inputs: [],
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
				inputs: [],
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

	it("solves a Process that draws from the Stream it puts into", () => {
		const bundle = bundleOf([farm], {
			targets: [target([sapling, 1], 1)],
			processes: [fills(0, [sapling, 1], [[sapling, 1]])],
		});

		expect(show(solveFirst(bundle))).toEqual({
			// Each Run puts 2 Saplings into the Stream it draws 1 from.
			runs: ["1"],
			inputs: [],
			leftovers: [],
			outputLeftovers: [[0, log, "6"]],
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
			leftovers: [[sapling, 1, "1"]],
			outputLeftovers: [[0, log, "6"]],
		});
	});

	describe("a Process that uses more of an Item than it makes", () => {
		const [x, y] = ["test:x", "test:y"];
		const recipes = [
			crafting(
				[[x, 2]],
				[
					[x, 1],
					[y, 1],
				],
			),
		];
		/** Drawing x from the Stream it puts x into, for 5 y. */
		const sketch: FlowsheetSketch = {
			targets: [target([y, 1], 5)],
			processes: [
				process(
					0,
					[[x, 1]],
					[
						[x, 1],
						[y, 1],
					],
				),
			],
		};
		const expected = {
			runs: ["5"],
			inputs: [[x, 1, "5"]],
			leftovers: [],
		};

		it("needs what it uses beyond what it makes as Input, in total mode", () => {
			expect(show(solveFirst(bundleOf(recipes, sketch)))).toEqual(expected);
		});

		it("needs what it uses beyond what it makes as Input, in rate mode", () => {
			const bundle = bundleOf(recipes, { ...sketch, mode: "rate" });

			expect(show(solveFirst(bundle))).toEqual(expected);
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
		const composting = (sketch: FlowsheetSketch) =>
			bundleOf(farming, {
				...sketch,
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

		it("in total mode, runs each Process in the fewest whole Runs that cover each other", () => {
			// 8 and 4 Runs grow with 8 Bone Meal, which leaves none for the Target,
			// so the Composter runs once more.
			const bundle = composting({});

			expect(show(solveFirst(bundle))).toEqual({
				runs: ["9", "4"],
				inputs: [],
				leftovers: [[seeds, 1, "1"]],
			});
		});
	});

	it("solves a Loop that a second Output closes", () => {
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
			{
				targets: [target([ingot, 1], 1)],
				processes: [
					process(
						2,
						[[rawIron, 1]],
						[
							[ingot, 1],
							[nugget, 1],
						],
					),
					fills(3, [rawIron, 1], [[nugget, 1]]),
				],
			},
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
				fills(unpackBlock, [ingot, 1], [[block, 1]]),
				fills(packIngots, [block, 1], [[ingot, 1]]),
			],
		});
		const removeAt = (index: number) =>
			changeFlowsheet(bundle, 0, (flowsheet) =>
				removeProcess(flowsheet, index),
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

describe("fixed amounts", () => {
	/** `bundle` with its first Flowsheet's Process at `index` fixed at `amount`, or unfixed with null. */
	const fixAt = (bundle: Bundle, index: number, amount: Fraction | null) =>
		changeFlowsheet(bundle, 0, (flowsheet) =>
			fixProcess(flowsheet, index, amount && { runs: amount }, bundle.recipes),
		);

	describe("a Process fixed at its Runs, beside another that puts into its Stream", () => {
		const [a, b, c, d] = ["a", "b", "c", "d"].map((name) => `test:${name}`) as [
			ItemId,
			ItemId,
			ItemId,
			ItemId,
		];
		// 1 a → 1 c, added first, and 1 b → 1 c + 1 d.
		const bundle = bundleOf(
			[
				crafting([[a, 1]], [[c, 1]]),
				crafting(
					[[b, 1]],
					[
						[c, 1],
						[d, 1],
					],
				),
			],
			{
				targets: [target([c, 1], 5)],
				processes: [fills(0, [c, 1], [[a, 1]]), fills(1, [c, 1], [[b, 1]])],
			},
		);

		it("leaves the need to the Process added first while nothing is fixed", () => {
			expect(show(solveFirst(bundle))).toEqual({
				runs: ["5", "0"],
				inputs: [
					[a, 1, "5"],
					[b, 1, "0"],
				],
				leftovers: [],
				outputLeftovers: [[1, d, "0"]],
			});
		});

		it("runs as fixed, and the other Process covers the rest", () => {
			expect(show(solveFirst(fixAt(bundle, 1, Fraction.of(2))))).toEqual({
				runs: ["3", "2"],
				inputs: [
					[a, 1, "3"],
					[b, 1, "2"],
				],
				leftovers: [],
				outputLeftovers: [[1, d, "2"]],
			});
		});

		it("goes back to the worked-out Runs once unfixed", () => {
			const unfixed = fixAt(fixAt(bundle, 1, Fraction.of(2)), 1, null);

			expect(unfixed).toEqual(bundle);
		});
	});

	describe("a Stream fixed at an amount, with 12 Sticks taken out of it", () => {
		// 2 Planks → 4 Sticks fills Stick 1 in 3 Runs while nothing is fixed.
		const sticks: FlowsheetSketch = {
			targets: [target([stick, 1], 12)],
			processes: [fills(makeSticks, [stick, 1], [[planks, 1]])],
		};
		const fixStick1 = (bundle: Bundle, amount: Fraction | null) =>
			changeFlowsheet(bundle, 0, (flowsheet) =>
				fixStream(flowsheet, { item: stick, stream: 1 }, amount),
			);
		const bundle = bundleOf(woodworking, sticks);

		it("leaves what it has beyond what is taken out over: 20 Sticks take 5 Runs and leave 8", () => {
			expect(show(solveFirst(fixStick1(bundle, Fraction.of(20))))).toEqual({
				runs: ["5"],
				inputs: [[planks, 1, "10"]],
				leftovers: [[stick, 1, "8"]],
			});
		});

		it("needs what is taken out beyond it as Input: 8 Sticks take 2 Runs and need 4 more", () => {
			expect(show(solveFirst(fixStick1(bundle, Fraction.of(8))))).toEqual({
				runs: ["2"],
				inputs: [
					[stick, 1, "4"],
					[planks, 1, "4"],
				],
				leftovers: [],
			});
		});

		it("in total mode, runs the fewest whole Runs that make it, and leaves what they make beyond it over", () => {
			// 3 Runs make 12 Sticks: 10 go into Stick 1, which lacks 2 of the 12 taken out.
			expect(show(solveFirst(fixStick1(bundle, Fraction.of(10))))).toEqual({
				runs: ["3"],
				inputs: [
					[stick, 1, "2"],
					[planks, 1, "6"],
				],
				leftovers: [[stick, 1, "2"]],
			});
		});

		it("in rate mode, runs exactly for it", () => {
			const perMinute = bundleOf(woodworking, { ...sticks, mode: "rate" });

			expect(show(solveFirst(fixStick1(perMinute, Fraction.of(10))))).toEqual({
				runs: ["5/2"],
				inputs: [
					[stick, 1, "2"],
					[planks, 1, "5"],
				],
				leftovers: [],
			});
		});

		it("keeps its rate when the rate unit changes", () => {
			const perMinute = bundleOf(woodworking, { ...sticks, mode: "rate" });
			const perHour = changeFlowsheet(
				fixStick1(perMinute, Fraction.of(10)),
				0,
				(flowsheet) => changeRateUnit(flowsheet, "hour"),
			);

			expect(show(solveFirst(perHour))).toEqual({
				runs: ["150"],
				inputs: [
					[stick, 1, "120"],
					[planks, 1, "300"],
				],
				leftovers: [],
			});
		});

		it("gets only what its Processes make when they are fixed to make less", () => {
			const fixed = changeFlowsheet(
				fixStick1(bundle, Fraction.of(20)),
				0,
				(flowsheet) =>
					fixProcess(flowsheet, 0, { runs: Fraction.of(2) }, woodworking),
			);

			expect(show(solveFirst(fixed))).toEqual({
				runs: ["2"],
				inputs: [
					[stick, 1, "4"],
					[planks, 1, "4"],
				],
				leftovers: [],
			});
		});

		it("leaves over what its Processes are fixed to make beyond it", () => {
			const fixed = changeFlowsheet(
				fixStick1(bundle, Fraction.of(10)),
				0,
				(flowsheet) =>
					fixProcess(flowsheet, 0, { runs: Fraction.of(5) }, woodworking),
			);

			// 5 Runs make 20 Sticks: 10 go into Stick 1, which lacks 2 of the 12 taken out.
			expect(show(solveFirst(fixed))).toEqual({
				runs: ["5"],
				inputs: [
					[stick, 1, "2"],
					[planks, 1, "10"],
				],
				leftovers: [[stick, 1, "10"]],
			});
		});

		it("is unfixed once no Process puts into it", () => {
			const fixed = fixStick1(bundle, Fraction.of(20));
			const removed = changeFlowsheet(fixed, 0, (flowsheet) =>
				removeProcess(flowsheet, 0),
			);
			const moved = sendOutput(fixed, 0, { item: stick, stream: 2 });

			// A Process that puts into it again finds it worked out.
			const madeAgain = expandItem(
				removed,
				0,
				{ item: stick, stream: 1 },
				makeSticks,
				{},
			);
			const movedBack = sendOutput(moved, 0, { item: stick, stream: 1 });
			for (const again of [madeAgain, movedBack]) {
				expect(show(solveFirst(again))).toMatchObject({ runs: ["3"] });
			}
		});

		it("can't be fixed while no Process puts into it", () => {
			const planks1 = { item: planks, stream: 1 };
			const fixed = changeFlowsheet(bundle, 0, (flowsheet) =>
				fixStream(flowsheet, planks1, Fraction.of(4)),
			);

			expect(fixed).toEqual(bundle);
		});

		it("goes back to the worked-out amount once unfixed", () => {
			expect(fixStick1(fixStick1(bundle, Fraction.of(20)), null)).toEqual(
				bundle,
			);
		});
	});

	describe("a Process in rate mode", () => {
		const sawdust = "mekanism:sawdust";
		/** 1 Log → 6 Oak Planks + 1 Sawdust. */
		const sawmill = recipe(
			"Precision Sawmill",
			[[log, 1]],
			[
				[planks, 6],
				[sawdust, 1],
			],
		);
		/** 180 Planks per minute, which the sawmill makes in 30 Runs per minute. */
		const sawing = (recipes: Recipe[]) =>
			bundleOf(recipes, {
				mode: "rate",
				rateUnit: "minute",
				targets: [target([planks, 1], 180)],
				processes: [
					process(
						0,
						[[log, 1]],
						[
							[planks, 1],
							[sawdust, 1],
						],
					),
				],
			});
		const bundle = sawing([sawmill]);
		/** `bundle` with its Process fixed at `rate` of its `output` per minute, or unfixed with null. */
		const fixRate = (bundle: Bundle, output: ItemId, rate: Fraction | null) =>
			changeFlowsheet(bundle, 0, (flowsheet) =>
				fixProcess(flowsheet, 0, rate && { output, rate }, bundle.recipes),
			);
		const at120Planks = {
			runs: ["20"],
			// The 60 Planks per minute the sawmill doesn't make of the 180
			inputs: [
				[planks, 1, "60"],
				[log, 1, "20"],
			],
			leftovers: [[sawdust, 1, "20"]],
		};

		it("is fixed at how much of one of its Outputs it makes per the rate unit: 120 Planks per minute, 6 a Run, are 20 Runs", () => {
			expect(
				show(solveFirst(fixRate(bundle, planks, Fraction.of(120)))),
			).toEqual(at120Planks);
		});

		it("can be fixed by any of its Outputs: 30 Sawdust per minute are 30 Runs", () => {
			expect(
				show(solveFirst(fixRate(bundle, sawdust, Fraction.of(30)))),
			).toEqual({
				runs: ["30"],
				inputs: [[log, 1, "30"]],
				leftovers: [[sawdust, 1, "30"]],
			});
		});

		it("keeps its rate when the rate unit changes", () => {
			const perHour = changeFlowsheet(
				fixRate(bundle, planks, Fraction.of(120)),
				0,
				(flowsheet) => changeRateUnit(flowsheet, "hour"),
			);

			expect(show(solveFirst(perHour))).toMatchObject({ runs: ["1200"] });
		});

		it("can't be fixed by an Item it doesn't make", () => {
			expect(fixRate(bundle, log, Fraction.of(10))).toEqual(bundle);
		});

		it("is unfixed when its Recipe no longer makes the Output it is fixed by", () => {
			const fixed = fixRate(bundle, sawdust, Fraction.of(30));
			const withoutSawdust = replaceRecipe(fixed, 0, {
				...sawmill,
				outputs: [{ item: planks, amount: 6 }],
			});
			const withSawdustAgain = replaceRecipe(withoutSawdust, 0, sawmill);

			// 180 Planks per minute, worked out
			expect(show(solveFirst(withSawdustAgain))).toMatchObject({
				runs: ["30"],
			});
		});

		it("goes back to the worked-out Runs once unfixed", () => {
			const fixed = fixRate(bundle, planks, Fraction.of(120));

			expect(fixRate(fixed, planks, null)).toEqual(bundle);
		});
	});
});

describe("changing a Flowsheet's connections", () => {
	const sticks = bundleOf(woodworking, separateSticks);
	/** The Wooden Sword Process of `separateSticks`, and the Stick 2 Process. */
	const [toSword, toStick2] = [1, 3];
	/** Where the Wooden Sword Process draws its Stick from. */
	const swordStick: Connection = { process: toSword, item: stick, stream: 2 };

	/** `bundle`'s first Flowsheet changed by `change`, and the Processes it removes. */
	const changed = (
		bundle: Bundle,
		change: (flowsheet: Flowsheet) => Flowsheet,
	) => changeConnections(first(bundle), change);

	it("makes all 3 Sticks with 1 Stick Run once the Wooden Sword draws from Stick 1 instead of Stick 2, removing the Stick 2 Process", () => {
		const { flowsheet, removed } = changed(sticks, (flowsheet) =>
			disconnect(
				addDraw(flowsheet, { ...swordStick, stream: 1 }),
				"draws",
				swordStick,
			),
		);

		expect(removed).toEqual([toStick2]);
		expect(show(solve(sticks, flowsheet))).toEqual({
			runs: ["1", "1", "1"],
			// 3 + 2 for the tools, and 2 for the one Stick Run
			inputs: [[planks, 1, "7"]],
			leftovers: [[stick, 1, "1"]],
		});
	});

	it("lets an Ingredient draw from a second Stream, and from one again once either goes", () => {
		const pickaxes = bundleOf(woodworking, pickaxeFlowsheet);
		const stick1: Connection = { process: 0, item: stick, stream: 1 };
		const stick2: Connection = { process: 0, item: stick, stream: 2 };

		const { flowsheet: both } = changed(pickaxes, (flowsheet) =>
			addDraw(flowsheet, stick2),
		);

		expect(both.draws.filter(({ item }) => item === stick)).toEqual([
			stick1,
			stick2,
		]);
		expect(show(solve(pickaxes, both))).toEqual({
			runs: ["1", "1", "2"],
			// Stick 1 needs no Input, so the pickaxe draws its Sticks from it.
			inputs: [
				[stick, 2, "0"],
				[log, 1, "2"],
			],
			leftovers: [
				[planks, 1, "3"],
				[stick, 1, "2"],
			],
		});
		expect(
			changeConnections(both, (flowsheet) =>
				disconnect(flowsheet, "draws", stick2),
			),
		).toEqual({ flowsheet: first(pickaxes), removed: [] });

		const { flowsheet, removed } = changeConnections(both, (flowsheet) =>
			disconnect(flowsheet, "draws", stick1),
		);

		// The Stick 1 Process fed only the pickaxe's Sticks.
		expect(removed).toEqual([1]);
		expect(show(solve(pickaxes, flowsheet))).toEqual({
			runs: ["1", "1"],
			inputs: [
				[log, 1, "1"],
				[stick, 2, "2"],
			],
			leftovers: [[planks, 1, "1"]],
		});
	});

	it("removes a Process that only fed a Target the player removes, and what another Process still puts into its Stream is left over", () => {
		const sawdust = "mekanism:sawdust";
		// Log → Planks + Sawdust, Planks → Sticks, with Targets Sawdust and Sticks.
		const bundle = bundleOf(
			[
				recipe(
					"Precision Sawmill",
					[[log, 1]],
					[
						[planks, 6],
						[sawdust, 1],
					],
				),
				crafting([[planks, 2]], [[stick, 4]]),
			],
			{
				targets: [target([sawdust, 1], 1), target([stick, 1], 4)],
				processes: [
					process(
						0,
						[[log, 1]],
						[
							[planks, 1],
							[sawdust, 1],
						],
					),
					fills(1, [stick, 1], [[planks, 1]]),
				],
			},
		);

		const { flowsheet, removed } = changed(bundle, (flowsheet) =>
			removeTarget(flowsheet, 1),
		);

		expect(removed).toEqual([1]);
		expect(show(solve(bundle, flowsheet))).toEqual({
			runs: ["1"],
			inputs: [[log, 1, "1"]],
			leftovers: [[planks, 1, "6"]],
		});
	});

	it("removes a connection to an Output the Recipe no longer has, and the Process with it once it leads to no Target", () => {
		const ladder = "minecraft:ladder";
		const bundle = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);
		const sticksInto: Connection = { process: 1, item: stick, stream: 1 };

		const { flowsheet, removed } = changed(bundle, (flowsheet) =>
			disconnect(flowsheet, "puts", sticksInto),
		);

		expect(removed).toEqual([1]);
		expect(flowsheet.puts).not.toContainEqual(sticksInto);
		expect(show(solve(bundle, flowsheet))).toEqual({
			runs: ["1", "1"],
			inputs: [
				[stick, 1, "2"],
				[log, 1, "1"],
			],
			leftovers: [[planks, 1, "1"]],
		});
	});

	it("keeps the Processes that led to no Target before the change", () => {
		// The sword was a Target too, and the player removed it, keeping its Processes.
		const bundle = bundleOf(woodworking, {
			...separateSticks,
			targets: [target([pickaxe, 1], 1)],
		});

		const { flowsheet, removed } = changed(bundle, (flowsheet) =>
			replaceTarget(flowsheet, 0, target([pickaxe, 1], 2)),
		);

		expect(removed).toEqual([]);
		expect(flowsheet.processes).toEqual(first(bundle).processes);
	});

	it("removes the line from an Output to its Stream, and the Process with it once it leads to no Target, while the Stream stays for what draws from it", () => {
		const tools = bundleOf(woodworking, woodenTools);
		const sticksInto: Connection = { process: 2, item: stick, stream: 1 };

		const { flowsheet, removed } = changed(tools, (flowsheet) =>
			disconnect(flowsheet, "puts", sticksInto),
		);

		expect(removed).toEqual([2]);
		expect(flowsheet.streams).toContainEqual({ item: stick, stream: 1 });
		expect(show(solve(tools, flowsheet))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [
				[stick, 1, "3"],
				[log, 1, "2"],
			],
			leftovers: [[planks, 1, "3"]],
		});
	});

	it("leaves all an Output makes over once its line is removed, while its Process still leads to a Target", () => {
		const sawdust = "mekanism:sawdust";
		const sawmill = recipe(
			"Precision Sawmill",
			[[log, 1]],
			[
				[planks, 6],
				[sawdust, 1],
			],
		);
		const bundle = bundleOf([sawmill], {
			targets: [target([planks, 1], 6), target([sawdust, 1], 1)],
			processes: [
				process(
					0,
					[],
					[
						[planks, 1],
						[sawdust, 1],
					],
				),
			],
		});

		const { flowsheet, removed } = changed(bundle, (flowsheet) =>
			disconnect(flowsheet, "puts", {
				process: 0,
				item: sawdust,
				stream: 1,
			}),
		);

		expect(removed).toEqual([]);
		expect(show(solve(bundle, flowsheet))).toEqual({
			runs: ["1"],
			inputs: [[sawdust, 1, "1"]],
			leftovers: [],
			gathered: [[0, log, "1"]],
			outputLeftovers: [[0, sawdust, "1"]],
		});
	});
});

describe("Input at Ingredients and Streams (ADR-0010)", () => {
	/** A Bundle of the wooden tools whose Flowsheet has the Targets `targets` and nothing else. */
	const wanting = (...targets: Target[]) => bundleOf(woodworking, { targets });
	/** `bundle` with the Input of `stream` made with the Recipe at `recipe`. */
	const make = (bundle: Bundle, stream: StreamTuple, recipe: number) =>
		expandItem(bundle, 0, { item: stream[0], stream: stream[1] }, recipe, {});

	it("gathers a Target nothing makes yet into its Stream", () => {
		expect(show(solveFirst(wanting(target([pickaxe, 1], 1))))).toEqual({
			runs: [],
			inputs: [[pickaxe, 1, "1"]],
			leftovers: [],
		});
	});

	it("gathers the Ingredients of a Process made for a Target at the Ingredients, with no new Streams", () => {
		const made = make(
			wanting(target([pickaxe, 1], 1)),
			[pickaxe, 1],
			makePickaxe,
		);

		expect(first(made).streams).toEqual([{ item: pickaxe, stream: 1 }]);
		expect(first(made).puts).toEqual([
			{ process: 0, item: pickaxe, stream: 1 },
		]);
		expect(show(solveFirst(made))).toEqual({
			runs: ["1"],
			inputs: [],
			leftovers: [],
			gathered: [
				[0, planks, "3"],
				[0, stick, "2"],
			],
		});
	});

	it("adds a Stick Stream that only the pickaxe draws from when the pickaxe's Sticks are made, and the sword's Stick stays gathered until connected to it", () => {
		const both = make(
			make(
				wanting(target([pickaxe, 1], 1), target([sword, 1], 1)),
				[pickaxe, 1],
				makePickaxe,
			),
			[sword, 1],
			makeSword,
		);

		const sticks = expandIngredient(
			both,
			0,
			{ process: 0, item: stick },
			makeSticks,
			{},
		);
		const connected = changeFlowsheet(sticks, 0, (flowsheet) =>
			addDraw(flowsheet, { process: 1, item: stick, stream: 1 }),
		);

		expect(first(sticks)).toMatchObject({
			streams: [
				{ item: pickaxe, stream: 1 },
				{ item: sword, stream: 1 },
				{ item: stick, stream: 1 },
			],
			draws: [{ process: 0, item: stick, stream: 1 }],
		});
		expect(show(solveFirst(sticks))).toEqual({
			runs: ["1", "1", "1"],
			inputs: [],
			leftovers: [[stick, 1, "2"]],
			gathered: [
				[0, planks, "3"],
				[1, planks, "2"],
				[1, stick, "1"],
				[2, planks, "2"],
			],
		});
		expect(show(solveFirst(connected))).toEqual({
			runs: ["1", "1", "1"],
			inputs: [],
			leftovers: [[stick, 1, "1"]],
			gathered: [
				[0, planks, "3"],
				[1, planks, "2"],
				[2, planks, "2"],
			],
		});
	});

	it("drops a Stream once nothing connects to it, but never a Target's", () => {
		const made = make(
			wanting(target([pickaxe, 1], 1)),
			[pickaxe, 1],
			makePickaxe,
		);
		const sticks: Connection = { process: 0, item: stick, stream: 1 };
		const drawing = changeFlowsheet(made, 0, (flowsheet) =>
			addDraw(flowsheet, sticks),
		);
		const stopped = changeFlowsheet(drawing, 0, (flowsheet) =>
			disconnect(flowsheet, "draws", sticks),
		);
		const removed = changeFlowsheet(made, 0, (flowsheet) =>
			removeProcess(flowsheet, 0),
		);

		expect(first(drawing).streams).toEqual([
			{ item: pickaxe, stream: 1 },
			{ item: stick, stream: 1 },
		]);
		expect(first(stopped)).toEqual(first(made));
		expect(first(removed)).toMatchObject({
			targets: [target([pickaxe, 1], 1)],
			streams: [{ item: pickaxe, stream: 1 }],
		});
	});

	it("lets Processes draw from a Target's Stream as from any other, and keeps it when the Process that puts into it goes", () => {
		const sticks = bundleOf(woodworking, {
			...woodenTools,
			targets: [...(woodenTools.targets ?? []), target([stick, 1], 4)],
		});
		const removed = changeFlowsheet(sticks, 0, (flowsheet) =>
			removeProcess(flowsheet, 2),
		);

		expect(show(solveFirst(sticks))).toEqual({
			// 4 Sticks wanted and 3 for the tools: 2 Stick Runs
			runs: ["1", "1", "2", "3"],
			inputs: [[log, 1, "3"]],
			leftovers: [
				[stick, 1, "1"],
				[planks, 1, "3"],
			],
		});
		expect(first(removed).targets).toEqual(first(sticks).targets);
		expect(show(solveFirst(removed))).toEqual({
			runs: ["1", "1", "2"],
			inputs: [
				[stick, 1, "7"],
				[log, 1, "2"],
			],
			leftovers: [[planks, 1, "3"]],
		});
	});
});

describe("the full wooden tools Flowsheet (ADR-0010)", () => {
	const tools = bundleOf(woodworking, woodenTools);
	/** The Wooden Sword Process, and the Oak Log → Oak Planks Process. */
	const [toSword, toPlanks] = [1, 3];

	it("gathers the sword's 2 Oak Planks once the connection Oak Planks → Wooden Sword is removed, and Oak Planks 1 has 3 left over", () => {
		const { flowsheet, removed } = changeConnections(
			first(tools),
			(flowsheet) =>
				disconnect(flowsheet, "draws", {
					process: toSword,
					item: planks,
					stream: 1,
				}),
		);

		expect(removed).toEqual([]);
		expect(show(solve(tools, flowsheet))).toEqual({
			runs: ["1", "1", "1", "2"],
			inputs: [[log, 1, "2"]],
			leftovers: [
				[planks, 1, "3"],
				[stick, 1, "1"],
			],
			gathered: [[toSword, planks, "2"]],
		});
	});

	it("keeps Oak Planks 1 once the Oak Log → Oak Planks Process is removed, and gathers 7 Oak Planks into it", () => {
		const removed = changeFlowsheet(tools, 0, (flowsheet) =>
			removeProcess(flowsheet, toPlanks),
		);

		expect(first(removed).streams).toEqual([
			{ item: pickaxe, stream: 1 },
			{ item: sword, stream: 1 },
			{ item: planks, stream: 1 },
			{ item: stick, stream: 1 },
		]);
		expect(show(solveFirst(removed))).toEqual({
			runs: ["1", "1", "1"],
			inputs: [[planks, 1, "7"]],
			leftovers: [[stick, 1, "1"]],
		});
	});

	it("gathers the 3 Oak Planks that the Oak Log → Oak Planks Process fixed at 1 Run doesn't make into Oak Planks 1", () => {
		const fixed = changeFlowsheet(tools, 0, (flowsheet) =>
			fixProcess(flowsheet, toPlanks, { runs: Fraction.of(1) }, tools.recipes),
		);

		expect(show(solveFirst(fixed))).toEqual({
			runs: ["1", "1", "1", "1"],
			inputs: [
				[planks, 1, "3"],
				[log, 1, "1"],
			],
			leftovers: [[stick, 1, "1"]],
		});
	});
});

describe("an Ingredient that is a Tag", () => {
	/** What each draw carries: the Item it draws, whether for the Tag or for the Item itself, and how much. */
	const drawn = (solution: Solution) =>
		solution.draws.map(({ item, tag, amount }) => [
			item,
			tag ?? "itself",
			`${amount}`,
		]);

	it("is an Input of the Tag, all it uses, when it draws from no Stream", () => {
		const bundle = bundleOf(
			anyPlanks,
			{
				targets: [target([stick, 1], 8)],
				processes: [fills(sticksFromAny, [stick, 1], [])],
			},
			[planksTag],
		);

		expect(show(solveFirst(bundle))).toEqual({
			runs: ["2"],
			inputs: [],
			leftovers: [],
			gathered: [[0, planksTag.id, "4"]],
		});
	});

	const bothPlanks = bundleOf(anyPlanks, sticksFromBoth, [planksTag]);
	const fourOakPlanks = changeFlowsheet(bothPlanks, 0, (flowsheet) =>
		fixStream(flowsheet, { item: planks, stream: 1 }, Fraction.of(4)),
	);

	it("draws from Streams of two Items at once", () => {
		const solution = solveFirst(fourOakPlanks);

		expect(show(solution)).toEqual({
			runs: ["4", "1", "1"],
			inputs: [],
			leftovers: [],
			gathered: [
				[1, log, "1"],
				[2, spruceLog, "1"],
			],
		});
		expect(drawn(solution)).toEqual([
			[planks, planksTag.id, "4"],
			[sprucePlanks, planksTag.id, "4"],
		]);
	});

	it("draws nothing from a Stream whose Item has left the Tag, until the Item is put back", () => {
		const without = removeItemFromTag(
			fourOakPlanks,
			planksTag.id,
			sprucePlanks,
		);

		const solution = solveFirst(without);
		expect(drawn(solution)).toEqual([[planks, planksTag.id, "8"]]);
		expect(show(solution)).toMatchObject({
			runs: ["4", "1", "0"],
			inputs: [[planks, 1, "4"]],
		});

		expect(
			solveFirst(addItemToTag(without, planksTag.id, sprucePlanks)),
		).toEqual(solveFirst(fourOakPlanks));
	});

	it("is gathered when the Items of all the Streams it draws from have left the Tag", () => {
		const emptied = [planks, sprucePlanks].reduce(
			(bundle, item) => removeItemFromTag(bundle, planksTag.id, item),
			bothPlanks,
		);

		const solution = solveFirst(emptied);
		expect(solution.draws).toEqual([]);
		expect(show(solution)).toMatchObject({
			runs: ["4", "0", "0"],
			inputs: [],
			gathered: [
				[0, planksTag.id, "8"],
				[1, log, "0"],
				[2, spruceLog, "0"],
			],
		});
	});

	/** `bothPlanks`, with a Log of `better` making 8 Planks instead of 4. */
	const withBetter = (better: ItemId) =>
		bundleOf(
			[
				...anyPlanks.slice(0, 1),
				crafting([[log, 1]], [[planks, better === log ? 8 : 4]]),
				crafting([[spruceLog, 1]], [[sprucePlanks, better === log ? 4 : 8]]),
			],
			sticksFromBoth,
			[planksTag],
		);

	it.each([
		["Oak", log, ["8", "0"]],
		["Spruce", spruceLog, ["0", "8"]],
	])(
		"draws from the Stream of %s Planks when that needs the least Input",
		(_, better, amounts) => {
			const solution = solveFirst(withBetter(better));
			expect(drawn(solution).map(([, , amount]) => amount)).toEqual(amounts);
		},
	);

	it("draws from the Stream it was connected to first when they need as much Input", () => {
		// Two Streams nothing makes: gathering either kind is as good.
		const gatheredInto = (...streams: StreamTuple[]) =>
			bundleOf(
				anyPlanks,
				{
					targets: [target([stick, 1], 8)],
					processes: [
						fills(
							sticksFromAny,
							[stick, 1],
							streams.map(([item, stream]) => [item, stream, planksTag.id]),
						),
					],
				},
				[planksTag],
			);

		expect(
			drawn(solveFirst(gatheredInto([planks, 1], [sprucePlanks, 1]))),
		).toEqual([
			[planks, planksTag.id, "4"],
			[sprucePlanks, planksTag.id, "0"],
		]);
		expect(
			drawn(solveFirst(gatheredInto([sprucePlanks, 1], [planks, 1]))),
		).toEqual([
			[sprucePlanks, planksTag.id, "4"],
			[planks, planksTag.id, "0"],
		]);
	});

	describe("in a Recipe that also uses one of its Items", () => {
		const chest = "minecraft:chest";
		/** A Chest of 1 Oak Planks and 7 Planks of any kind, and Oak Planks from Logs. */
		const chests = (...draws: DrawTuple[]) =>
			bundleOf(
				[
					{
						machine: "Crafting Table",
						ingredients: [
							{ item: planks, amount: 1 },
							{ tag: planksTag.id, amount: 7 },
						],
						outputs: [{ item: chest, amount: 1 }],
					},
					crafting([[log, 1]], [[planks, 4]]),
				],
				{
					targets: [target([chest, 1], 2)],
					processes: [
						fills(0, [chest, 1], draws),
						...(draws.length > 0 ? [fills(1, [planks, 1], [])] : []),
					],
				},
				[planksTag],
			);

		it("is an Input of its own, apart from the Item's", () => {
			expect(show(solveFirst(chests())).gathered).toEqual([
				[0, planks, "2"],
				[0, planksTag.id, "14"],
			]);
		});

		it("draws from one Stream with the Item, each its own amount", () => {
			const solution = solveFirst(
				chests([planks, 1], [planks, 1, planksTag.id]),
			);

			expect(drawn(solution)).toEqual([
				[planks, "itself", "2"],
				[planks, planksTag.id, "14"],
			]);
			expect(show(solution)).toMatchObject({
				runs: ["2", "4"],
				inputs: [],
				leftovers: [],
			});
		});

		it("is gathered while only the Item draws from the Stream, and the other way around", () => {
			expect(show(solveFirst(chests([planks, 1]))).gathered).toEqual([
				[0, planksTag.id, "14"],
				[1, log, "1"],
			]);
			expect(
				show(solveFirst(chests([planks, 1, planksTag.id]))).gathered,
			).toEqual([
				[0, planks, "2"],
				[1, log, "4"],
			]);
		});
	});

	it("weighs as Input by the Tag's unit, 1000 mB counting as one, whatever its Items' units", () => {
		const [milk, cheese, powder] = ["c:milk", "test:cheese", "test:powder"];
		const milks: Tag = {
			id: "#c:milk",
			name: "Milk",
			unit: "mB",
			items: [milk],
		};
		// Cheese from 1000 of any Milk, or from 2 Milk Powder.
		const bundle = bundleOf(
			[
				crafting([[powder, 2]], [[cheese, 1]]),
				{
					machine: "Basin",
					ingredients: [{ tag: milks.id, amount: 1000 }],
					outputs: [{ item: cheese, amount: 1 }],
				},
				crafting([[milk, 1]], [["test:skin", 1]]),
			],
			{
				targets: [target([cheese, 1], 1)],
				processes: [fills(0, [cheese, 1], []), fills(1, [cheese, 1], [])],
			},
			[milks],
		);

		expect(show(solveFirst(bundle)).runs).toEqual(["0", "1"]);
		expect(
			show(solveFirst(setTagUnit(bundle, milks.id, "pieces"))).runs,
		).toEqual(["1", "0"]);
		expect(
			show(
				solveFirst(
					setItemUnit(setTagUnit(bundle, milks.id, "pieces"), milk, "mB"),
				),
			).runs,
		).toEqual(["1", "0"]);
	});
});
