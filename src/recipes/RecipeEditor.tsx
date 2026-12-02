import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AskBeforeDelete } from "../AskBeforeDelete";
import type { Item, ItemId, Recipe } from "../bundle";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import { useItemText } from "../useItemText";
import { ItemDropdown } from "./ItemDropdown";
import {
	type DraftProblem,
	type IngredientRow,
	leftOut,
	newItemIds,
	type OutputRow,
	type RowItem,
	type RowKind,
	recipeFromDraft,
	rowItems,
	type SavedDraft,
} from "./recipeDraft";

/** A row of the editor, with the key React tells it apart by. */
type Keyed<Row> = Row & { key: number };

type Draft = {
	machine: string;
	ingredients: Keyed<IngredientRow>[];
	outputs: Keyed<OutputRow>[];
};

/** What a new Recipe starts with: the Item it makes, or the Item it uses. */
export type NewRecipeStart = { makes: ItemId } | { uses: ItemId };

let nextRowKey = 0;
function ingredientRow(
	item: RowItem = null,
	amount = "",
): Keyed<IngredientRow> {
	return { key: nextRowKey++, item, amount };
}
function outputRow(
	item: RowItem = null,
	amount = "",
	chance = "",
): Keyed<OutputRow> {
	return { key: nextRowKey++, item, amount, chance };
}

/**
 * The draft of `recipe`, or of a new Recipe that starts as `starts` says:
 * with its Item as an Output or an Ingredient, if given.
 */
function draftOf(
	recipe: Recipe | null,
	starts: NewRecipeStart | undefined,
): Draft {
	if (!recipe) {
		return {
			machine: "",
			ingredients: [
				ingredientRow(starts && "uses" in starts ? { id: starts.uses } : null),
			],
			outputs: [
				outputRow(starts && "makes" in starts ? { id: starts.makes } : null),
			],
		};
	}
	const ingredients = recipe.ingredients.map(({ item, amount }) =>
		ingredientRow({ id: item }, String(amount)),
	);
	return {
		machine: recipe.machine,
		// A row to fill in, which is left out while it names no Item.
		ingredients: ingredients.length > 0 ? ingredients : [ingredientRow()],
		outputs: recipe.outputs.map(({ item, amount, chance }) =>
			outputRow(
				{ id: item },
				String(amount),
				chance === undefined ? "" : String(chance),
			),
		),
	};
}

/**
 * A form that adds a Recipe or edits one. It saves whatever makes sense
 * (`recipeFromDraft`): rows with no Item, an amount of 0, or a chance of 0%
 * are left out, and Items new to the Bundle are added with it. Nothing changes
 * until the player saves. An existing Recipe can be deleted from it, after one
 * warning.
 */
export function RecipeEditor({
	recipe,
	starts,
	items,
	onSave,
	onCancel,
	onDelete,
}: {
	/** The Recipe to edit, or null to add a new one. */
	recipe: Recipe | null;
	/** What a new Recipe starts with, if anything. */
	starts?: NewRecipeStart | undefined;
	/** The Bundle's Items, to choose from. */
	items: Item[];
	onSave: (saved: SavedDraft) => void;
	onCancel: () => void;
	/** Deletes the Recipe being edited. Missing for a new one. */
	onDelete?: (() => void) | undefined;
}) {
	const { t } = useTranslation();
	const id = useId();
	const machineRef = useRef<HTMLInputElement>(null);
	const [draft, setDraft] = useState(() => draftOf(recipe, starts));
	const [showProblems, setShowProblems] = useState(false);
	/** The key of the row whose Item dropdown is open: one at a time. */
	const [openRow, setOpenRow] = useState<number | null>(null);
	const { nameOf } = useItemText(items);

	// Puts the cursor in the Machine field, where a new Recipe starts.
	useEffect(() => machineRef.current?.focus(), []);

	const saved = recipeFromDraft(items, draft);
	const problems = showProblems && "problems" in saved ? saved.problems : [];
	const newItemId = newItemIds(items, rowItems(draft));

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if ("problems" in saved) setShowProblems(true);
		else onSave(saved);
	};

	/** What the player calls the Item of `row`. */
	const rowName = (row: IngredientRow | undefined) =>
		!row?.item
			? ""
			: "id" in row.item
				? nameOf(row.item.id)
				: row.item.newName.trim();

	const problemText = (problem: DraftProblem) => {
		switch (problem.problem) {
			case "machine":
				return t("recipe.needsMachine");
			case "amount":
				return t("recipe.amountProblem", {
					item: rowName(draft[problem.rows][problem.index]),
				});
			case "chance":
				return t("recipe.chanceProblem", {
					item: rowName(draft.outputs[problem.index]),
				});
			case "output":
				return t("recipe.needsOutput");
		}
	};

	const machineProblem = problems.some(({ problem }) => problem === "machine");
	const rowsProps = {
		items,
		newItemId,
		problems,
		openRow,
		onOpenRow: setOpenRow,
	};

	return (
		<form onSubmit={submit} noValidate className="space-y-4">
			<div>
				<label htmlFor={`${id}-machine`} className="block text-sm font-medium">
					{t("recipe.machine")}
				</label>
				<input
					ref={machineRef}
					id={`${id}-machine`}
					value={draft.machine}
					onChange={(event) =>
						setDraft({ ...draft, machine: event.target.value })
					}
					placeholder={t("recipe.machineExample")}
					aria-invalid={machineProblem}
					className={`${fieldClass(machineProblem)} mt-1 w-full`}
				/>
			</div>

			<Rows
				which="ingredients"
				heading={t("recipe.ingredients")}
				add={t("recipe.addIngredient")}
				rows={draft.ingredients}
				newRow={() => ingredientRow()}
				onChange={(ingredients) => setDraft({ ...draft, ingredients })}
				{...rowsProps}
			/>
			<Rows
				which="outputs"
				heading={t("recipe.outputs")}
				add={t("recipe.addOutput")}
				rows={draft.outputs}
				newRow={() => outputRow()}
				onChange={(outputs) => setDraft({ ...draft, outputs })}
				{...rowsProps}
			/>

			{problems.length > 0 && (
				<ul aria-live="polite" className="space-y-1">
					{problems.map((problem) => (
						<li key={problemKey(problem)} className={problemClass}>
							{problemText(problem)}
						</li>
					))}
				</ul>
			)}

			<div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
				{onDelete && (
					<AskBeforeDelete
						label={t("recipes.deleteRecipe")}
						question={t("recipes.deleteQuestion")}
						consequence={t("recipes.deleteConsequence")}
						onDelete={onDelete}
					/>
				)}
				<span className="flex-1" />
				<button type="button" onClick={onCancel} className={buttonClass}>
					{t("recipe.cancel")}
				</button>
				<button type="submit" className={primaryButtonClass}>
					{t("recipe.save")}
				</button>
			</div>
		</form>
	);
}

