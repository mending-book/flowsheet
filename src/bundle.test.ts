import { describe, expect, it } from "vitest";
import {
	addFlowsheet,
	addRecipe,
	type Bundle,
	deleteFlowsheet,
	deleteRecipe,
	emptyBundle,
	emptyFlowsheet,
	type Flowsheet,
	flowsheetsOf,
	flowsheetsUsing,
	type Recipe,
	renameFlowsheet,
} from "./bundle";

const copper = "minecraft:copper_ingot";
const zinc = "create:zinc_ingot";
const brass = "create:brass_ingot";
const andesite = "create:andesite_alloy";
const crushedZinc = "create:crushed_raw_zinc";

const recipes: Recipe[] = [
	{
		machine: "Mixing (Heated)",
		ingredients: [
			{ item: copper, amount: 1 },
			{ item: zinc, amount: 1 },
		],
		outputs: [{ item: brass, amount: 2 }],
	},
	{
		machine: "Crushing",
		ingredients: [{ item: andesite, amount: 1 }],
		outputs: [{ item: zinc, amount: 1 }],
	},
	{
		machine: "Furnace",
		ingredients: [{ item: crushedZinc, amount: 1 }],
		outputs: [{ item: zinc, amount: 1 }],
	},
];
const [mixBrass, crushZinc, smeltZinc] = [0, 1, 2];

const brassLine: Flowsheet = {
	...emptyFlowsheet,
	targets: [{ item: brass, amount: 64 }],
	processes: [
		{ recipe: mixBrass, item: brass },
		{ recipe: crushZinc, item: zinc },
	],
};

const zincLine: Flowsheet = {
	...emptyFlowsheet,
	targets: [{ item: zinc, amount: 16 }],
	processes: [{ recipe: crushZinc, item: zinc }],
};

/** A Bundle of `recipes` with `flowsheets`. */
function bundleOf(...flowsheets: Flowsheet[]): Bundle {
	return { ...recipes.reduce(addRecipe, emptyBundle), flowsheets };
}

describe("a Bundle's Flowsheets", () => {
	it("gain an empty Flowsheet after the others, which keep their own Targets and Processes", () => {
		expect(addFlowsheet(bundleOf(brassLine, zincLine)).flowsheets).toEqual([
			brassLine,
			zincLine,
			emptyFlowsheet,
		]);
	});

	it("of a Bundle that has none are one empty Flowsheet, so adding one makes two", () => {
		expect(flowsheetsOf(emptyBundle)).toEqual([emptyFlowsheet]);
		expect(flowsheetsOf(addFlowsheet(emptyBundle))).toEqual([
			emptyFlowsheet,
			emptyFlowsheet,
		]);
	});

	it("lose a deleted Flowsheet, and the others stay as they were", () => {
		const bundle = bundleOf(brassLine, zincLine, emptyFlowsheet);
		expect(deleteFlowsheet(bundle, 1).flowsheets).toEqual([
			brassLine,
			emptyFlowsheet,
		]);
	});

	it("of a Bundle whose only Flowsheet is deleted are one empty Flowsheet", () => {
		expect(flowsheetsOf(deleteFlowsheet(bundleOf(brassLine), 0))).toEqual([
			emptyFlowsheet,
		]);
	});

	it("keep the name the player gives one", () => {
		const bundle = bundleOf(brassLine, zincLine);
		expect(renameFlowsheet(bundle, 1, "아연 라인").flowsheets).toEqual([
			brassLine,
			{ ...zincLine, name: "아연 라인" },
		]);
	});

	it("keep the name given to the empty Flowsheet of a Bundle that has none", () => {
		expect(renameFlowsheet(emptyBundle, 0, "철 공장").flowsheets).toEqual([
			{ ...emptyFlowsheet, name: "철 공장" },
		]);
	});
});

describe("a Recipe", () => {
	it("lists the Flowsheets that use it, in their order", () => {
		const bundle = bundleOf(brassLine, emptyFlowsheet, zincLine);
		expect(flowsheetsUsing(bundle, mixBrass)).toEqual([0]);
		expect(flowsheetsUsing(bundle, crushZinc)).toEqual([0, 2]);
		expect(flowsheetsUsing(bundle, smeltZinc)).toEqual([]);
	});

	it("can't be deleted while a Flowsheet uses it, whichever Flowsheet that is", () => {
		const bundle = bundleOf(emptyFlowsheet, zincLine);
		expect(deleteRecipe(bundle, crushZinc)).toEqual(bundle);
	});

	it("can be deleted when no Flowsheet uses it, and every Process keeps its own Recipe", () => {
		const smeltedZincLine: Flowsheet = {
			name: "제련",
			targets: [{ item: zinc, amount: 8 }],
			processes: [{ recipe: smeltZinc, item: zinc }],
		};
		const deleted = deleteRecipe(bundleOf(zincLine, smeltedZincLine), mixBrass);
		expect(deleted.recipes.map((recipe) => recipe.machine)).toEqual([
			"Crushing",
			"Furnace",
		]);
		expect(deleted.flowsheets).toEqual([
			{ ...zincLine, processes: [{ recipe: 0, item: zinc }] },
			{ ...smeltedZincLine, processes: [{ recipe: 1, item: zinc }] },
		]);
	});
});
