import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	type Bundle,
	disconnect,
	type Flowsheet,
	newStream,
	removeTargetsOf,
	setOutputStream,
} from "../bundle";
import {
	bundleOf,
	crafting,
	finishedWoodenTools,
	makePickaxe,
	makePlanks,
	makeSticks,
	pickaxeFlowsheet,
	planks,
	stick,
	sword,
	woodworking,
} from "../testing/woodworking";
import { type ResultActions, resultActions } from "./ResultControls";

/** `bundle` once `act` is done with the actions on its first Flowsheet. */
function afterActing(
	bundle: Bundle,
	act: (actions: ResultActions) => void,
): Bundle {
	let edited = bundle;
	act(
		resultActions(0, (change) => {
			edited = change(edited);
		}),
	);
	return edited;
}

/** The Bundle's first Flowsheet. */
function first(bundle: Bundle): Flowsheet {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return flowsheet;
}

/** The Recipes of the first Flowsheet's Processes, in order. */
function recipesOf(bundle: Bundle): number[] {
	return first(bundle).processes.map(({ recipe }) => recipe);
}

describe("changing the open Flowsheet", () => {
	// A player who says no to every question: were anything to ask, nothing would change.
	beforeEach(() => {
		vi.stubGlobal("window", { confirm: () => false });
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	/** The wooden pickaxe alone: its Process, then the Sticks and Oak Planks Processes. */
	const pickaxeOnly = bundleOf(woodworking, pickaxeFlowsheet);
	/** The wooden pickaxe and sword, sharing their Sticks and Oak Planks. */
	const tools = bundleOf(woodworking, finishedWoodenTools);
	/** The sword's Process in `tools`. */
	const toSword = 1;

	it("removes a Process at once, with every Process that then leads to no Target", () => {
		// The pickaxe's Process, which the Sticks and Oak Planks Processes feed.
		const removed = afterActing(pickaxeOnly, (actions) => actions.remove(0));

		expect(recipesOf(removed)).toEqual([]);
	});

	it("removes a Target at once, with the Process that only made it", () => {
		const removed = afterActing(tools, (actions) =>
			actions.reconnect((flowsheet) =>
				removeTargetsOf(flowsheet, { item: sword, stream: 1 }),
			),
		);

		expect(recipesOf(removed)).toEqual([makePickaxe, makeSticks, makePlanks]);
	});

	it("removes a line at once, with the Process that then leads to no Target, and its Stream that nothing connects to any more", () => {
		// The line from the Stick Stream to the pickaxe's card, the only one the Sticks Process fed.
		const line = { process: 0, item: stick, stream: 1 };

		const removed = afterActing(pickaxeOnly, (actions) =>
			actions.reconnect((flowsheet) =>
				disconnect(flowsheet, pickaxeOnly.recipes, "draws", line),
			),
		);

		expect(recipesOf(removed)).toEqual([makePickaxe, makePlanks]);
		expect(first(removed).streams).not.toContainEqual({
			item: stick,
			stream: 1,
		});
	});

	it("moves an Output into a new Stream at once, removing its Process when it then leads to no Target, while the Target it fed stays", () => {
		const moved = afterActing(tools, (actions) =>
			actions.reconnect((flowsheet) =>
				setOutputStream(flowsheet, toSword, {
					item: sword,
					stream: newStream(flowsheet.streams, sword),
				}),
			),
		);

		expect(recipesOf(moved)).toEqual([makePickaxe, makeSticks, makePlanks]);
		expect(first(moved).streams).toContainEqual({ item: sword, stream: 1 });
		expect(first(moved).streams).not.toContainEqual({
			item: sword,
			stream: 2,
		});
	});

	it("makes an Ingredient with a Recipe at once, removing the Process that fed only it", () => {
		// The pickaxe's Sticks, which the Sticks Process made.
		const remade = afterActing(pickaxeOnly, (actions) =>
			actions.remake({ process: 0, item: stick }, makeSticks),
		);

		expect(recipesOf(remade)).toEqual([makePickaxe, makePlanks, makeSticks]);
	});

	it("makes an Ingredient with a new Recipe at once, removing the Process that fed only it", () => {
		const sticksAgain = crafting([[planks, 2]], [[stick, 4]]);

		const made = afterActing(pickaxeOnly, (actions) =>
			actions.makeWithNewRecipe(
				{ process: 0, item: stick },
				{ recipe: sticksAgain, newItems: [] },
			),
		);

		// The new Recipe comes after the four woodworking ones.
		expect(recipesOf(made)).toEqual([makePickaxe, makePlanks, 4]);
	});
});
