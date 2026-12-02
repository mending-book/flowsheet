import { describe, expect, it } from "vitest";
import {
	addFlowsheet,
	addRecipe,
	emptyBundle,
	emptyFlowsheet,
} from "../bundle";
import {
	bundleOf,
	crafting,
	log,
	pickaxe,
	planks,
	target,
	woodworking,
} from "../testing/woodworking";
import { guideSteps } from "./guide";

describe("guideSteps", () => {
	it("checks no step in a new Bundle", () => {
		expect(guideSteps(emptyBundle, emptyFlowsheet)).toEqual([
			{ step: "recipes", done: false },
			{ step: "target", done: false },
			{ step: "gather", done: false },
		]);
	});

	it("checks the first step once the Bundle has a Recipe", () => {
		const bundle = addRecipe(emptyBundle, crafting([[log, 1]], [[planks, 4]]));

		expect(guideSteps(bundle, emptyFlowsheet)).toEqual([
			{ step: "recipes", done: true },
			{ step: "target", done: false },
			{ step: "gather", done: false },
		]);
	});

	it("checks the second step once this Flowsheet has a Target, and never the third", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([pickaxe, 1], 1)],
		});
		const [flowsheet] = bundle.flowsheets;

		expect(guideSteps(bundle, flowsheet ?? emptyFlowsheet)).toEqual([
			{ step: "recipes", done: true },
			{ step: "target", done: true },
			{ step: "gather", done: false },
		]);
	});

	it("doesn't check the second step for a Target of another Flowsheet", () => {
		const bundle = addFlowsheet(
			bundleOf(woodworking, { targets: [target([pickaxe, 1], 1)] }),
			{ name: "", mode: "total", rateUnit: "minute", targets: [] },
		);
		const [, second] = bundle.flowsheets;

		expect(guideSteps(bundle, second ?? emptyFlowsheet)).toEqual([
			{ step: "recipes", done: true },
			{ step: "target", done: false },
			{ step: "gather", done: false },
		]);
	});
});
