import { type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addDraw,
	type Bundle,
	type Connection,
	carries,
	changeConnections,
	changeFlowsheet,
	changeTimePerRun,
	defaultRecipe,
	disconnect,
	drawFrom,
	expandItem,
	type Flowsheet,
	type FlowsheetChange,
	firstStream,
	fixedAmount,
	fixProcess,
	fixStream,
	type ItemId,
	isPutInto,
	moveDraw,
	outputStream,
	outputStreams,
	type Process,
	type ProcessFix,
	parseFixedAmount,
	parseTimePerRun,
	processesRemovedWith,
	type Recipe,
	recipesMaking,
	removeProcess,
	type Stream,
	setOutputStream,
	streamKey,
	streamsOfItem,
	type Target,
	type Way,
} from "../bundle";
import { approximately, fieldAmount, formatAmount } from "../format";
import type { Fraction } from "../fraction";
import {
	madePerRun,
	type ProcessResult,
	type StreamAmount,
	type StreamBalance,
} from "../solver/solve";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { chosenStream, type StreamChoice, StreamSelect } from "./StreamSelect";

/*
 * What the Design screen shows and offers for the open Flowsheet's results,
 * the same in the lists and in the graph.
 */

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
	/**
	 * Changes the Flowsheet's connections or Targets by `change`, which keeps
	 * its Processes in their places. When that leaves Processes leading to no
	 * Target, asks the player first, naming them, and removes them too. Says
	 * whether the player went ahead.
	 */
	reconnect: (change: FlowsheetChange) => boolean;
	/**
	 * Asks the player first, naming the Processes the removal takes with it,
	 * then removes the Process at `index` and every Process that then no longer
	 * leads to a Target. Says whether the player went ahead.
	 */
	remove: (index: number) => boolean;
	/** Gives the Process at `index` its own time per Run, or null to follow its Recipe. */
	changeTimePerRun: (index: number, time: Fraction | null) => void;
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

	return {
		expand: (stream, recipe, draws) =>
			edit((bundle) => expandItem(bundle, at, stream, recipe, draws)),
		reconnect: (reconnection) => {
			const { removed } = changeConnections(flowsheet, reconnection);
			if (
				removed.length > 0 &&
				!window.confirm(
					t("design.confirmCutOff", {
						processes: removed.map(processName).join(", "),
					}),
				)
			) {
				return false;
			}
			change(
				(flowsheet) => changeConnections(flowsheet, reconnection).flowsheet,
			);
			return true;
		},
		remove: (index) => {
			const others = processesRemovedWith(flowsheet, index)
				.filter((removed) => removed !== index)
				.map(processName);
			const question = [
				t("design.confirmRemoveProcess", { process: processName(index) }),
				...(others.length > 0
					? [t("design.alsoRemoved", { processes: others.join(", ") })]
					: []),
			].join("\n\n");
			if (!window.confirm(question)) return false;
			edit((bundle) =>
				changeFlowsheet(bundle, at, (flowsheet) =>
					removeProcess(flowsheet, index),
				),
			);
			return true;
		},
		changeTimePerRun: (index, time) =>
			change((flowsheet) => changeTimePerRun(flowsheet, index, time)),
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
	const { streamName, streamAmountText, unitOf } = useItemText(bundle.items);
	/** In rate mode the rate unit, such as "per minute"; null in total mode. */
	const per =
		flowsheet.mode === "rate" ? t(`design.per.${flowsheet.rateUnit}`) : null;

	/**
	 * The Process at `index`, named by its Recipe's Machine and the Streams
	 * its Outputs go into, as two Processes can use the same Recipe: Crafting
	 * Table → Stick 1.
	 */
	const processName = (index: number) => {
		const process = flowsheet.processes[index];
		if (!process) throw new Error(`No Process ${index}`);
		return t("design.processName", {
			machine: recipeAt(bundle, process.recipe).machine,
			streams: outputStreams(flowsheet, index).map(streamName).join(" + "),
		});
	};

	/** `amount`, such as `3 × Stick 1`: in rate mode, per the rate unit. */
	const perUnit = (amount: string) =>
		per ? t("design.amountPer", { amount, per }) : amount;

	/** An amount the Flowsheet uses or makes, in its Stream: in rate mode, per the rate unit. */
	const resultText = (amount: StreamAmount) =>
		perUnit(streamAmountText(amount));

	/** An amount of `item` in its unit, without its name, such as `8` or `250 mB`. */
	const quantityText = (item: ItemId, amount: Fraction) =>
		unitOf(item) === "mB"
			? `${formatAmount(amount)} ${t("units.mB")}`
			: formatAmount(amount);

	/** A Process's Runs: in rate mode, per the rate unit. */
	const runsText = (runs: Fraction) =>
		per
			? t("design.runsPer", { runs: formatAmount(runs), per })
			: t("design.runs", { runs: formatAmount(runs) });

	const machinesText = (machines: Fraction) =>
		t("design.machines", { machines: machines.toString() });

	/**
	 * What came of the Process at `index`: its Runs, marked as fixed when the
	 * player fixed them, and in rate mode its Machines.
	 */
	const processResultTexts = (index: number, result: ProcessResult) => {
		const runs = runsText(result.runs);
		return [
			flowsheet.processes[index]?.fixed
				? t("design.fixed", { amount: runs })
				: runs,
			...(result.machines ? [machinesText(result.machines)] : []),
		];
	};

	return {
		per,
		perUnit,
		processName,
		resultText,
		quantityText,
		processResultTexts,
	};
}

