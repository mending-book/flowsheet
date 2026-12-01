import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addItem,
	addRecipe,
	type Bundle,
	changeItemId,
	choosableOutputs,
	deleteItem,
	deleteRecipe,
	flowsheetsUsing,
	type Item,
	type ItemId,
	itemsInUse,
	nameAndId,
	type Recipe,
	renameItem,
	replaceRecipe,
	setDefaultRecipe,
	setItemUnit,
} from "../bundle";
import { buttonClass, primaryButtonClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useFlowsheetNames } from "../useFlowsheetNames";
import { useItemText } from "../useItemText";
import { ItemList } from "./ItemList";
import { RecipeEditor } from "./RecipeEditor";
import type { SavedDraft } from "./recipeDraft";

/**
 * Where the Recipe editor is open: on the Recipe at an index, on a new one
 * (that makes an Item, if given), or nowhere.
 */
type Editing = number | { makes?: ItemId } | null;

/** The Recipe screen: the Bundle's Recipes and its Items, to add, edit, and delete. */
export function RecipeScreen({ bundle, edit }: { bundle: Bundle; edit: Edit }) {
	const { t } = useTranslation();
	const [editing, setEditing] = useState<Editing>(null);
	const { flowsheetName } = useFlowsheetNames();
	/** The Recipe whose card asks which Item to make it the Default Recipe for. */
	const [choosingDefault, setChoosingDefault] = useState<number | null>(null);
	/** What the last save says it did besides saving the Recipe, such as adding new Items. */
	const [notice, setNotice] = useState<string | null>(null);
	/** The new Recipe the editor is open on, if it is. */
	const adding =
		editing !== null && typeof editing === "object" ? editing : null;

	const startEditing = (at: Editing) => {
		setEditing(at);
		setNotice(null);
		setChoosingDefault(null);
	};

	const setDefault = (index: number, item: ItemId) => {
		edit((bundle) => setDefaultRecipe(bundle, item, index));
		setChoosingDefault(null);
	};

	const save = ({ recipe, newItems }: SavedDraft) => {
		const at = editing;
		if (at === null) return;
		edit((bundle) => {
			const withItems = newItems.reduce(addItem, bundle);
			return typeof at === "number"
				? replaceRecipe(withItems, at, recipe)
				: addRecipe(withItems, recipe);
		});
		setEditing(null);
		setNotice(
			newItems.length > 0
				? t("recipe.addedItems", {
						count: newItems.length,
						items: newItems.map(nameAndId),
					})
				: null,
		);
	};

	const remove = (index: number, recipe: Recipe) => {
		if (
			window.confirm(t("recipes.confirmDelete", { machine: recipe.machine }))
		) {
			edit((bundle) => deleteRecipe(bundle, index));
			// The Recipes after it move up, so a card asking which Item would ask about another Recipe.
			setChoosingDefault(null);
		}
	};

	const editor = (recipe: Recipe | null, makes?: ItemId) => (
		<RecipeEditor
			recipe={recipe}
			makes={makes}
			items={bundle.items}
			onSave={save}
			onCancel={() => setEditing(null)}
		/>
	);

	return (
		<div className="space-y-8">
			<section aria-labelledby="recipes-heading" className="space-y-3">
				<h2 id="recipes-heading" className="text-xl font-semibold">
					{t("recipes.heading")}
				</h2>
				{bundle.recipes.length === 0 && editing === null && (
					<p className="text-gray-600">{t("recipes.empty")}</p>
				)}
				<ul className="space-y-3">
					{bundle.recipes.map((recipe, index) => (
						// Recipes have no ID yet, and a card keeps no state of its own.
						// Editing a card disables deleting, so indexes don't shift under the editor.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<li key={index}>
							{editing === index ? (
								editor(recipe)
							) : (
								<RecipeCard
									recipe={recipe}
									items={bundle.items}
									disabled={editing !== null}
									usedBy={flowsheetsUsing(bundle, index).map((flowsheetIndex) =>
										flowsheetName(bundle, flowsheetIndex),
									)}
									{...choosableOutputs(bundle, index)}
									choosingDefault={choosingDefault === index}
									onEdit={() => startEditing(index)}
									onDelete={() => remove(index, recipe)}
									onChooseDefault={(choosing) =>
										setChoosingDefault(choosing ? index : null)
									}
									onSetDefault={(item) => setDefault(index, item)}
								/>
							)}
						</li>
					))}
				</ul>
				{notice && (
					<p role="status" className="text-sm text-green-800">
						{notice}
					</p>
				)}
				{adding ? (
					editor(null, adding.makes)
				) : (
					<button
						type="button"
						onClick={() => startEditing({})}
						disabled={editing !== null}
						className={primaryButtonClass}
					>
						{t("recipes.add")}
					</button>
				)}
			</section>

			<ItemList
				items={bundle.items}
				used={itemsInUse(bundle)}
				onAdd={(item) => edit((bundle) => addItem(bundle, item))}
				onNewRecipe={(makes) => startEditing({ makes })}
				newRecipeDisabled={editing !== null}
				onChangeId={(from, to) =>
					edit((bundle) => changeItemId(bundle, from, to))
				}
				onRename={(id, name) => edit((bundle) => renameItem(bundle, id, name))}
				onSetUnit={(id, unit) =>
					edit((bundle) => setItemUnit(bundle, id, unit))
				}
				onDelete={(id) => edit((bundle) => deleteItem(bundle, id))}
			/>
		</div>
	);
}

