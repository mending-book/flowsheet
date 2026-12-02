import { useTranslation } from "react-i18next";
import {
	addItem,
	addRecipe,
	type Bundle,
	changeConnections,
	changeFlowsheet,
	expandIngredient,
	expandItem,
	type Flowsheet,
	type FlowsheetChange,
	fixProcess,
	fixStream,
	type InputPlace,
	type ItemId,
	isAtIngredient,
	makeWithNewRecipe,
	outputStreams,
	type ProcessFix,
	type ProcessIngredient,
	processesRemovedWith,
	type Recipe,
	remakeIngredient,
	removeProcess,
	type Stream,
} from "../bundle";
import { formatAmount } from "../format";
import type { Fraction } from "../fraction";
import type { SavedDraft } from "../recipes/recipeDraft";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";

/*
 * What the workspace shows and offers for the open Flowsheet's results,
 * the same in the left panel and in the graph.
 */

/** What the player can do with the open Flowsheet's results. */
export interface ResultActions {
	/**
	 * Expands the Input at `input` into a Process with the Recipe at index
	 * `recipe`, whose Ingredients draw from the Streams numbered in `draws`.
	 */
	expand: (
		input: InputPlace,
		recipe: number,
		draws: Record<ItemId, number>,
	) => void;
	/**
	 * Makes `ingredient` with the Recipe at index `recipe` in place of the
	 * Streams it draws from (`remakeIngredient`). When that leaves Processes
	 * leading to no Target, asks the player first, naming them. Says whether
	 * the player went ahead.
	 */
	remake: (ingredient: ProcessIngredient, recipe: number) => boolean;
	/**
	 * Adds `saved`, a new Recipe the player wrote to make the Item at `place`,
	 * with the new Items it names, and makes the Item with it there
	 * (`makeWithNewRecipe`). When that leaves Processes leading to no Target,
	 * asks the player first, naming them; if the player doesn't go ahead, only
	 * the Recipe is added.
	 */
	makeWithNewRecipe: (
		place: Stream | ProcessIngredient,
		saved: SavedDraft,
	) => void;
	/**
	 * Changes the Flowsheet's connections or Targets by `change`, which keeps
	 * its Processes in their places. When that leaves Processes leading to no
	 * Target, asks the player first, naming them, and removes them too. Says
	 * whether the player went ahead.
	 */
	reconnect: (change: FlowsheetChange) => boolean;
	/**
	 * Asks the player once, naming the Processes that go, then removes the
	 * Process at `index` and every Process that then no longer leads to a
	 * Target. Says whether the player went ahead.
	 */
	remove: (index: number) => boolean;
	/** Fixes the Process at `index` at its Runs, or in rate mode at the rate of one of its Outputs; null unfixes it. */
	fixProcess: (index: number, fix: ProcessFix | null) => void;
	/** Fixes how much `stream` gets from its Processes at `amount`; null unfixes it. */
	fixStream: (stream: Stream, amount: Fraction | null) => void;
}

