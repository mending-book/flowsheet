import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	type Bundle,
	changeConnections,
	changeFlowsheet,
	expandIngredient,
	expandItem,
	type Flowsheet,
	type FlowsheetChange,
	firstStream,
	fixProcess,
	fixStream,
	type InputPlace,
	type ItemId,
	ingredientItems,
	isAtIngredient,
	outputStreams,
	type ProcessFix,
	type ProcessIngredient,
	processesRemovedWith,
	type Recipe,
	recipeChoices,
	remakeIngredient,
	removeProcess,
	removeTargetsOf,
	type Stream,
	streamsOfItem,
	type Target,
} from "../bundle";
import { formatAmount } from "../format";
import type { Fraction } from "../fraction";
import type { IngredientAmount, StreamAmount } from "../solver/solve";
import { buttonClass, fieldClass, primaryButtonClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { chosenStream, type StreamChoice, StreamSelect } from "./StreamSelect";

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
	 * Changes the Flowsheet's connections or Targets by `change`, which keeps
	 * its Processes in their places. When that leaves Processes leading to no
	 * Target, asks the player first, naming them, and removes them too. Says
	 * whether the player went ahead.
	 */
	reconnect: (change: FlowsheetChange) => boolean;
	/**
	 * Removes the Targets that take from `stream`, and the Processes that then
	 * lead to no Target, without asking: a Target can be added again.
	 */
	removeTarget: (stream: Stream) => void;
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
		reconnect: (reconnection) => {
			const { removed } = changeConnections(flowsheet, reconnection);
			if (!goesAhead(removed)) return false;
			change(
				(flowsheet) => changeConnections(flowsheet, reconnection).flowsheet,
			);
			return true;
		},
		removeTarget: (stream) =>
			change(
				(flowsheet) =>
					changeConnections(flowsheet, (flowsheet) =>
						removeTargetsOf(flowsheet, stream),
					).flowsheet,
			),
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
	const { amountText, nameOf, streamName, streamAmountText, unitOf } =
		useItemText(bundle.items);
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

	/** An amount the Flowsheet uses or makes, in its Stream: in rate mode, per the rate unit. */
	const resultText = (amount: StreamAmount) =>
		perUnit(streamAmountText(amount));

	/**
	 * An amount gathered at an Ingredient that draws from no Stream, such as
	 * `2 × Stick for Crafting Table → Wooden Pickaxe`: in rate mode, per the
	 * rate unit.
	 */
	const gatheredText = ({ process, item, amount }: IngredientAmount) =>
		t("design.gatheredFor", {
			amount: perUnit(amountText(amount, item)),
			process: processName(process),
		});

	/** An Input, such as `Stick 1` or `Stick for Crafting Table → Wooden Pickaxe`. */
	const inputName = (input: InputPlace) =>
		isAtIngredient(input)
			? t("design.ingredientFor", {
					item: nameOf(input.item),
					process: processName(input.process),
				})
			: streamName(input);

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
		resultText,
		gatheredText,
		inputName,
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

/**
 * Makes the Input at `input` with a Recipe: its Default Recipe or another
 * Recipe that makes its Item, which a new Process then uses. When some of the
 * Recipe's Ingredients need an Item that already has a Stream, the player
 * first picks the Stream each of them draws from: by default the Item's first
 * Stream, or a new one. Every other Ingredient is gathered.
 *
 * Shows nothing when no Recipe makes the Item.
 */
export function MakeInput({
	bundle,
	flowsheet,
	input,
	onExpand,
	className = "",
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	input: InputPlace;
	onExpand: ResultActions["expand"];
	className?: string;
}) {
	const { t } = useTranslation();
	const { nameOf, recipeText } = useItemText(bundle.items);
	const { inputName } = useResultText(bundle, flowsheet);
	const id = useId();
	/** The Recipe picked, and the Stream picked for each Ingredient whose Item has a Stream. */
	const [picked, setPicked] = useState<{
		recipe: number;
		choices: Map<ItemId, StreamChoice>;
	} | null>(null);
	const { streams } = flowsheet;
	const [chosen, ...others] = recipeChoices(bundle, input.item);
	if (chosen === undefined) return null;

	const recipeTextAt = (index: number) => recipeText(recipeAt(bundle, index));
	const make = (recipe: number, choices: Map<ItemId, StreamChoice>) => {
		const draws = [...choices].map(([item, choice]) => [
			item,
			chosenStream(choice, streams, item),
		]);
		setPicked(null);
		onExpand(input, recipe, Object.fromEntries(draws));
	};
	const pick = (recipe: number) => {
		const choices = new Map<ItemId, StreamChoice>(
			ingredientItems(recipeAt(bundle, recipe))
				.filter((item) => streamsOfItem(streams, item).length > 0)
				.map((item) => [item, firstStream(streams, item)]),
		);
		if (choices.size === 0) make(recipe, choices);
		else setPicked({ recipe, choices });
	};

	return (
		<div className={`space-y-1 ${className}`}>
			<MakeWith
				itemName={inputName(input)}
				recipe={{ index: chosen, text: recipeTextAt(chosen) }}
				others={others.map((index) => ({ index, text: recipeTextAt(index) }))}
				onMake={pick}
			/>
			{picked !== null && (
				<fieldset className="space-y-2 rounded-lg border border-line p-3">
					<legend className="px-1 text-sm font-medium">
						{t("design.chooseStreams")}
					</legend>
					<p className="text-sm text-muted">{recipeTextAt(picked.recipe)}</p>
					{[...picked.choices].map(([item, choice]) => (
						<div key={item} className="flex flex-wrap items-center gap-2">
							<label htmlFor={`${id}-${item}`} className="w-40 text-sm">
								{nameOf(item)}
							</label>
							<StreamSelect
								id={`${id}-${item}`}
								item={item}
								items={bundle.items}
								streams={streams}
								value={choice}
								onChange={(choice) =>
									setPicked({
										...picked,
										choices: new Map(picked.choices).set(item, choice),
									})
								}
								className={`${fieldClass()} w-48 text-sm`}
							/>
						</div>
					))}
					<div className="flex gap-2">
						<button
							type="button"
							onClick={() => make(picked.recipe, picked.choices)}
							className={primaryButtonClass}
						>
							{t("design.confirmMake")}
						</button>
						<button
							type="button"
							onClick={() => setPicked(null)}
							className={buttonClass}
						>
							{t("design.cancel")}
						</button>
					</div>
				</fieldset>
			)}
		</div>
	);
}

/** A Recipe in the Bundle, at `index`, written out as `text`. */
interface RecipeChoice {
	index: number;
	text: string;
}

/**
 * Expands an Input into a Process: with its Default Recipe, written out under
 * the button, or with one of the `others` that make it, picked from a list.
 * An Item that only one Recipe makes has no other Recipe to choose instead,
 * so its button says just "its Recipe", and no list follows it.
 */
function MakeWith({
	itemName,
	recipe,
	others,
	onMake,
}: {
	itemName: string;
	recipe: RecipeChoice;
	others: RecipeChoice[];
	onMake: (recipe: number) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const several = others.length > 0;

	return (
		<div className="space-y-1">
			<div className="flex flex-wrap gap-2">
				<button
					type="button"
					onClick={() => onMake(recipe.index)}
					aria-label={
						several
							? t("design.makeWithDefaultOf", { item: itemName })
							: t("design.makeOf", { item: itemName })
					}
					aria-describedby={`${id}-recipe`}
					className={buttonClass}
				>
					{several ? t("design.makeWithDefault") : t("design.make")}
				</button>
				{several && (
					<select
						value=""
						onChange={(event) => onMake(Number(event.target.value))}
						aria-label={t("design.makeWithAnotherOf", { item: itemName })}
						className={`${fieldClass()} max-w-full text-sm`}
					>
						<option value="" disabled>
							{t("design.makeWithAnother")}
						</option>
						{others.map(({ index, text }) => (
							<option key={index} value={index}>
								{text}
							</option>
						))}
					</select>
				)}
			</div>
			<p id={`${id}-recipe`} className="text-sm text-muted">
				{recipe.text}
			</p>
		</div>
	);
}

/**
 * The Stream a Target takes from, which the player can change to another
 * Stream of its Item or a new one.
 */
export function TargetStream({
	target,
	number,
	items,
	streams,
	onChoose,
}: {
	target: Target;
	/** The Target's place among the Flowsheet's Targets, from 1. */
	number: number;
	items: Bundle["items"];
	streams: Stream[];
	onChoose: (stream: number) => void;
}) {
	const { t } = useTranslation();
	const id = useId();

	return (
		<span className="flex items-center gap-1 text-sm">
			<span aria-hidden="true">{t("design.drawsFrom")}</span>
			<StreamSelect
				id={id}
				label={t("design.streamOf", { number })}
				item={target.item}
				items={items}
				streams={streams}
				value={target.stream}
				onChange={(choice) =>
					onChoose(chosenStream(choice, streams, target.item))
				}
				className={`${fieldClass()} max-w-full`}
			/>
		</span>
	);
}
