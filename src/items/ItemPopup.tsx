import { type KeyboardEvent, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AskBeforeDelete } from "../AskBeforeDelete";
import {
	addItem,
	addRecipe,
	type Bundle,
	defaultRecipe,
	deleteItem,
	deleteRecipe,
	displayName,
	type Item,
	type ItemId,
	isItemName,
	itemIdProblem,
	nameAndId,
	type Recipe,
	recipesMaking,
	recipesUsing,
	renameItem,
	replaceRecipe,
	setDefaultRecipe,
	setItemUnit,
	type Unit,
} from "../bundle";
import { PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { itemIcon } from "../icon";
import { Popup } from "../Popup";
import { type NewRecipeStart, RecipeEditor } from "../recipes/RecipeEditor";
import type { SavedDraft } from "../recipes/recipeDraft";
import { buttonClass, fieldClass, textButtonClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { Field } from "./Field";
import { UnitSelect } from "./UnitSelect";

/** The Item popup's tabs: the Recipes that make the Item, and those that use it. */
type Tab = "madeBy" | "usedIn";
const tabs: readonly Tab[] = ["madeBy", "usedIn"];

/**
 * Where the Recipe editor is open in the popup: on the Recipe at an index, on
 * a new Recipe that makes or uses the Item, or nowhere.
 */
type Editing = { recipe: number } | { starts: NewRecipeStart } | null;

/**
 * An Item's popup: its name, ID, and unit to change, and the Recipes that
 * make it and that use it, to edit, add, or set as default. Editing or adding
 * a Recipe turns the popup into the Recipe editor until it is saved or
 * cancelled. The Item can be deleted, after one warning.
 */
export function ItemPopup({
	item,
	bundle,
	edit,
	notice: openingNotice,
	onChangeId,
	onClose,
}: {
	item: Item;
	bundle: Bundle;
	edit: Edit;
	/** What the popup says when it opens, such as why it opened. */
	notice?: string | undefined;
	/** Changes the Item's ID to `to`, which no other Item has. */
	onChangeId: (to: ItemId) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const [tab, setTab] = useState<Tab>("madeBy");
	const [editing, setEditing] = useState<Editing>(null);
	const [notice, setNotice] = useState(openingNotice ?? null);

	if (editing) {
		/** The index of the Recipe being edited, or null for a new one. */
		const at = "recipe" in editing ? editing.recipe : null;
		const recipe = at === null ? null : (bundle.recipes[at] ?? null);

		const save = ({ recipe: saved, newItems }: SavedDraft) => {
			edit((bundle) => {
				const withItems = newItems.reduce(addItem, bundle);
				return at === null
					? addRecipe(withItems, saved)
					: replaceRecipe(withItems, at, saved);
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

		const remove = (at: number) => {
			edit((bundle) => deleteRecipe(bundle, at));
			setEditing(null);
		};

		return (
			<Popup
				title={recipe ? t("recipes.editTitle") : t("recipes.newTitle")}
				onClose={onClose}
			>
				<RecipeEditor
					recipe={recipe}
					starts={"starts" in editing ? editing.starts : undefined}
					items={bundle.items}
					onSave={save}
					onCancel={() => setEditing(null)}
					onDelete={at === null ? undefined : () => remove(at)}
				/>
			</Popup>
		);
	}

	const startEditing = (at: Editing) => {
		setEditing(at);
		setNotice(null);
	};

	return (
		<Popup
			title={displayName(item)}
			icon={<IconTile icon={itemIcon(item)} size={44} />}
			subtitle={
				<p className="font-mono text-xs break-all text-muted">{item.id}</p>
			}
			onClose={onClose}
		>
			{notice && (
				<p
					role="status"
					className="rounded-lg bg-accent-soft p-3 text-sm text-accent-ink"
				>
					{notice}
				</p>
			)}
			<ItemFields
				item={item}
				items={bundle.items}
				onRename={(name) => edit((bundle) => renameItem(bundle, item.id, name))}
				onChangeId={onChangeId}
				onSetUnit={(unit) =>
					edit((bundle) => setItemUnit(bundle, item.id, unit))
				}
			/>
			<RecipeTabs
				item={item}
				bundle={bundle}
				tab={tab}
				onTab={setTab}
				onEdit={(recipe) => startEditing({ recipe })}
				onNew={(starts) => startEditing({ starts })}
				onSetDefault={(recipe) =>
					edit((bundle) => setDefaultRecipe(bundle, item.id, recipe))
				}
			/>
			<div className="border-t border-line pt-4">
				<AskBeforeDelete
					label={t("items.delete")}
					question={t("items.deleteQuestion", { item: displayName(item) })}
					consequence={t("items.deleteConsequence")}
					onDelete={() => {
						edit((bundle) => deleteItem(bundle, item.id));
						onClose();
					}}
				/>
			</div>
		</Popup>
	);
}

/**
 * The Item's name, ID, and unit, which change the Item without a Save: the
 * name and the unit as the player changes them, the ID when its field loses
 * the focus or the player presses Enter, so an ID typed halfway, such as
 * `stic` on the way to `stick_2`, never replaces the Item's. An empty name or
 * ID, or an ID another Item has, isn't applied: the field keeps the text, and
 * says why under it.
 */
function ItemFields({
	item,
	items,
	onRename,
	onChangeId,
	onSetUnit,
}: {
	item: Item;
	items: Item[];
	onRename: (name: string) => void;
	onChangeId: (to: ItemId) => void;
	onSetUnit: (unit: Unit) => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(items);
	/** The name and the ID the player typed, or null for the Item's own. */
	const [typedName, setTypedName] = useState<string | null>(null);
	const [typedId, setTypedId] = useState<string | null>(null);
	const nameProblem = typedName !== null && !isItemName(typedName);
	const to = typedId?.trim() ?? item.id;
	const idProblem = itemIdProblem(items, to, item.id);

	const applyId = () => {
		if (typedId === null || idProblem) return;
		if (to !== item.id) onChangeId(to);
		setTypedId(null);
	};

	return (
		<div className="flex flex-wrap gap-3">
			<Field
				label={t("items.name")}
				problem={nameProblem ? t("items.needsName") : null}
				className="min-w-40 flex-1"
			>
				{(props) => (
					<input
						{...props}
						value={typedName ?? item.name}
						onChange={(event) => {
							setTypedName(event.target.value);
							if (isItemName(event.target.value)) onRename(event.target.value);
						}}
						placeholder={item.id}
						className={`${fieldClass(nameProblem)} mt-1 w-full`}
					/>
				)}
			</Field>
			<Field
				label={t("items.id")}
				problem={
					idProblem === "taken"
						? t("items.idTaken", { item: nameOf(to) })
						: idProblem === "empty"
							? t("items.needsId")
							: null
				}
				className="min-w-40 flex-1"
			>
				{(props) => (
					<input
						{...props}
						value={typedId ?? item.id}
						onChange={(event) => setTypedId(event.target.value)}
						onBlur={applyId}
						onKeyDown={(event) => {
							if (event.key === "Enter") applyId();
						}}
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						className={`${fieldClass(idProblem !== null)} mt-1 w-full font-mono`}
					/>
				)}
			</Field>
			<Field label={t("items.unit")}>
				{({ id }) => (
					<UnitSelect
						id={id}
						unit={item.unit}
						onChange={onSetUnit}
						className="mt-1"
					/>
				)}
			</Field>
		</div>
	);
}

/**
 * The tabs Made by and Used in, each with the count of its Recipes, and the
 * selected tab's Recipes as cards, ending with a button for a new Recipe that
 * makes or uses the Item.
 */
function RecipeTabs({
	item,
	bundle,
	tab,
	onTab,
	onEdit,
	onNew,
	onSetDefault,
}: {
	item: Item;
	bundle: Bundle;
	tab: Tab;
	onTab: (tab: Tab) => void;
	onEdit: (recipe: number) => void;
	onNew: (starts: NewRecipeStart) => void;
	onSetDefault: (recipe: number) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const tabRefs = useRef(new Map<Tab, HTMLButtonElement>());
	const name = displayName(item);
	const tabbed: Record<
		Tab,
		{
			recipes: number[];
			/** What the tab says while it has no Recipe. */
			none: string;
			newRecipe: string;
			starts: NewRecipeStart;
		}
	> = {
		madeBy: {
			recipes: recipesMaking(bundle, item.id),
			none: t("items.noneMakes", { item: name }),
			newRecipe: t("items.newRecipeMaking", { item: name }),
			starts: { makes: item.id },
		},
		usedIn: {
			recipes: recipesUsing(bundle, item.id),
			none: t("items.noneUses", { item: name }),
			newRecipe: t("items.newRecipeUsing", { item: name }),
			starts: { uses: item.id },
		},
	};
	const shown = tabbed[tab];
	const defaultIndex = defaultRecipe(bundle, item.id);

	/** Left and Right move between the tabs, as in any tab list. */
	const onKeyDown = (event: KeyboardEvent) => {
		const step =
			event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
		if (step === 0) return;
		event.preventDefault();
		const next =
			tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length] ?? tab;
		onTab(next);
		tabRefs.current.get(next)?.focus();
	};

	return (
		<div>
			<div
				role="tablist"
				aria-label={name}
				className="flex gap-4 border-b border-line"
			>
				{tabs.map((each) => (
					<button
						key={each}
						ref={(button) => {
							if (button) tabRefs.current.set(each, button);
						}}
						type="button"
						role="tab"
						id={`${id}-${each}`}
						aria-selected={tab === each}
						aria-controls={`${id}-panel`}
						tabIndex={tab === each ? 0 : -1}
						onClick={() => onTab(each)}
						onKeyDown={onKeyDown}
						className={`-mb-px border-b-2 px-1 pb-2 text-sm font-medium ${
							tab === each
								? "border-accent text-accent-ink"
								: "border-transparent text-muted hover:text-ink"
						}`}
					>
						{t(`items.${each}`, { count: tabbed[each].recipes.length })}
					</button>
				))}
			</div>
			<div
				role="tabpanel"
				id={`${id}-panel`}
				aria-labelledby={`${id}-${tab}`}
				className="space-y-2 pt-3"
			>
				{shown.recipes.length === 0 ? (
					<p className="text-sm text-muted">{shown.none}</p>
				) : (
					<ul className="space-y-2">
						{shown.recipes.map((index) => {
							const recipe = bundle.recipes[index];
							if (!recipe) return null;
							return (
								<li key={index}>
									<RecipeCard
										recipe={recipe}
										items={bundle.items}
										isDefault={
											tab === "madeBy" ? defaultIndex === index : undefined
										}
										onEdit={() => onEdit(index)}
										onSetDefault={() => onSetDefault(index)}
									/>
								</li>
							);
						})}
					</ul>
				)}
				<button
					type="button"
					onClick={() => onNew(shown.starts)}
					className={textButtonClass}
				>
					<PlusGlyph />
					{shown.newRecipe}
				</button>
			</div>
		</div>
	);
}

/**
 * A Recipe in the Item popup: its Machine, and its Ingredients and Outputs as
 * chips. In Made by, the Default Recipe has a badge, and the others Set as
 * default.
 */
function RecipeCard({
	recipe,
	items,
	isDefault,
	onEdit,
	onSetDefault,
}: {
	recipe: Recipe;
	items: Item[];
	/** Whether it is the Item's Default Recipe; undefined in Used in, which doesn't say. */
	isDefault: boolean | undefined;
	onEdit: () => void;
	onSetDefault: () => void;
}) {
	const { t } = useTranslation();
	const { nameAndIdOf, iconOf, amountText, outputText } = useItemText(items);

	const chips = (entries: { item: ItemId; text: string }[], label: string) => (
		<ul aria-label={label} className="flex flex-wrap gap-1.5">
			{entries.map(({ item, text }, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a Recipe can list the same Item twice, and these chips keep no state.
				<li key={i}>
					<span
						title={nameAndIdOf(item)}
						className="flex items-center gap-1.5 rounded-md border border-line bg-canvas py-0.5 pr-2 pl-0.5 text-sm"
					>
						<IconTile icon={iconOf(item)} size={24} />
						{text}
					</span>
				</li>
			))}
		</ul>
	);

	return (
		<article className="space-y-2 rounded-lg border border-line p-3">
			<div className="flex flex-wrap items-center gap-2">
				<h3 className="text-[13px] font-semibold">{recipe.machine}</h3>
				{isDefault && (
					<span className="rounded-full bg-default-soft px-2 py-0.5 text-xs font-semibold text-default-ink">
						{t("recipes.default")}
					</span>
				)}
				<span className="flex-1" />
				{isDefault === false && (
					<button type="button" onClick={onSetDefault} className={buttonClass}>
						{t("recipes.setAsDefault")}
					</button>
				)}
				<button type="button" onClick={onEdit} className={buttonClass}>
					{t("recipes.edit")}
				</button>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				{recipe.ingredients.length > 0 ? (
					chips(
						recipe.ingredients.map(({ item, amount }) => ({
							item,
							text: amountText(amount, item),
						})),
						t("recipe.ingredients"),
					)
				) : (
					<p className="text-sm text-muted">{t("recipe.noIngredients")}</p>
				)}
				<svg
					viewBox="0 0 16 16"
					aria-hidden="true"
					className="size-4 shrink-0 text-muted"
				>
					<path
						d="M2 8h11M9 4l4 4-4 4"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.5"
					/>
				</svg>
				{chips(
					recipe.outputs.map((output) => ({
						item: output.item,
						text: outputText(output),
					})),
					t("recipe.outputs"),
				)}
			</div>
		</article>
	);
}
