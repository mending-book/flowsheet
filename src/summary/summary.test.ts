import { describe, expect, it } from "vitest";
import { type Bundle, fixProcess, type Recipe, type Tag } from "../bundle";
import { Fraction } from "../fraction";
import { solve } from "../solver/solve";
import {
	bundleOf,
	crafting,
	type FlowsheetSketch,
	fills,
	finishedWoodenTools,
	log,
	makePickaxe,
	makeSticks,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	planksTag,
	process,
	stick,
	sword,
	target,
	woodworking,
} from "../testing/woodworking";
import { type InputAmount, isTargetMet, summarize } from "./summary";

/** The summary of the Flowsheet `sketch` describes, made with `recipes`, with each amount written out. */
function summaryOf(sketch: FlowsheetSketch, recipes: Recipe[] = woodworking) {
	return summaryOfBundle(bundleOf(recipes, sketch));
}

/** The summary of the first Flowsheet of `bundle`, with each amount written out. */
function summaryOfBundle(bundle: Bundle) {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("No Flowsheet");
	const { inputs, leftovers } = summarize(solve(bundle, flowsheet), bundle);
	const written = (amounts: InputAmount[]) =>
		amounts.map((amount) => [
			"tag" in amount ? amount.tag : amount.item,
			`${amount.amount}`,
		]);
	return { inputs: written(inputs), leftovers: written(leftovers) };
}

describe("summarize", () => {
	it("lists the finished wooden tools' Oak Logs to gather and their Leftovers", () => {
		expect(summaryOf(finishedWoodenTools)).toEqual({
			inputs: [[log, "2"]],
			leftovers: [
				[planks, "1"],
				[stick, "1"],
			],
		});
	});

	/**
	 * Two Targets of 3 Sticks, each made into its own Stream by a Run that
	 * makes 4, so each Stream has 1 left over. The first draws its Oak Planks
	 * from a Stream nothing puts into; the second gathers them at its Ingredient.
	 */
	const twoStick: FlowsheetSketch = {
		targets: [target([stick, 1], 3), target([stick, 2], 3)],
		processes: [
			fills(makeSticks, [stick, 1], [[planks, 1]]),
			fills(makeSticks, [stick, 2], []),
		],
	};

	it("sums the Leftovers of two Streams of an Item", () => {
		expect(summaryOf(twoStick).leftovers).toEqual([[stick, "2"]]);
	});

	it("sums what is gathered into Streams and at Ingredients", () => {
		expect(summaryOf(twoStick).inputs).toEqual([[planks, "4"]]);
	});

	it("sums what is left over at Outputs that go into no Stream with the Leftovers of Streams", () => {
		// Two Sawmills, each sawing 1 Oak Log into 6 Oak Planks and 1 Sawdust:
		// one puts its Sawdust into a Stream nothing draws from, the other into
		// no Stream.
		const sawdust = "mekanism:sawdust";
		const sawing = crafting(
			[[log, 1]],
			[
				[planks, 6],
				[sawdust, 1],
			],
		);
		const sketch: FlowsheetSketch = {
			targets: [target([planks, 1], 6), target([planks, 2], 6)],
			processes: [
				process(
					0,
					[],
					[
						[planks, 1],
						[sawdust, 1],
					],
				),
				fills(0, [planks, 2], []),
			],
		};

		expect(summaryOf(sketch, [sawing]).leftovers).toEqual([[sawdust, "2"]]);
	});

	it("leaves out an Item there is nothing of", () => {
		// A second way to make the Wooden Pickaxe, which needs more Input, so its
		// Process runs 0 times and gathers 0 Oak Logs.
		const fromLogs = woodworking.length;
		const recipes = [...woodworking, crafting([[log, 9]], [[pickaxe, 1]])];
		const sketch: FlowsheetSketch = {
			targets: [target([pickaxe, 1], 1)],
			processes: [
				fills(makePickaxe, [pickaxe, 1], []),
				fills(fromLogs, [pickaxe, 1], []),
			],
		};

		expect(summaryOf(sketch, recipes).inputs).toEqual([
			[planks, "3"],
			[stick, "2"],
		]);
	});

	it("lists the Items in the Bundle's order", () => {
		// A Target of a Chest, an Item listed after the others. The Chest is
		// gathered into its Stream, which comes before the Ingredient the Oak Logs
		// are gathered at.
		const chest = "minecraft:chest";
		const bundle = bundleOf(woodworking, {
			...finishedWoodenTools,
			targets: [...(finishedWoodenTools.targets ?? []), target([chest, 1], 1)],
		});
		const withChest: Bundle = {
			...bundle,
			items: [...bundle.items, { id: chest, name: "Chest", unit: "pieces" }],
		};

		expect(summaryOfBundle(withChest).inputs).toEqual([
			[log, "2"],
			[chest, "1"],
		]);
	});
});