/** The Recipe at `index` in the Bundle. */
export function recipeAt(bundle: Bundle, index: number): Recipe {
	const recipe = bundle.recipes[index];
	if (!recipe) throw new Error(`The Bundle has no Recipe ${index}`);
	return recipe;
}

/**
 * Makes the Input of `input` with a Recipe: its Default Recipe or another
 * Recipe that makes its Item, which a new Process then uses. When some of the
 * Recipe's Ingredients need an Item that already has a Stream, the player
 * first picks the Stream each of them draws from: by default the Item's first
 * Stream, or a new one. Every other Ingredient draws from a new Stream.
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
	const { streams } = flowsheet;
	const chosen = defaultRecipe(bundle, input.item);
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
 * The connections of the Process at `index`, which the player can change:
 * the Streams each Ingredient draws from, which can be several, and the
 * Stream each Output goes into, each another Stream of its Item or a new
 * one. A connection to an Item the Recipe no longer has shows as invalid,
 * and the player can remove it.
 */
export function ProcessConnections({
	bundle,
	flowsheet,
	index,
	onReconnect,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	index: number;
	onReconnect: ResultActions["reconnect"];
}) {
	const process = flowsheet.processes[index];
	if (!process) throw new Error(`No Process ${index}`);
	const recipe = recipeAt(bundle, process.recipe);
	const { items, recipes } = bundle;
	const { streams } = flowsheet;
	const itemsOf = (uses: { item: ItemId }[]) => [
		...new Set(uses.map(({ item }) => item)),
	];
	const own = (connections: Connection[]) =>
		connections.filter((connection) => connection.process === index);
	const invalid = (way: Way) =>
		own(flowsheet[way])
			.filter(({ item }) => !carries(recipe, way, item))
			.map((connection) => ({ way, connection }));

	return (
		<div className="space-y-1">
			{itemsOf(recipe.ingredients).map((item) => (
				<IngredientStreams
					key={item}
					process={index}
					item={item}
					draws={own(flowsheet.draws).filter((draw) => draw.item === item)}
					items={items}
					streams={streams}
					onReconnect={onReconnect}
					onRemove={(draw) =>
						onReconnect((flowsheet) =>
							disconnect(flowsheet, recipes, "draws", draw),
						)
					}
				/>
			))}
			{itemsOf(recipe.outputs).map((item) => (
				<OutputStream
					key={item}
					item={item}
					items={items}
					streams={streams}
					stream={outputStream(flowsheet, index, item)?.stream}
					onChoose={(choice) =>
						onReconnect((flowsheet) =>
							setOutputStream(flowsheet, index, {
								item,
								stream: chosenStream(choice, flowsheet.streams, item),
							}),
						)
					}
				/>
			))}
			{[...invalid("draws"), ...invalid("puts")].map(({ way, connection }) => (
				<InvalidConnection
					key={`${way} ${streamKey(connection)}`}
					way={way}
					connection={connection}
					items={items}
					onRemove={() =>
						onReconnect((flowsheet) =>
							disconnect(flowsheet, recipes, way, connection),
						)
					}
				/>
			))}
		</div>
	);
}

