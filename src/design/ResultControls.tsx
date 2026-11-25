import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	type Bundle,
	byproductsOf,
	changeFlowsheet,
	changeTimePerRun,
	defaultRecipe,
	expandItem,
	type Flowsheet,
	firstStream,
	type ItemId,
	isFilled,
	leaveByproduct,
	type Process,
	parseTimePerRun,
	processesRemovedWith,
	type Recipe,
	recipesMaking,
	removeProcess,
	type Stream,
	sendByproduct,
	streamsOf,
	streamsOfItem,
} from "../bundle";
import { fieldAmount, formatAmount } from "../format";
import type { Fraction } from "../fraction";
import type { Leftover, ProcessProblem } from "../solver/solve";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { chosenStream, type StreamChoice, StreamSelect } from "./StreamSelect";

/*
 * What the Design screen shows and offers for the open Flowsheet's results,
 * the same in the lists and in the graph.
 */

/**
 * Where a Byproduct goes: into the Stream of its Item with this number, or
 * left as a Leftover.
 */
export type Destination = number | "leftover";

/** What the player can do with the open Flowsheet's results. */
export interface ResultActions {
	/**
	 * Expands the Input of `stream` into a Process with the Recipe at index
	 * `recipe`, whose Ingredients draw from the Streams numbered in `draws`.
	 */
	expand: (
		stream: Stream,
		recipe: number,
		draws: Record<ItemId, number>,
	) => void;
	/** Chooses where the `item` Byproduct of the Process at index `process` goes. */
	chooseByproduct: (
		process: number,
		item: ItemId,
		destination: Destination,
	) => void;
	/**
	 * Asks the player first, naming the Processes the removal takes with it,
	 * then removes the Process at `index` and every Process that then no longer
	 * leads to a Target. Says whether the player went ahead.
	 */
	remove: (index: number) => boolean;
	/** Gives the Process at `index` its own time per Run, or null to follow its Recipe. */
	changeTimePerRun: (index: number, time: Fraction | null) => void;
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
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));

	return {
		expand: (stream, recipe, draws) =>
			edit((bundle) => expandItem(bundle, at, stream, recipe, draws)),
		chooseByproduct: (process, item, destination) =>
			change((flowsheet) =>
				destination === "leftover"
					? leaveByproduct(flowsheet, process, item)
					: sendByproduct(flowsheet, process, { item, stream: destination }),
			),
		remove: (index) => {
			const others = processesRemovedWith(flowsheet, index, bundle.recipes)
				.filter((removed) => removed !== index)
				.map(processName);
			const question = [
				t("design.confirmRemoveProcess", { item: processName(index) }),
				...(others.length > 0
					? [t("design.alsoRemoved", { processes: others.join(", ") })]
					: []),
			].join("\n\n");
			if (!window.confirm(question)) return false;
			edit((bundle) =>
				changeFlowsheet(bundle, at, (flowsheet) =>
					removeProcess(flowsheet, index, bundle.recipes),
				),
			);
			return true;
		},
		changeTimePerRun: (index, time) =>
			change((flowsheet) => changeTimePerRun(flowsheet, index, time)),
	};
}

/** Writes the results of `flowsheet` as the player reads them. */
export function useResultText(bundle: Bundle, flowsheet: Flowsheet) {
	const { t } = useTranslation();
	const { nameOf, streamName, streamAmountText } = useItemText(bundle.items);
	/** In rate mode the rate unit, such as "per minute"; null in total mode. */
	const per =
		flowsheet.mode === "rate" ? t(`design.per.${flowsheet.rateUnit}`) : null;

	/** The Process at `index`, named by the Stream it fills. */
	const processName = (index: number) => {
		const process = flowsheet.processes[index];
		if (!process) throw new Error(`No Process ${index}`);
		return streamName(process);
	};

	/**
	 * An amount the Flowsheet uses or makes, in its Stream or, for a Byproduct
	 * left over, of its Item: in rate mode, per the rate unit.
	 */
	const resultText = (amount: Leftover) =>
		per
			? t("design.amountPer", { amount: streamAmountText(amount), per })
			: streamAmountText(amount);

	/** A Process's Runs: in rate mode, per the rate unit. */
	const runsText = (runs: Fraction) =>
		per
			? t("design.runsPer", { runs: formatAmount(runs), per })
			: t("design.runs", { runs: formatAmount(runs) });

	const machinesText = (machines: Fraction) =>
		t("design.machines", { machines: machines.toString() });

	/** Why the Process that fills `stream` is left out of the results. */
	const problemText = (problem: ProcessProblem, stream: Stream): string => {
		switch (problem.kind) {
			case "interdependent":
				return t("design.interdependent", {
					processes: problem.processes.map(processName).join(", "),
				});
			case "loop": {
				// The last Stream flows back into the first, so the first is named again.
				const names = problem.streams.map(streamName);
				return t("design.loop", { loop: [...names, names[0]].join(" → ") });
			}
			case "noLongerMakes":
				return t("design.noLongerMakes", { item: nameOf(stream.item) });
		}
	};

	return {
		per,
		processName,
		resultText,
		runsText,
		machinesText,
		problemText,
	};
}