/** For each Target of the first Flowsheet of `bundle`, whether it is met. */
function metOf(bundle: Bundle): boolean[] {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("No Flowsheet");
	const solution = solve(bundle, flowsheet);
	return flowsheet.targets.map((target) => isTargetMet(solution, target));
}

describe("summarize a Flowsheet that gathers Tags", () => {
	const logs: Tag = {
		id: "#minecraft:logs",
		name: "Logs",
		unit: "pieces",
		items: [log],
	};
	const [ladder, fire] = ["test:ladder", "test:fire"];
	/** A Ladder of any Planks, any Logs, and Oak Planks, and a Fire of any Logs. */
	const recipes: Recipe[] = [
		{
			machine: "Crafting Table",
			ingredients: [
				{ tag: logs.id, amount: 1 },
				{ tag: planksTag.id, amount: 2 },
				{ item: planks, amount: 3 },
			],
			outputs: [{ item: ladder, amount: 1 }],
		},
		{
			machine: "Campfire",
			ingredients: [{ tag: logs.id, amount: 4 }],
			outputs: [{ item: fire, amount: 1 }],
		},
	];
	const sketch: FlowsheetSketch = {
		targets: [target([ladder, 1], 1), target([fire, 1], 1)],
		processes: [fills(0, [ladder, 1], []), fills(1, [fire, 1], [])],
	};

	it("lists each Tag once, apart from its Items and after every Item, in the Bundle's order of Tags", () => {
		expect(
			summaryOfBundle(bundleOf(recipes, sketch, [planksTag, logs])).inputs,
		).toEqual([
			[planks, "3"],
			[planksTag.id, "2"],
			[logs.id, "5"],
		]);
		expect(
			summaryOfBundle(bundleOf(recipes, sketch, [logs, planksTag])).inputs,
		).toEqual([
			[planks, "3"],
			[logs.id, "5"],
			[planksTag.id, "2"],
		]);
	});
});

describe("isTargetMet", () => {
	it("meets the finished wooden tools' Targets", () => {
		expect(metOf(bundleOf(woodworking, finishedWoodenTools))).toEqual([
			true,
			true,
		]);
	});

	it("doesn't meet a Target nothing makes yet, which is gathered", () => {
		const onlyTargets: FlowsheetSketch = {
			targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
		};

		expect(metOf(bundleOf(woodworking, onlyTargets))).toEqual([false, false]);
	});

	it("doesn't meet a Target its Process makes only part of", () => {
		// 2 Wooden Pickaxes wanted, from a Process fixed at 1 Run, so 1 is gathered.
		const bundle = bundleOf(woodworking, {
			...pickaxeFlowsheet,
			targets: [target([pickaxe, 1], 2)],
		});
		const [flowsheet] = bundle.flowsheets;
		if (!flowsheet) throw new Error("No Flowsheet");
		const fixed = fixProcess(
			flowsheet,
			0,
			{ runs: Fraction.of(1) },
			bundle.recipes,
		);

		expect(metOf({ ...bundle, flowsheets: [fixed] })).toEqual([false]);
	});
});
