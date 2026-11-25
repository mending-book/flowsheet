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
	type ItemId,
	isFilled,
	leaveByproduct,
	type Process,
	parseTimePerRun,
	processesRemovedWith,
	type Recipe,
	recipesMaking,
	removeProcess,
	sendByproduct,
} from "../bundle";
import { fieldAmount, formatAmount } from "../format";
import type { Fraction } from "../fraction";
import type { ProcessProblem } from "../solver/solve";
import { buttonClass, fieldClass, problemClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";

/*
 * What the Design screen shows and offers for the open Flowsheet's results,
 * the same in the lists and in the graph.
 */

/** Where a Byproduct goes: into the Stream of its Item, or left as a Leftover. */
export type Destination = "stream" | "leftover";

/** What the player can do with the open Flowsheet's results. */
export interface ResultActions {
	/** Expands an Input's Item into a Process with the Recipe at index `recipe`. */
	expand: (item: ItemId, recipe: number) => void;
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
		expand: (item, recipe) =>
			edit((bundle) => expandItem(bundle, at, item, recipe)),
		chooseByproduct: (process, item, destination) =>
			change((flowsheet) =>
				destination === "stream"
					? sendByproduct(flowsheet, process, item)
					: leaveByproduct(flowsheet, process, item),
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
	const { nameOf, amountText } = useItemText(bundle.items);
	/** In rate mode the rate unit, such as "per minute"; null in total mode. */
	const per =
		flowsheet.mode === "rate" ? t(`design.per.${flowsheet.rateUnit}`) : null;

	/** The Process at `index`, named by the Item it was added for. */
	const processName = (index: number) => {
		const process = flowsheet.processes[index];
		if (!process) throw new Error(`No Process ${index}`);
		return nameOf(process.item);
	};

	/** An amount of an Item the Flowsheet uses or makes: in rate mode, per the rate unit. */
	const resultText = (amount: Fraction, item: ItemId) =>
		per
			? t("design.amountPer", { amount: amountText(amount, item), per })
			: amountText(amount, item);

	/** A Process's Runs: in rate mode, per the rate unit. */
	const runsText = (runs: Fraction) =>
		per
			? t("design.runsPer", { runs: formatAmount(runs), per })
			: t("design.runs", { runs: formatAmount(runs) });

	const machinesText = (machines: Fraction) =>
		t("design.machines", { machines: machines.toString() });

	/** Why the Process added for `item` is left out of the results. */
	const problemText = (problem: ProcessProblem, item: ItemId): string => {
		switch (problem.kind) {
			case "interdependent":
				return t("design.interdependent", {
					processes: problem.processes.map(processName).join(", "),
				});
			case "loop": {
				// The last Item flows back into the first, so the first is named again.
				const names = problem.items.map(nameOf);
				return t("design.loop", { loop: [...names, names[0]].join(" → ") });
			}
			case "noLongerMakes":
				return t("design.noLongerMakes", { item: nameOf(item) });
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
 * Expands the Input of `item` into a Process. Shows nothing when no Recipe
 * makes it, or when a Process left out of the results still fills its
 * Stream: the player fixes or removes that Process instead of adding another.
 */
export function MakeInput({
	bundle,
	flowsheet,
	item,
	onExpand,
	className = "",
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	item: ItemId;
	onExpand: ResultActions["expand"];
	className?: string;
}) {
	const { nameOf, recipeText } = useItemText(bundle.items);
	const chosen = isFilled(flowsheet, item)
		? undefined
		: defaultRecipe(bundle, item);
	if (chosen === undefined) return null;
	const choice = (index: number) => ({
		index,
		text: recipeText(recipeAt(bundle, index)),
	});

	return (
		<MakeWith
			itemName={nameOf(item)}
			recipe={choice(chosen)}
			others={recipesMaking(bundle, item)
				.filter((index) => index !== chosen)
				.map(choice)}
			onMake={(recipe) => onExpand(item, recipe)}
			className={className}
		/>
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
	className,
}: {
	itemName: string;
	recipe: RecipeChoice;
	others: RecipeChoice[];
	onMake: (recipe: number) => void;
	className: string;
}) {
	const { t } = useTranslation();
	const id = useId();
	const several = others.length > 0;

	return (
		<div className={`space-y-1 ${className}`}>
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
	process,
	index,
	onChoose,
}: {
	bundle: Bundle;
	process: Process;
	index: number;
	onChoose: ResultActions["chooseByproduct"];
}) {
	const { nameOf } = useItemText(bundle.items);
	return byproductsOf(process, recipeAt(bundle, process.recipe)).map((item) => (
		<ByproductChoice
			key={item}
			name={nameOf(item)}
			destination={
				process.sentByproducts?.includes(item) ? "stream" : "leftover"
			}
			onChoose={(destination) => onChoose(index, item, destination)}
		/>
	));
}

/** Where one Byproduct of a Process goes, which the player can change. */
function ByproductChoice({
	name,
	destination,
	onChoose,
}: {
	/** The Byproduct's Item, as the player sees it. */
	name: string;
	destination: Destination;
	onChoose: (destination: Destination) => void;
}) {
	const { t } = useTranslation();
	const id = useId();

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<label htmlFor={id}>{t("design.byproductOf", { item: name })}</label>
			<select
				id={id}
				value={destination}
				// The options' values are the two Destinations.
				onChange={(event) => onChoose(event.target.value as Destination)}
				className={`${fieldClass()} max-w-full`}
			>
				<option value="leftover">{t("design.leaveAsLeftover")}</option>
				<option value="stream">
					{t("design.sendIntoStream", { item: name })}
				</option>
			</select>
		</div>
	);
}

/** Removes a Process, named by the Item it was added for, once the player confirms. */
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
	/** The name of the Item the Process was added for. */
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