/**
 * The Streams one Ingredient of the Process at `process` draws from: each can
 * be changed to another Stream of its Item or a new one, and removed while
 * there is another. The Ingredient can draw from one more.
 */
function IngredientStreams({
	process,
	item,
	draws,
	items,
	streams,
	onReconnect,
	onRemove,
}: {
	process: number;
	/** The Ingredient's Item. */
	item: ItemId;
	/** Each Stream it draws from, in the order it was connected. */
	draws: Connection[];
	items: Bundle["items"];
	streams: Stream[];
	onReconnect: ResultActions["reconnect"];
	onRemove: (draw: Connection) => void;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName } = useItemText(items);
	const id = useId();
	const name = nameOf(item);
	const drawn = new Set(draws.map(streamKey));
	const others = streamsOfItem(streams, item).filter(
		(stream) => !drawn.has(streamKey(stream)),
	);

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<span>{t("design.ingredientDrawsFrom", { item: name })}</span>
			{draws.map((draw) => (
				<span key={draw.stream} className="flex items-center gap-1">
					<StreamSelect
						id={`${id}-${draw.stream}`}
						label={t("design.ingredientStreamOf", { item: name })}
						item={item}
						items={items}
						streams={streams}
						value={draw.stream}
						onChange={(choice) =>
							onReconnect((flowsheet) =>
								moveDraw(
									flowsheet,
									draw,
									chosenStream(choice, flowsheet.streams, item),
								),
							)
						}
						className={`${fieldClass()} max-w-full`}
					/>
					{draws.length > 1 && (
						<button
							type="button"
							onClick={() => onRemove(draw)}
							aria-label={t("design.stopDrawingFrom", {
								item: name,
								stream: streamName(draw),
							})}
							className={buttonClass}
						>
							{t("design.remove")}
						</button>
					)}
				</span>
			))}
			<select
				value=""
				onChange={({ target }) => {
					const choice = target.value === "new" ? "new" : Number(target.value);
					onReconnect((flowsheet) =>
						addDraw(flowsheet, {
							process,
							item,
							stream: chosenStream(choice, flowsheet.streams, item),
						}),
					);
				}}
				aria-label={t("design.alsoDrawFromOf", { item: name })}
				className={`${fieldClass()} max-w-full`}
			>
				<option value="" disabled>
					{t("design.alsoDrawFrom")}
				</option>
				{others.map((stream) => (
					<option key={stream.stream} value={stream.stream}>
						{streamName(stream)}
					</option>
				))}
				<option value="new">{t("design.newStream")}</option>
			</select>
		</div>
	);
}

/** The Stream of `item` that one Output goes into, which the player can change. */
function OutputStream({
	item,
	items,
	streams,
	stream,
	onChoose,
}: {
	/** The Output's Item. */
	item: ItemId;
	items: Bundle["items"];
	streams: Stream[];
	/** The number of the Stream it goes into, if it goes into one. */
	stream: number | undefined;
	onChoose: (choice: StreamChoice) => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(items);
	const id = useId();

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<label htmlFor={id}>
				{t("design.outputGoesInto", { item: nameOf(item) })}
			</label>
			<StreamSelect
				id={id}
				item={item}
				items={items}
				streams={streams}
				value={stream ?? "new"}
				onChange={onChoose}
				className={`${fieldClass()} max-w-full`}
			/>
		</div>
	);
}

/** A connection to an Item the Recipe no longer has, which carries nothing until the player removes it. */
function InvalidConnection({
	way,
	connection,
	items,
	onRemove,
}: {
	way: Way;
	connection: Connection;
	items: Bundle["items"];
	onRemove: () => void;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName } = useItemText(items);
	const values = {
		item: nameOf(connection.item),
		stream: streamName(connection),
	};

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm text-red-700">
			<span>
				{way === "draws"
					? t("design.invalidDraw", values)
					: t("design.invalidPut", values)}
			</span>
			<button
				type="button"
				onClick={onRemove}
				aria-label={t("design.removeConnectionTo", values)}
				className={buttonClass}
			>
				{t("design.remove")}
			</button>
		</div>
	);
}

/**
 * What the player can do with a Stream that something draws from or a Target
 * takes from: move all of that onto another Stream of its Item at once, and
 * make it with a Recipe, which adds a Process that puts into it, also when one
 * does already. A Stream nothing takes from offers neither: a Process added
 * for it would lead to no Target.
 */