function RecipeCard({
	recipe,
	items,
	disabled,
	usedBy,
	defaultFor,
	notDefaultFor,
	choosingDefault,
	onEdit,
	onDelete,
	onChooseDefault,
	onSetDefault,
}: {
	recipe: Recipe;
	items: Item[];
	disabled: boolean;
	/** The names of the Flowsheets that use the Recipe, which keep it from being deleted. */
	usedBy: string[];
	/** The Output Items, each made by more than one Recipe, that this Recipe is the Default Recipe for. */
	defaultFor: ItemId[];
	/** The Output Items, each made by more than one Recipe, that this Recipe could be the Default Recipe for. */
	notDefaultFor: ItemId[];
	/** Whether the card asks which of `notDefaultFor` to make it the Default Recipe for. */
	choosingDefault: boolean;
	onEdit: () => void;
	onDelete: () => void;
	onChooseDefault: (choosing: boolean) => void;
	onSetDefault: (item: ItemId) => void;
}) {
	const { t } = useTranslation();
	const inUseId = useId();
	const inUse = usedBy.length > 0;
	const { nameOf, nameAndIdOf, amountText, outputText } = useItemText(items);

	/** Whether the player picks which Item to make the Recipe the Default Recipe for. */
	const picksItem = notDefaultFor.length > 1;
	/** Sets the Recipe as default at once when there is one Item to set it for, and asks which Item otherwise. */
	const setAsDefault = () => {
		const [only] = notDefaultFor;
		if (picksItem) onChooseDefault(!choosingDefault);
		else if (only !== undefined) onSetDefault(only);
	};

	const list = (label: string, entries: { item: ItemId; text: string }[]) => (
		<ul aria-label={label} className="space-y-0.5">
			{entries.map(({ item, text }, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a Recipe can list the same Item twice, and these rows keep no state.
				<li key={i} title={item}>
					{text}
				</li>
			))}
		</ul>
	);

	return (
		<article className="rounded-lg border border-gray-300 p-4">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div className="flex flex-wrap items-baseline gap-x-2">
					<h3 className="font-semibold">{recipe.machine}</h3>
				</div>
				<div className="flex flex-wrap gap-2">
					{notDefaultFor.length > 0 && (
						<button
							type="button"
							onClick={setAsDefault}
							disabled={disabled}
							aria-expanded={picksItem ? choosingDefault : undefined}
							className={buttonClass}
						>
							{t("recipes.setAsDefault")}
						</button>
					)}
					<button
						type="button"
						onClick={onEdit}
						disabled={disabled}
						className={buttonClass}
					>
						{t("recipes.edit")}
					</button>
					<button
						type="button"
						onClick={onDelete}
						disabled={disabled || inUse}
						aria-describedby={inUse ? inUseId : undefined}
						className={buttonClass}
					>
						{t("recipes.delete")}
					</button>
				</div>
			</div>
			<div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-start gap-3">
				{recipe.ingredients.length > 0 ? (
					list(
						t("recipe.ingredients"),
						recipe.ingredients.map(({ item, amount }) => ({
							item,
							text: amountText(amount, item),
						})),
					)
				) : (
					<p className="text-gray-500">{t("recipe.noIngredients")}</p>
				)}
				<svg
					viewBox="0 0 16 16"
					aria-hidden="true"
					className="mt-1 size-4 text-gray-500"
				>
					<path
						d="M2 8h11M9 4l4 4-4 4"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.5"
					/>
				</svg>
				{list(
					t("recipe.outputs"),
					recipe.outputs.map((output) => ({
						item: output.item,
						text: outputText(output),
					})),
				)}
			</div>
			{choosingDefault && notDefaultFor.length > 0 && (
				<fieldset className="mt-2 space-y-1">
					<legend className="text-sm">{t("recipes.chooseDefaultFor")}</legend>
					<div className="flex flex-wrap gap-2">
						{notDefaultFor.map((item) => (
							<button
								key={item}
								type="button"
								onClick={() => onSetDefault(item)}
								disabled={disabled}
								className={buttonClass}
							>
								{nameAndIdOf(item)}
							</button>
						))}
						<button
							type="button"
							onClick={() => onChooseDefault(false)}
							className={buttonClass}
						>
							{t("recipe.cancel")}
						</button>
					</div>
				</fieldset>
			)}
			{defaultFor.length > 0 && (
				<p className="mt-2 text-sm text-gray-600">
					{t("recipes.defaultFor", { items: defaultFor.map(nameOf) })}
				</p>
			)}
			{inUse && (
				<div id={inUseId} className="mt-2 text-sm text-gray-600">
					<p>{t("recipes.usedBy", { flowsheets: usedBy.join(", ") })}</p>
					<p>{t("recipes.inUse")}</p>
				</div>
			)}
		</article>
	);
}
