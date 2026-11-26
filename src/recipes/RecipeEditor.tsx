import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	displayName,
	type Ingredient,
	type Item,
	isAmount,
	isChance,
	isItemId,
	type Output,
	parseAmount,
	parseChance,
	parseTimePerRun,
	type Recipe,
} from "../bundle";
import { fieldAmount } from "../format";
import { Fraction } from "../fraction";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import { useItemText } from "../useItemText";

/**
 * One Ingredient or Output as the player is typing it. `chance` is the
 * percentage of a Chance Output, and null for any other row.
 */
type Row = { key: number; item: string; amount: string; chance: string | null };

type Draft = {
	machine: string;
	ingredients: Row[];
	outputs: Row[];
	/** Empty for a Recipe without a time per Run, or while its Runs are instant. */
	timePerRun: string;
	/** Whether the Recipe's Runs are instant, taking no time. */
	instant: boolean;
};

let nextRowKey = 0;
function row(item = "", amount = "1", chance: string | null = null): Row {
	return { key: nextRowKey++, item, amount, chance };
}

function draftOf(recipe: Recipe | null): Draft {
	if (!recipe) {
		return {
			machine: "",
			ingredients: [row()],
			outputs: [row()],
			timePerRun: "",
			instant: false,
		};
	}
	return {
		machine: recipe.machine,
		ingredients: recipe.ingredients.map(({ item, amount }) =>
			row(item, String(amount)),
		),
		outputs: recipe.outputs.map(({ item, amount, chance }) =>
			row(item, String(amount), chance === undefined ? null : String(chance)),
		),
		timePerRun: recipe.timePerRun?.isPositive()
			? fieldAmount(recipe.timePerRun).text
			: "",
		instant: recipe.timePerRun?.isZero() ?? false,
	};
}

function isItemText(text: string): boolean {
	return isItemId(text.trim());
}

function isAmountText(text: string): boolean {
	return isAmount(parseAmount(text));
}

function isChanceText(text: string | null): boolean {
	return text === null || isChance(parseChance(text));
}

/** Whether `text` is a time per Run, or empty for none. */
function isTimePerRunText(text: string): boolean {
	return text.trim() === "" || parseTimePerRun(text) !== null;
}

/** The time per Run in `draft`: instant, a number of seconds, or null for none. */
function timeOf(draft: Draft): Fraction | null {
	return draft.instant ? Fraction.zero : parseTimePerRun(draft.timePerRun);
}

/**
 * The Recipe in `draft`, or null while any part of it isn't valid. It must
 * have a time per Run when it `needsTime`.
 */
function recipeOf(draft: Draft, needsTime: boolean): Recipe | null {
	const rows = [...draft.ingredients, ...draft.outputs];
	if (!draft.machine.trim()) return null;
	if (
		!rows.every(
			(row) =>
				isItemText(row.item) &&
				isAmountText(row.amount) &&
				isChanceText(row.chance),
		)
	)
		return null;
	if (!draft.instant && !isTimePerRunText(draft.timePerRun)) return null;
	const timePerRun = timeOf(draft);
	if (needsTime && !timePerRun) return null;
	/** An Ingredient, or an Output without its chance. */
	const itemAmountOf = (row: Row): Ingredient => ({
		item: row.item.trim(),
		amount: parseAmount(row.amount),
	});
	const outputOf = (row: Row): Output =>
		row.chance === null
			? itemAmountOf(row)
			: { ...itemAmountOf(row), chance: parseChance(row.chance) };
	return {
		machine: draft.machine.trim(),
		ingredients: draft.ingredients.map(itemAmountOf),
		outputs: draft.outputs.map(outputOf),
		...(timePerRun ? { timePerRun } : {}),
	};
}