export function StreamActions({
	bundle,
	flowsheet,
	stream,
	actions,
	className = "",
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	stream: Stream;
	actions: ResultActions;
	className?: string;
}) {
	const { t } = useTranslation();
	const { streamName } = useItemText(bundle.items);
	const key = streamKey(stream);
	const others = streamsOfItem(flowsheet.streams, stream.item).filter(
		(other) => streamKey(other) !== key,
	);
	const drawn = [...flowsheet.targets, ...flowsheet.draws].some(
		(use) => streamKey(use) === key,
	);
	if (!drawn) return null;

	return (
		<div className={`space-y-1 ${className}`}>
			{others.length > 0 && (
				<select
					value=""
					onChange={({ target }) =>
						actions.reconnect((flowsheet) =>
							drawFrom(flowsheet, stream, Number(target.value)),
						)
					}
					aria-label={t("design.drawFromOf", { stream: streamName(stream) })}
					className={`${fieldClass()} max-w-full text-sm`}
				>
					<option value="" disabled>
						{t("design.drawFrom")}
					</option>
					{others.map((other) => (
						<option key={other.stream} value={other.stream}>
							{streamName(other)}
						</option>
					))}
				</select>
			)}
			<MakeInput
				bundle={bundle}
				flowsheet={flowsheet}
				input={stream}
				onExpand={actions.expand}
			/>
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

/** Removes a Process, named by `name`, once the player confirms. */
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
			aria-label={t("design.removeProcessOf", { process: name })}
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
	name,
	onChange,
}: {
	process: Process;
	recipe: Recipe;
	/** The Process's name. */
	name: string;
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
					aria-label={t("design.timePerRunOf", { process: name })}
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

/**
 * A Fixed amount the player can set in place of the worked-out one, which
 * shows as the placeholder while nothing is fixed. A change applies as soon
 * as it is valid; an amount that isn't is shown with its problem until the
 * field loses focus, and then goes back to the fixed amount. Emptying the
 * field, or Unfix, unfixes it.
 */
function FixedAmountField({
	label,
	ariaLabel,
	unfixLabel,
	fixed,
	worked,
	whole,
	before,
	after,
	onChange,
}: {
	label: string;
	/** The field's accessible name, which says what it fixes. */
	ariaLabel: string;
	/** The Unfix button's accessible name. */
	unfixLabel: string;
	fixed: Fraction | undefined;
	/** The worked-out amount. */
	worked: Fraction;
	/** Whether the amount must be a whole number. */
	whole: boolean;
	/** What comes between the label and the field, such as what it is an amount of. */
	before?: ReactNode;
	/** What follows the field, such as the unit. */
	after?: ReactNode;
	onChange: (amount: Fraction | null) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const [typed, setTyped] = useState<string | null>(null);
	const problem =
		typed !== null && typed.trim() !== "" && !parseFixedAmount(typed, whole);
	const fieldValue = fixed ? fieldAmount(fixed) : null;

	return (
		<div className="text-sm">
			<div className="flex flex-wrap items-center gap-2">
				<label htmlFor={id} className="font-medium">
					{label}
				</label>
				{before}
				<span className="flex items-center gap-1">
					{fieldValue?.approximate && typed === null && (
						<span>{approximately}</span>
					)}
					<input
						id={id}
						type="number"
						min={0}
						step={whole ? 1 : "any"}
						inputMode={whole ? "numeric" : "decimal"}
						value={typed ?? fieldValue?.text ?? ""}
						placeholder={formatAmount(worked)}
						onChange={(event) => {
							const text = event.target.value;
							setTyped(text);
							if (text.trim() === "") onChange(null);
							else {
								const amount = parseFixedAmount(text, whole);
								if (amount) onChange(amount);
							}
						}}
						onBlur={() => setTyped(null)}
						aria-label={ariaLabel}
						aria-invalid={problem}
						aria-describedby={problem ? `${id}-problem` : undefined}
						className={`${fieldClass(problem)} w-24`}
					/>
					{after}
				</span>
				{fixed && (
					<button
						type="button"
						onClick={() => {
							setTyped(null);
							onChange(null);
						}}
						aria-label={unfixLabel}
						className={buttonClass}
					>
						{t("design.unfix")}
					</button>
				)}
			</div>
			{problem && (
				<p id={`${id}-problem`} className={problemClass}>
					{whole ? t("design.needsWhole") : t("design.needsNumber")}
				</p>
			)}
		</div>
	);
}

/**
 * The Fixed amount of the Process at `index`: its Runs in total mode; in rate
 * mode how much of one of its Outputs it makes per the rate unit, whatever
 * its time per Run. When its Recipe has several Outputs, the player picks
 * which; picking another while it is fixed keeps its Runs.
 */
export function ProcessFixField({
	bundle,
	flowsheet,
	index,
	result,
	onFix,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	index: number;
	result: ProcessResult;
	onFix: ResultActions["fixProcess"];
}) {
	const { t } = useTranslation();
	const { nameOf, unitOf } = useItemText(bundle.items);
	const { per, processName } = useResultText(bundle, flowsheet);
	/** The Output the player picked to fix the rate of, while none is fixed. */
	const [picked, setPicked] = useState<ItemId | null>(null);
	const process = flowsheet.processes[index];
	if (!process) throw new Error(`No Process ${index}`);
	const recipe = recipeAt(bundle, process.recipe);
	const name = processName(index);
	const unfixLabel = t("design.unfixOf", { name });
	const { fixed } = process;

	if (!per) {
		return (
			<FixedAmountField
				label={t("design.fixedRuns")}
				ariaLabel={t("design.fixedRunsOf", { process: name })}
				unfixLabel={unfixLabel}
				fixed={fixed && "runs" in fixed ? fixed.runs : undefined}
				worked={result.runs}
				whole
				onChange={(runs) => onFix(index, runs && { runs })}
			/>
		);
	}

	const outputs = [...new Set(recipe.outputs.map(({ item }) => item))];
	const fixedRate = fixed && "rate" in fixed ? fixed : null;
	const output = fixedRate?.output ?? picked ?? outputs[0];
	if (output === undefined) return null;
	/** How much of `item` the Process makes per the rate unit, as worked out. */
	const rateOf = (item: ItemId) => result.runs.times(madePerRun(recipe, item));

	return (
		<FixedAmountField
			label={t("design.fixedOutput")}
			ariaLabel={t("design.fixedOutputOf", {
				item: nameOf(output),
				process: name,
			})}
			unfixLabel={unfixLabel}
			fixed={fixedRate?.rate}
			worked={rateOf(output)}
			whole={false}
			before={
				outputs.length > 1 ? (
					<select
						value={output}
						onChange={({ target: { value: item } }) => {
							setPicked(item);
							if (fixedRate) onFix(index, { output: item, rate: rateOf(item) });
						}}
						aria-label={t("design.fixedOutputItemOf", { process: name })}
						className={`${fieldClass()} max-w-48`}
					>
						{outputs.map((item) => (
							<option key={item} value={item}>
								{nameOf(item)}
							</option>
						))}
					</select>
				) : (
					<span>{nameOf(output)}</span>
				)
			}
			after={
				<>
					<UnitSuffix unit={unitOf(output)} />
					<span>{per}</span>
				</>
			}
			onChange={(rate) => onFix(index, rate && { output, rate })}
		/>
	);
}

/**
 * The Fixed amount of a Stream: how much it gets from the Processes that put
 * into it, in rate mode per the rate unit. Shows nothing for a Stream that no
 * Process puts into.
 */
export function StreamFixField({
	bundle,
	flowsheet,
	balance,
	onFix,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	balance: StreamBalance;
	onFix: ResultActions["fixStream"];
}) {
	const { t } = useTranslation();
	const { streamName, unitOf } = useItemText(bundle.items);
	const { per } = useResultText(bundle, flowsheet);
	const stream = { item: balance.item, stream: balance.stream };
	if (!isPutInto(flowsheet, stream)) return null;
	const name = streamName(stream);

	return (
		<FixedAmountField
			label={t("design.fixedAmount")}
			ariaLabel={t("design.fixedAmountOf", { stream: name })}
			unfixLabel={t("design.unfixOf", { name })}
			fixed={fixedAmount(flowsheet, stream)}
			worked={balance.made}
			whole={flowsheet.mode === "total"}
			after={
				<>
					<UnitSuffix unit={unitOf(balance.item)} />
					{per && <span>{per}</span>}
				</>
			}
			onChange={(amount) => onFix(stream, amount)}
		/>
	);
}