/** What the player can do with the results of `flowsheet`, at index `at` among the Bundle's Flowsheets. */
export function useResultActions(
	bundle: Bundle,
	flowsheet: Flowsheet,
	at: number,
	edit: Edit,
): ResultActions {
	const { t } = useTranslation();
	const { processName } = useResultText(bundle, flowsheet);
	const change = (change: FlowsheetChange) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));
	/** Whether the player goes ahead with a change that removes the Processes at `removed`, asking only when some go. */
	const goesAhead = (removed: number[]) =>
		removed.length === 0 ||
		window.confirm(
			t("design.confirmCutOff", {
				processes: removed.map(processName).join(", "),
			}),
		);

	return {
		expand: (input, recipe, draws) =>
			edit((bundle) =>
				isAtIngredient(input)
					? expandIngredient(bundle, at, input, recipe, draws)
					: expandItem(bundle, at, input, recipe, draws),
			),
		remake: (ingredient, recipe) => {
			const { removed } = remakeIngredient(bundle, at, ingredient, recipe);
			if (!goesAhead(removed)) return false;
			edit((bundle) => remakeIngredient(bundle, at, ingredient, recipe).bundle);
			return true;
		},
		makeWithNewRecipe: (place, { recipe, newItems }) => {
			const { removed } = makeWithNewRecipe(
				bundle,
				at,
				place,
				recipe,
				newItems,
			);
			const making = goesAhead(removed);
			edit((bundle) =>
				making
					? makeWithNewRecipe(bundle, at, place, recipe, newItems).bundle
					: addRecipe(newItems.reduce(addItem, bundle), recipe),
			);
		},
		reconnect: (reconnection) => {
			const { removed } = changeConnections(flowsheet, reconnection);
			if (!goesAhead(removed)) return false;
			change(
				(flowsheet) => changeConnections(flowsheet, reconnection).flowsheet,
			);
			return true;
		},
		remove: (index) => {
			const going = processesRemovedWith(flowsheet, index).map(processName);
			const question = [
				t("graph.confirmRemoveProcess"),
				t("graph.processesGoing", { processes: going.join(", ") }),
			].join("\n\n");
			if (!window.confirm(question)) return false;
			edit((bundle) =>
				changeFlowsheet(bundle, at, (flowsheet) =>
					removeProcess(flowsheet, index),
				),
			);
			return true;
		},
		fixProcess: (index, fix) =>
			edit((bundle) =>
				changeFlowsheet(bundle, at, (flowsheet) =>
					fixProcess(flowsheet, index, fix, bundle.recipes),
				),
			),
		fixStream: (stream, amount) =>
			change((flowsheet) => fixStream(flowsheet, stream, amount)),
	};
}

/** Writes the results of `flowsheet` as the player reads them. */
export function useResultText(bundle: Bundle, flowsheet: Flowsheet) {
	const { t } = useTranslation();
	const { nameOf, unitOf } = useItemText(bundle.items);
	/** In rate mode the rate unit, such as "per minute"; null in total mode. */
	const per =
		flowsheet.mode === "rate" ? t(`design.per.${flowsheet.rateUnit}`) : null;

	/**
	 * The Process at `index`, named by its Recipe's Machine and the Streams
	 * its Outputs go into, each shown by its Item's name as the graph shows
	 * it: Crafting Table → Stick.
	 */
	const processName = (index: number) => {
		const process = flowsheet.processes[index];
		if (!process) throw new Error(`No Process ${index}`);
		return t("design.processName", {
			machine: recipeAt(bundle, process.recipe).machine,
			outputs: outputStreams(flowsheet, index)
				.map(({ item }) => nameOf(item))
				.join(" + "),
		});
	};

	/** `amount`, such as `3 × Stick 1`: in rate mode, per the rate unit. */
	const perUnit = (amount: string) =>
		per ? t("design.amountPer", { amount, per }) : amount;

	/** An amount of `item` in its unit, without its name, such as `8` or `250 mB`. */
	const quantityText = (item: ItemId, amount: Fraction) =>
		unitOf(item) === "mB"
			? `${formatAmount(amount)} ${t("units.mB")}`
			: formatAmount(amount);

	/**
	 * The Runs of the Process at `index`, marked as fixed when the player fixed
	 * them: in rate mode, per the rate unit.
	 */
	const runsText = (index: number, runs: Fraction) => {
		const text = per
			? t("design.runsPer", { runs: formatAmount(runs), per })
			: t("design.runs", { runs: formatAmount(runs) });
		return flowsheet.processes[index]?.fixed
			? t("design.fixed", { amount: text })
			: text;
	};

	return {
		per,
		perUnit,
		processName,
		quantityText,
		runsText,
	};
}

/** The Recipe at `index` in the Bundle. */
export function recipeAt(bundle: Bundle, index: number): Recipe {
	const recipe = bundle.recipes[index];
	if (!recipe) throw new Error(`The Bundle has no Recipe ${index}`);
	return recipe;
}
