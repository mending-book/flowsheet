import { type KeyboardEvent, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AskBeforeDelete } from "../AskBeforeDelete";
import {
	addItemToTag,
	addNewItemsAndTags,
	addRecipe,
	addTag,
	type Bundle,
	defaultRecipe,
	deleteItem,
	deleteRecipe,
	displayName,
	type Item,
	type ItemId,
	type ItemOrTag,
	itemIdProblem,
	nameAndId,
	type Recipe,
	recipesMaking,
	recipesUsing,
	removeItemFromTag,
	renameItem,
	replaceRecipe,
	setDefaultRecipe,
	setItemUnit,
	type Tag,
	type TagId,
	tagIdFromName,
	tagsOf,
} from "../bundle";
import { PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { itemIcon } from "../icon";
import { Popup } from "../Popup";
import { TagPanel } from "../recipes/ItemDropdown";
import { type NewRecipeStart, RecipeEditor } from "../recipes/RecipeEditor";
import type { NamedTag, SavedDraft } from "../recipes/recipeDraft";
import { buttonClass, textButtonClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { ChipRow } from "./ChipRow";
import { NameIdUnitFields } from "./NameIdUnitFields";

/** The Item popup's tabs: the Recipes that make the Item, and those that use it. */
type Tab = "madeBy" | "usedIn";
const tabs: readonly Tab[] = ["madeBy", "usedIn"];

/**
 * Where the Recipe editor is open in the popup: on the Recipe at an index, on
 * a new Recipe that makes or uses the Item, or nowhere.
 */
type Editing = { recipe: number } | { starts: NewRecipeStart } | null;

/**
 * An Item's popup: its name, ID, and unit to change, the Tags it is in, to
 * open, leave, and join, also new ones, and the Recipes that make it and that
 * use it, to edit, add, or set as default. Editing or adding a Recipe turns
 * the popup into the Recipe editor until it is saved or cancelled. The Item
 * can be deleted, after one warning.
 */
export function ItemPopup({
	item,
	bundle,
	edit,
	notice: openingNotice,
	onChangeId,
	onOpenTag,
	onClose,
}: {
	item: Item;
	bundle: Bundle;
	edit: Edit;
	/** What the popup says when it opens, such as why it opened. */
	notice?: string | undefined;
	/** Changes the Item's ID to `to`, which no other Item has. */
	onChangeId: (to: ItemId) => void;
	/** Opens the Tag `id`'s popup in place of this one. */
	onOpenTag: (id: TagId) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const [tab, setTab] = useState<Tab>("madeBy");
	const [editing, setEditing] = useState<Editing>(null);
	const [notice, setNotice] = useState(openingNotice ?? null);
	const { nameOf } = useItemText(bundle.items);

	/**
	 * What the popup says after a Recipe is saved with new Items or Tags, or
	 * null when there are none.
	 */
	const addedText = (newItems: Item[], newTags: Tag[]) => {
		const items = newItems.map(nameAndId);
		const tags = newTags.map(nameAndId);
		if (tags.length === 0) {
			return items.length === 0
				? null
				: t("recipe.addedItems", { count: items.length, items });
		}
		if (items.length === 0) {
			return t("recipe.addedTags", { count: tags.length, tags });
		}
		return t("recipe.addedItemsAndTags", {
			items: t("recipe.newItemCount", { count: items.length }),
			tags: t("recipe.newTagCount", { count: tags.length }),
			added: [...items, ...tags],
		});
	};

	if (editing) {
		/** The index of the Recipe being edited, or null for a new one. */
		const at = "recipe" in editing ? editing.recipe : null;
		const recipe = at === null ? null : (bundle.recipes[at] ?? null);

		const save = ({ recipe: saved, newItems, newTags }: SavedDraft) => {
			edit((bundle) => {
				const withNew = addNewItemsAndTags(bundle, newItems, newTags);
				return at === null
					? addRecipe(withNew, saved)
					: replaceRecipe(withNew, at, saved);
			});
			setEditing(null);
			setNotice(addedText(newItems, newTags));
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
					tags={bundle.tags}
					onSave={save}
					onCancel={() => setEditing(null)}
					onDelete={at === null ? undefined : () => remove(at)}
				/>
			</Popup>
		);
	}

	const name = displayName(item);
	/** The Tags the Item is in. */
	const tagIds = tagsOf(bundle, item.id).map(({ id }) => id);

	const idProblem = (id: ItemId) => {
		switch (itemIdProblem(bundle.items, id, item.id)) {
			case "taken":
				return t("items.idTaken", { item: nameOf(id) });
			case "empty":
				return t("items.needsId");
			case null:
				return null;
		}
	};

	/** Puts the Item in a Tag. A new one is counted as the Item is. */
	const joinTag = (chosen: NamedTag) =>
		edit((bundle) => {
			if ("id" in chosen) return addItemToTag(bundle, chosen.id, item.id);
			const id = tagIdFromName(bundle.tags, chosen.newName);
			return addItemToTag(
				addTag(bundle, { id, name: chosen.newName, unit: item.unit }),
				id,
				item.id,
			);
		});

	const startEditing = (at: Editing) => {
		setEditing(at);
		setNotice(null);
	};

	return (
		<Popup
			title={name}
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
			<NameIdUnitFields
				of={item}
				needsName={t("items.needsName")}
				toId={(typed) => typed.trim()}
				idProblem={idProblem}
				onRename={(name) => edit((bundle) => renameItem(bundle, item.id, name))}
				onChangeId={onChangeId}
				onSetUnit={(unit) =>
					edit((bundle) => setItemUnit(bundle, item.id, unit))
				}
			/>
			<ChipRow
				label={t("tags.heading")}
				chips={tagIds.map((tag) => ({ tag }))}
				bundle={bundle}
				onOpen={({ tag }) => onOpenTag(tag)}
				removeLabel={(tag) => t("tags.takeOut", { item: name, tag })}
				onRemove={({ tag }) =>
					edit((bundle) => removeItemFromTag(bundle, tag, item.id))
				}
				addLabel={t("tags.add")}
				panel={(props) => (
					<TagPanel
						{...props}
						tags={bundle.tags}
						except={tagIds}
						onChoose={(chosen) => {
							joinTag(chosen);
							props.onClose();
						}}
					/>
				)}
			/>
			<RecipeTabs
				item={item}
				bundle={bundle}
				tab={tab}
				onTab={setTab}
				onEdit={(recipe) => startEditing({ recipe })}
				onNew={(starts) => startEditing({ starts })}
				onOpenTag={onOpenTag}
				onSetDefault={(recipe) =>
					edit((bundle) => setDefaultRecipe(bundle, item.id, recipe))
				}
			/>
			<div className="border-t border-line pt-4">
				<AskBeforeDelete
					label={t("items.delete")}
					question={t("items.deleteQuestion", { item: name })}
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
	onOpenTag,
	onSetDefault,
}: {
	item: Item;
	bundle: Bundle;
	tab: Tab;
	onTab: (tab: Tab) => void;
	onEdit: (recipe: number) => void;
	onNew: (starts: NewRecipeStart) => void;
	onOpenTag: (id: TagId) => void;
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
			newRecipe: string;
			starts: NewRecipeStart;
		}
	> = {
		madeBy: {
			recipes: recipesMaking(bundle, item.id),
			newRecipe: t("items.newRecipeMaking", { item: name }),
			starts: { makes: item.id },
		},
		usedIn: {
			recipes: recipesUsing(bundle, item.id),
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
				{shown.recipes.length > 0 && (
					<ul className="space-y-2">
						{shown.recipes.map((index) => {
							const recipe = bundle.recipes[index];
							if (!recipe) return null;
							return (
								<li key={index}>
									<RecipeCard
										recipe={recipe}
										items={bundle.items}
										tags={bundle.tags}
										isDefault={
											tab === "madeBy" ? defaultIndex === index : undefined
										}
										onEdit={() => onEdit(index)}
										onOpenTag={onOpenTag}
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

const chipClass =
	"flex items-center gap-1.5 rounded-md border border-line bg-canvas py-0.5 pr-2 pl-0.5 text-sm";

/**
 * A Recipe in the Item popup: its Machine, and its Ingredients and Outputs as
 * chips, of which a Tag's opens the Tag. In Made by, the Default Recipe has a
 * badge, and the others Set as default.
 */
function RecipeCard({
	recipe,
	items,
	tags,
	isDefault,
	onEdit,
	onOpenTag,
	onSetDefault,
}: {
	recipe: Recipe;
	items: Item[];
	tags: Tag[];
	/** Whether it is the Item's Default Recipe; undefined in Used in, which doesn't say. */
	isDefault: boolean | undefined;
	onEdit: () => void;
	onOpenTag: (id: TagId) => void;
	onSetDefault: () => void;
}) {
	const { t } = useTranslation();
	const { nameAndIdOf, iconOf, amountText, outputText } = useItemText(
		items,
		tags,
	);

	const chips = (entries: { of: ItemOrTag; text: string }[], label: string) => (
		<ul aria-label={label} className="flex flex-wrap gap-1.5">
			{entries.map(({ of, text }, i) => {
				const chip = (
					<>
						<IconTile icon={iconOf(of)} size={24} />
						{text}
					</>
				);
				return (
					// biome-ignore lint/suspicious/noArrayIndexKey: a Recipe can list the same Item twice, and these chips keep no state.
					<li key={i}>
						{"tag" in of ? (
							<button
								type="button"
								onClick={() => onOpenTag(of.tag)}
								title={nameAndIdOf(of)}
								className={`${chipClass} text-left hover:bg-hover`}
							>
								{chip}
							</button>
						) : (
							<span title={nameAndIdOf(of)} className={chipClass}>
								{chip}
							</span>
						)}
					</li>
				);
			})}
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
						recipe.ingredients.map((ingredient) => ({
							of: ingredient,
							text: amountText(ingredient.amount, ingredient),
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
						of: output,
						text: outputText(output),
					})),
					t("recipe.outputs"),
				)}
			</div>
		</article>
	);
}