/** A form that adds a Recipe or edits one. Nothing changes until the player saves a valid Recipe. */
export function RecipeEditor({
	recipe,
	items,
	neededBy,
	onSave,
	onCancel,
}: {
	/** The Recipe to edit, or null to add a new one. */
	recipe: Recipe | null;
	/** The Bundle's Items, offered as suggestions. */
	items: Item[];
	/**
	 * The names of the Flowsheets in rate mode that use the Recipe, which need
	 * it to have a time per Run.
	 */
	neededBy: string[];
	onSave: (recipe: Recipe) => void;
	onCancel: () => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const [draft, setDraft] = useState(() => draftOf(recipe));
	const [showProblems, setShowProblems] = useState(false);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const saved = recipeOf(draft, neededBy.length > 0);
		if (saved) onSave(saved);
		else setShowProblems(true);
	};

	const machineProblem = showProblems && !draft.machine.trim();
	const timeProblem =
		showProblems && !draft.instant && !isTimePerRunText(draft.timePerRun);
	/** Whether the time per Run is missing, which a Flowsheet in rate mode needs. */
	const timeNeeded =
		showProblems && neededBy.length > 0 && !timeProblem && !timeOf(draft);
	const timeInvalid = timeProblem || timeNeeded;

	return (
		<form
			onSubmit={submit}
			noValidate
			className="space-y-4 rounded-lg border border-blue-300 bg-blue-50/40 p-4"
		>
			<div>
				<label htmlFor={`${id}-machine`} className="block text-sm font-medium">
					{t("recipe.machine")}
				</label>
				<input
					id={`${id}-machine`}
					value={draft.machine}
					onChange={(event) =>
						setDraft({ ...draft, machine: event.target.value })
					}
					placeholder={t("recipe.machineExample")}
					aria-invalid={machineProblem}
					aria-describedby={
						machineProblem ? `${id}-machine-problem` : undefined
					}
					className={`${fieldClass(machineProblem)} mt-1 w-full max-w-sm`}
				/>
				{machineProblem && (
					<p id={`${id}-machine-problem`} className={problemClass}>
						{t("recipe.needsMachine")}
					</p>
				)}
			</div>

			<div>
				<label htmlFor={`${id}-time`} className="block text-sm font-medium">
					{t("recipe.timePerRun")}
				</label>
				<div className="mt-1 flex items-center gap-3">
					<input
						id={`${id}-time`}
						type="number"
						min={0}
						step="any"
						inputMode="decimal"
						value={draft.instant ? "" : draft.timePerRun}
						disabled={draft.instant}
						onChange={(event) =>
							setDraft({ ...draft, timePerRun: event.target.value })
						}
						aria-invalid={timeInvalid}
						aria-describedby={
							timeInvalid
								? `${id}-time-hint ${id}-time-problem`
								: `${id}-time-hint`
						}
						className={`${fieldClass(timeInvalid)} w-24`}
					/>
					<label className="flex items-center gap-1 text-sm">
						<input
							type="checkbox"
							checked={draft.instant}
							onChange={(event) =>
								setDraft({ ...draft, instant: event.target.checked })
							}
						/>
						{t("recipe.instant")}
					</label>
				</div>
				<p id={`${id}-time-hint`} className="mt-1 text-sm text-gray-600">
					{t("recipe.timePerRunHint")}
				</p>
				{timeInvalid && (
					<p id={`${id}-time-problem`} className={problemClass}>
						{timeProblem
							? t("recipe.needsTimePerRun")
							: t("recipe.neededByRate", { flowsheets: neededBy.join(", ") })}
					</p>
				)}
			</div>

			<Rows
				heading={t("recipe.ingredients")}
				add={t("recipe.addIngredient")}
				rows={draft.ingredients}
				onChange={(ingredients) => setDraft({ ...draft, ingredients })}
				items={items}
				suggestions={`${id}-items`}
				showProblems={showProblems}
			/>
			<Rows
				heading={t("recipe.outputs")}
				add={t("recipe.addOutput")}
				rows={draft.outputs}
				onChange={(outputs) => setDraft({ ...draft, outputs })}
				items={items}
				suggestions={`${id}-items`}
				showProblems={showProblems}
				chances
			/>

			<datalist id={`${id}-items`}>
				{items.map((item) => (
					<option key={item.id} value={item.id}>
						{displayName(item)}
					</option>
				))}
			</datalist>

			<div className="flex gap-2">
				<button type="submit" className={primaryButtonClass}>
					{t("recipe.save")}
				</button>
				<button type="button" onClick={onCancel} className={buttonClass}>
					{t("recipe.cancel")}
				</button>
			</div>
		</form>
	);
}

