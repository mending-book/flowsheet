import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	displayName,
	type Ingredient,
	type Item,
	isAmount,
	isItemId,
	type Output,
	parseAmount,
	parseTimePerRun,
	type Recipe,
} from "../bundle";
import { fieldAmount } from "../format";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";

/** One Ingredient or Output as the player is typing it. */
type Row = { key: number; item: string; amount: string };

type Draft = {
	machine: string;
	ingredients: Row[];
	outputs: Row[];
	/** Empty for a Recipe without a time per Run. */
	timePerRun: string;
};

let nextRowKey = 0;
function row(item = "", amount = "1"): Row {
	return { key: nextRowKey++, item, amount };
}

function draftOf(recipe: Recipe | null): Draft {
	if (!recipe) {
		return {
			machine: "",
			ingredients: [row()],
			outputs: [row()],
			timePerRun: "",
		};
	}
	const rowsOf = (list: (Ingredient | Output)[]) =>
		list.map(({ item, amount }) => row(item, String(amount)));
	return {
		machine: recipe.machine,
		ingredients: rowsOf(recipe.ingredients),
		outputs: rowsOf(recipe.outputs),
		timePerRun: recipe.timePerRun ? fieldAmount(recipe.timePerRun).text : "",
	};
}

function isItemText(text: string): boolean {
	return isItemId(text.trim());
}

function isAmountText(text: string): boolean {
	return isAmount(parseAmount(text));
}

/** Whether `text` is a time per Run, or empty for none. */
function isTimePerRunText(text: string): boolean {
	return text.trim() === "" || parseTimePerRun(text) !== null;
}

/** The Recipe in `draft`, or null while any part of it isn't valid. */
function recipeOf(draft: Draft): Recipe | null {
	const rows = [...draft.ingredients, ...draft.outputs];
	if (!draft.machine.trim()) return null;
	if (!rows.every((row) => isItemText(row.item) && isAmountText(row.amount)))
		return null;
	if (!isTimePerRunText(draft.timePerRun)) return null;
	const timePerRun = parseTimePerRun(draft.timePerRun);
	const parseRows = (rows: Row[]) =>
		rows.map((row) => ({
			item: row.item.trim(),
			amount: parseAmount(row.amount),
		}));
	return {
		machine: draft.machine.trim(),
		ingredients: parseRows(draft.ingredients),
		outputs: parseRows(draft.outputs),
		...(timePerRun ? { timePerRun } : {}),
	};
}

/** A form that adds a Recipe or edits one. Nothing changes until the player saves a valid Recipe. */
export function RecipeEditor({
	recipe,
	items,
	onSave,
	onCancel,
}: {
	/** The Recipe to edit, or null to add a new one. */
	recipe: Recipe | null;
	/** The Bundle's Items, offered as suggestions. */
	items: Item[];
	onSave: (recipe: Recipe) => void;
	onCancel: () => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const [draft, setDraft] = useState(() => draftOf(recipe));
	const [showProblems, setShowProblems] = useState(false);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const saved = recipeOf(draft);
		if (saved) onSave(saved);
		else setShowProblems(true);
	};

	const machineProblem = showProblems && !draft.machine.trim();
	const timeProblem = showProblems && !isTimePerRunText(draft.timePerRun);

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
				<input
					id={`${id}-time`}
					type="number"
					min={0}
					step="any"
					inputMode="decimal"
					value={draft.timePerRun}
					onChange={(event) =>
						setDraft({ ...draft, timePerRun: event.target.value })
					}
					aria-invalid={timeProblem}
					aria-describedby={
						timeProblem
							? `${id}-time-hint ${id}-time-problem`
							: `${id}-time-hint`
					}
					className={`${fieldClass(timeProblem)} mt-1 w-24`}
				/>
				<p id={`${id}-time-hint`} className="mt-1 text-sm text-gray-600">
					{t("recipe.timePerRunHint")}
				</p>
				{timeProblem && (
					<p id={`${id}-time-problem`} className={problemClass}>
						{t("recipe.needsTimePerRun")}
					</p>
				)}
			</div>

			<Rows
				heading={t("recipe.ingredients")}
				add={t("recipe.addIngredient")}
				rows={draft.ingredients}
				onChange={(ingredients) => setDraft({ ...draft, ingredients })}
				suggestions={`${id}-items`}
				showProblems={showProblems}
			/>
			<Rows
				heading={t("recipe.outputs")}
				add={t("recipe.addOutput")}
				rows={draft.outputs}
				onChange={(outputs) => setDraft({ ...draft, outputs })}
				suggestions={`${id}-items`}
				showProblems={showProblems}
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

/** The Ingredients or the Outputs: one or more Items, each with an amount. */
function Rows({
	heading,
	add,
	rows,
	onChange,
	suggestions,
	showProblems,
}: {
	heading: string;
	add: string;
	rows: Row[];
	onChange: (rows: Row[]) => void;
	suggestions: string;
	showProblems: boolean;
}) {
	const { t } = useTranslation();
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