/** The Recipe at `index` in the Bundle. */
export function recipeAt(bundle: Bundle, index: number): Recipe {
	const recipe = bundle.recipes[index];
	if (!recipe) throw new Error(`The Bundle has no Recipe ${index}`);
	return recipe;
}

/**
 * Expands the Input of `input` into a Process, with its Default Recipe or
 * another Recipe that makes its Item. When some of the Recipe's Ingredients
 * need an Item that already has a Stream, the player first picks the Stream
 * each of them draws from: by default the Item's first Stream, or a new one.
 * Every other Ingredient draws from a new Stream.
 *
 * Shows nothing when no Recipe makes the Item, or when a Process left out of
 * the results still fills the Stream: the player fixes or removes that
 * Process instead of adding another.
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
	input: Stream;
	onExpand: ResultActions["expand"];
	className?: string;
}) {
	const { t } = useTranslation();
	const { nameOf, recipeText, streamName } = useItemText(bundle.items);
	const id = useId();
	/** The Recipe picked, and the Stream picked for each Ingredient whose Item has a Stream. */
	const [picked, setPicked] = useState<{
		recipe: number;
		choices: Map<ItemId, StreamChoice>;
	} | null>(null);
	const streams = streamsOf(flowsheet, bundle.recipes);
	const chosen = isFilled(flowsheet, input)
		? undefined
		: defaultRecipe(bundle, input.item);
	if (chosen === undefined) return null;

	const recipeTextAt = (index: number) => recipeText(recipeAt(bundle, index));
	/** The Items the Recipe at `recipe` has as Ingredients. */
	const ingredientItems = (recipe: number) => [
		...new Set(recipeAt(bundle, recipe).ingredients.map(({ item }) => item)),
	];
	const make = (recipe: number, choices: Map<ItemId, StreamChoice>) => {
		const draws = ingredientItems(recipe).map((item) => {
			const choice = choices.get(item) ?? firstStream(streams, item);
			return [item, chosenStream(choice, streams, item)];
		});
		setPicked(null);
		onExpand(input, recipe, Object.fromEntries(draws));
	};
	const pick = (recipe: number) => {
		const choices = new Map<ItemId, StreamChoice>(
			ingredientItems(recipe)
				.filter((item) => streamsOfItem(streams, item).length > 0)
				.map((item) => [item, firstStream(streams, item)]),
		);
		if (choices.size === 0) make(recipe, choices);
		else setPicked({ recipe, choices });
	};

	return (
		<div className={`space-y-1 ${className}`}>
			<MakeWith
				itemName={streamName(input)}
				recipe={{ index: chosen, text: recipeTextAt(chosen) }}
				others={recipesMaking(bundle, input.item)
					.filter((index) => index !== chosen)
					.map((index) => ({ index, text: recipeTextAt(index) }))}
				onMake={pick}
			/>
			{picked !== null && (
				<fieldset className="space-y-2 rounded-lg border border-gray-300 p-3">
					<legend className="px-1 text-sm font-medium">
						{t("design.chooseStreams")}
					</legend>
					<p className="text-sm text-gray-600">{recipeTextAt(picked.recipe)}</p>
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
			<p id={`${id}-recipe`} className="text-sm text-gray-600">
				{recipe.text}
			</p>
		</div>
	);
}

/**
 * Where each Byproduct of the Process at `index` goes, which the player can
 * change. Shown on a Process left out of the results too, so a choice that
 * makes a Loop can be undone.
 */
export function ByproductChoices({
	bundle,
	flowsheet,
	process,
	index,
	onChoose,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	process: Process;
	index: number;
	onChoose: ResultActions["chooseByproduct"];
}) {
	const streams = streamsOf(flowsheet, bundle.recipes);
	return byproductsOf(process, recipeAt(bundle, process.recipe)).map((item) => (
		<ByproductChoice
			key={item}
			item={item}
			bundle={bundle}
			streams={streams}
			destination={process.sentByproducts?.[item] ?? "leftover"}
			onChoose={(destination) => onChoose(index, item, destination)}
		/>
	));
}

/**
 * Where one Byproduct of a Process goes, which the player can change: left
 * over, or sent into one of its Item's Streams. While the Item has no Stream,
 * the Byproduct can go into the Item's first one.
 */
function ByproductChoice({
	item,
	bundle,
	streams,
	destination,
	onChoose,
}: {
	/** The Byproduct's Item. */
	item: ItemId;
	bundle: Bundle;
	streams: Stream[];
	destination: Destination;
	onChoose: (destination: Destination) => void;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName } = useItemText(bundle.items);
	const id = useId();
	const itemStreams = streamsOfItem(streams, item);
	const into =
		itemStreams.length > 0
			? itemStreams
			: [{ item, stream: firstStream(streams, item) }];

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<label htmlFor={id}>
				{t("design.byproductOf", { item: nameOf(item) })}
			</label>
			<select
				id={id}
				value={String(destination)}
				onChange={({ target }) =>
					onChoose(
						target.value === "leftover" ? "leftover" : Number(target.value),
					)
				}
				className={`${fieldClass()} max-w-full`}
			>
				<option value="leftover">{t("design.leaveAsLeftover")}</option>
				{into.map((stream) => (
					<option key={stream.stream} value={stream.stream}>
						{t("design.sendIntoStream", { stream: streamName(stream) })}
					</option>
				))}
			</select>
		</div>
	);
}