function problemKey(problem: DraftProblem): string {
	return [
		problem.problem,
		"rows" in problem ? problem.rows : "",
		"index" in problem ? problem.index : "",
	].join(" ");
}

/**
 * The Ingredients or the Outputs: Items, each with an amount in its unit, and
 * for an Output its chance. A row that will be left out says why.
 */
function Rows<Row extends Keyed<IngredientRow | OutputRow>>({
	which,
	heading,
	add,
	rows,
	newRow,
	onChange,
	items,
	newItemId,
	problems,
	openRow,
	onOpenRow,
}: {
	which: RowKind;
	heading: string;
	add: string;
	rows: Row[];
	newRow: () => Row;
	onChange: (rows: Row[]) => void;
	items: Item[];
	newItemId: (name: string) => ItemId;
	problems: DraftProblem[];
	openRow: number | null;
	onOpenRow: (key: number | null) => void;
}) {
	const { t } = useTranslation();
	const { unitOf } = useItemText(items);
	/** Changes the row `key`. Only an Output row has a chance to change. */
	const update = (key: number, change: Partial<OutputRow>) =>
		onChange(
			rows.map((row) =>
				row.key === key ? ({ ...row, ...change } as Row) : row,
			),
		);
	const has = (problem: "amount" | "chance", index: number) =>
		problems.some(
			(shown) =>
				shown.problem === problem &&
				shown.index === index &&
				(shown.problem === "chance" || shown.rows === which),
		);

	return (
		<fieldset>
			<legend className="text-sm font-medium">{heading}</legend>
			<ul className="mt-1 space-y-2">
				{rows.map((row, index) => {
					const amountProblem = has("amount", index);
					const chanceProblem = has("chance", index);
					const why = leftOut(row);
					return (
						<li key={row.key}>
							<div className="flex flex-wrap items-center gap-2">
								<ItemDropdown
									item={row.item}
									items={items}
									newItemId={newItemId}
									open={openRow === row.key}
									onOpenChange={(open) => onOpenRow(open ? row.key : null)}
									onChoose={(item) => update(row.key, { item })}
								/>
								<span className="flex items-center gap-1">
									<input
										inputMode="numeric"
										value={row.amount}
										onChange={(event) =>
											update(row.key, {
												amount: event.target.value,
											})
										}
										placeholder="1"
										aria-label={t("recipe.amount")}
										aria-invalid={amountProblem}
										className={`${fieldClass(amountProblem)} w-18`}
									/>
									<UnitSuffix
										unit={
											row.item && "id" in row.item
												? unitOf(row.item.id)
												: "pieces"
										}
									/>
								</span>
								{"chance" in row && (
									<label className="flex items-center gap-1 text-sm">
										{t("recipe.chance")}
										<input
											inputMode="decimal"
											value={row.chance}
											onChange={(event) =>
												update(row.key, {
													chance: event.target.value,
												})
											}
											placeholder="100"
											aria-label={t("recipe.chancePercent")}
											aria-invalid={chanceProblem}
											className={`${fieldClass(chanceProblem)} w-20`}
										/>
										<span className="text-muted">{t("recipe.percent")}</span>
									</label>
								)}
								<button
									type="button"
									onClick={() =>
										onChange(rows.filter((other) => other.key !== row.key))
									}
									className={buttonClass}
								>
									{t("recipe.remove")}
								</button>
							</div>
							{why === "amount" && (
								<p className="mt-1 text-sm text-muted">
									{t("recipe.leftOutAmount")}
								</p>
							)}
							{why === "chance" && (
								<p className="mt-1 text-sm text-muted">
									{t("recipe.leftOutChance")}
								</p>
							)}
						</li>
					);
				})}
			</ul>
			<button
				type="button"
				onClick={() => onChange([...rows, newRow()])}
				className={`${buttonClass} mt-2`}
			>
				{add}
			</button>
		</fieldset>
	);
}
