import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { displayName, type Item, type Recipe } from "../bundle";
import { button, primaryButton } from "./styles";

/** One Ingredient or Output as the player is typing it. */
type Row = { key: number; item: string; amount: string };

type Draft = { machine: string; ingredients: Row[]; outputs: Row[] };

/** A Minecraft ID: `namespace:path`, in lowercase. */
const minecraftId = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

let nextRowKey = 0;
function row(item = "", amount = "1"): Row {
	return { key: nextRowKey++, item, amount };
}

function draftOf(recipe: Recipe | null): Draft {
	if (!recipe) return { machine: "", ingredients: [row()], outputs: [row()] };
	const rows = (amounts: Recipe["ingredients"]) =>
		amounts.map(({ item, amount }) => row(item, String(amount)));
	return {
		machine: recipe.machine,
		ingredients: rows(recipe.ingredients),
		outputs: rows(recipe.outputs),
	};
}

function isItem(text: string): boolean {
	return minecraftId.test(text.trim());
}

function isAmount(text: string): boolean {
	return (
		/^\d+$/.test(text.trim()) &&
		Number.isSafeInteger(Number(text)) &&
		Number(text) > 0
	);
}

/** The Recipe in `draft`, or null while any part of it isn't valid. */
function recipeOf(draft: Draft): Recipe | null {
	const rows = [...draft.ingredients, ...draft.outputs];
	if (!draft.machine.trim()) return null;
	if (!rows.every((row) => isItem(row.item) && isAmount(row.amount)))
		return null;
	const amounts = (rows: Row[]) =>
		rows.map((row) => ({ item: row.item.trim(), amount: Number(row.amount) }));
	return {
		machine: draft.machine.trim(),
		ingredients: amounts(draft.ingredients),
		outputs: amounts(draft.outputs),
	};
}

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
					className={field(machineProblem, "mt-1 w-full max-w-sm")}
				/>
				{machineProblem && (
					<p id={`${id}-machine-problem`} className="mt-1 text-sm text-red-700">
						{t("recipe.needsMachine")}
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
				<button type="submit" className={primaryButton}>
					{t("recipe.save")}
				</button>
				<button type="button" onClick={onCancel} className={button}>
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
					const itemProblem = showProblems && !isItem(row.item);
					const amountProblem = showProblems && !isAmount(row.amount);
					return (
						<li key={row.key}>
							<div className="flex flex-wrap items-center gap-2">
								<input
									value={row.item}
									onChange={(event) =>
										update(row.key, { item: event.target.value })
									}
									list={suggestions}
									placeholder="minecraft:iron_ingot"
									aria-label={t("recipe.item")}
									aria-invalid={itemProblem}
									autoCapitalize="none"
									autoCorrect="off"
									spellCheck={false}
									className={field(itemProblem, "w-64 font-mono")}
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
									className={field(amountProblem, "w-24")}
								/>
								<button
									type="button"
									onClick={() =>
										onChange(rows.filter((other) => other.key !== row.key))
									}
									disabled={rows.length === 1}
									className={button}
								>
									{t("recipe.remove")}
								</button>
							</div>
							{itemProblem && (
								<p className="mt-1 text-sm text-red-700">
									{t("recipe.needsItem")}
								</p>
							)}
							{amountProblem && (
								<p className="mt-1 text-sm text-red-700">
									{t("recipe.needsAmount")}
								</p>
							)}
						</li>
					);
				})}
			</ul>
			<button
				type="button"
				onClick={() => onChange([...rows, row()])}
				className={`${button} mt-2`}
			>
				{add}
			</button>
		</fieldset>
	);
}

function field(problem: boolean, layout: string): string {
	const border = problem ? "border-red-600" : "border-gray-300";
	return `rounded border ${border} bg-white px-2 py-1 ${layout}`;
}