/**
 * The Ingredients or the Outputs: one or more Items, each with an amount in
 * its unit. With `chances`, each row can be marked as a Chance Output.
 */
function Rows({
	heading,
	add,
	rows,
	onChange,
	items,
	suggestions,
	showProblems,
	chances = false,
}: {
	heading: string;
	add: string;
	rows: Row[];
	onChange: (rows: Row[]) => void;
	items: Item[];
	suggestions: string;
	showProblems: boolean;
	chances?: boolean;
}) {
	const { t } = useTranslation();
	const { unitOf } = useItemText(items);
	const update = (key: number, change: Partial<Row>) =>
		onChange(
			rows.map((row) => (row.key === key ? { ...row, ...change } : row)),
		);

	return (
		<fieldset>
			<legend className="text-sm font-medium">{heading}</legend>
			<ul className="mt-1 space-y-2">
				{rows.map((row) => {
					const itemProblem = showProblems && !isItemText(row.item);
					const amountProblem = showProblems && !isAmountText(row.amount);
					const chanceProblem = showProblems && !isChanceText(row.chance);
					return (
						<li key={row.key}>
							<div className="flex flex-wrap items-center gap-2">
								<input
									value={row.item}
									onChange={(event) =>
										update(row.key, { item: event.target.value })
									}
									list={suggestions}
									placeholder={t("recipe.itemExample")}
									aria-label={t("recipe.item")}
									aria-invalid={itemProblem}
									autoCapitalize="none"
									autoCorrect="off"
									spellCheck={false}
									className={`${fieldClass(itemProblem)} w-64 font-mono`}
								/>
								<span className="flex items-center gap-1">
									<input
										type="number"
										min={1}
										step={1}
										inputMode="numeric"
										value={row.amount}
										onChange={(event) =>
											update(row.key, { amount: event.target.value })
										}
										aria-label={t("recipe.amount")}
										aria-invalid={amountProblem}
										className={`${fieldClass(amountProblem)} w-24`}
									/>
									<UnitSuffix unit={unitOf(row.item.trim())} />
								</span>
								{chances && (
									<ChanceField
										chance={row.chance}
										onChange={(chance) => update(row.key, { chance })}
										problem={chanceProblem}
									/>
								)}
								<button
									type="button"
									onClick={() =>
										onChange(rows.filter((other) => other.key !== row.key))
									}
									disabled={rows.length === 1}
									className={buttonClass}
								>
									{t("recipe.remove")}
								</button>
							</div>
							{itemProblem && (
								<p className={problemClass}>{t("recipe.needsItem")}</p>
							)}
							{amountProblem && (
								<p className={problemClass}>{t("recipe.needsAmount")}</p>
							)}
							{chanceProblem && (
								<p className={problemClass}>{t("recipe.needsChance")}</p>
							)}
						</li>
					);
				})}
			</ul>
			<button
				type="button"
				onClick={() => onChange([...rows, row()])}
				className={`${buttonClass} mt-2`}
			>
				{add}
			</button>
		</fieldset>
	);
}

/**
 * Marks an Output as a Chance Output, and takes its percentage once it is
 * one. The percentage is null while the Output isn't a Chance Output.
 */
function ChanceField({
	chance,
	onChange,
	problem,
}: {
	chance: string | null;
	onChange: (chance: string | null) => void;
	problem: boolean;
}) {
	const { t } = useTranslation();

	return (
		<span className="flex items-center gap-2">
			<label className="flex items-center gap-1 text-sm">
				<input
					type="checkbox"
					checked={chance !== null}
					onChange={(event) => onChange(event.target.checked ? "" : null)}
				/>
				{t("recipe.chance")}
			</label>
			{chance !== null && (
				<span className="flex items-center gap-1">
					<input
						type="number"
						min={0}
						max={100}
						step="any"
						inputMode="decimal"
						value={chance}
						onChange={(event) => onChange(event.target.value)}
						aria-label={t("recipe.chancePercent")}
						aria-invalid={problem}
						className={`${fieldClass(problem)} w-20`}
					/>
					<span className="text-sm text-gray-600">{t("recipe.percent")}</span>
				</span>
			)}
		</span>
	);
}