/** Removes a Process, named by the Stream it fills, once the player confirms. */
export function RemoveProcessButton({
	name,
	onRemove,
}: {
	name: string;
	onRemove: () => void;
}) {
	const { t } = useTranslation();
	return (
		<button
			type="button"
			onClick={onRemove}
			aria-label={t("design.removeProcessOf", { item: name })}
			className={buttonClass}
		>
			{t("design.remove")}
		</button>
	);
}

/**
 * A Process's own time per Run, which counts its Machines in place of its
 * Recipe's. Left empty, the Process follows its Recipe, whose time shows as
 * the placeholder. A time that isn't valid is shown with its problem until
 * the field loses focus, and then goes back to the Process's time.
 */
export function TimePerRunField({
	process,
	recipe,
	item,
	onChange,
}: {
	process: Process;
	recipe: Recipe;
	/** The name of the Stream the Process fills. */
	item: string;
	/** Called with the Process's own time per Run, or null to follow its Recipe. */
	onChange: (time: Fraction | null) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const [typed, setTyped] = useState<string | null>(null);
	const problem =
		typed !== null && typed.trim() !== "" && !parseTimePerRun(typed);
	const ownTime = process.timePerRun
		? fieldAmount(process.timePerRun).text
		: "";
	const recipeTime = recipe.timePerRun
		? fieldAmount(recipe.timePerRun).text
		: null;

	return (
		<div className="text-sm">
			<div className="flex flex-wrap items-center gap-2">
				<label htmlFor={id} className="font-medium">
					{t("design.timePerRun")}
				</label>
				<input
					id={id}
					type="number"
					min={0}
					step="any"
					inputMode="decimal"
					value={typed ?? ownTime}
					placeholder={recipeTime ?? ""}
					onChange={(event) => {
						const text = event.target.value;
						setTyped(text);
						if (text.trim() === "") onChange(null);
						else {
							const time = parseTimePerRun(text);
							if (time) onChange(time);
						}
					}}
					onBlur={() => setTyped(null)}
					aria-label={t("design.timePerRunOf", { item })}
					aria-invalid={problem}
					aria-describedby={problem ? `${id}-problem` : undefined}
					className={`${fieldClass(problem)} w-20`}
				/>
				<span>{t("design.seconds")}</span>
				<span className="text-gray-600">
					{recipeTime
						? t("design.recipeTime", { time: recipeTime })
						: t("design.recipeNoTime")}
				</span>
			</div>
			{problem && (
				<p id={`${id}-problem`} className={problemClass}>
					{t("recipe.needsTimePerRun")}
				</p>
			)}
		</div>
	);
}
