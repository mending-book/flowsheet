import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	displayName,
	type Item,
	type ItemId,
	type Tag,
	type TagId,
	tagIdFromName,
} from "../bundle";
import { IconTile } from "../IconTile";
import { type Icon, itemIcon, tagIcon } from "../icon";
import { fieldClass } from "../styles";
import { useItemText } from "../useItemText";
import {
	ingredientChoices,
	type NamedItem,
	type NamedTag,
	namesTag,
	type RowItem,
	type RowItemOrTag,
	searchChoices,
} from "./recipeDraft";

/** What a row of the Recipe editor can name once the player chooses. */
type RowChoice = NonNullable<RowItemOrTag>;

/**
 * The Item of a row in the Recipe editor, or of an Ingredient row its Item or
 * Tag: a field showing the chosen one, which opens a panel to choose another.
 * The panel is a search box that starts empty, so a chosen one never filters
 * the list, above every Item and, for an Ingredient row, every Tag after them.
 * A search that isn't the name or ID of any offers to add a new Item by that
 * name, and for an Ingredient row a new Tag too.
 *
 * Put it in a wrapping flex row: the field fills what the row's other fields
 * leave, and the panel takes a line of its own below them.
 */
export function ItemDropdown({
	item,
	items,
	tags,
	withTags,
	newItemId,
	newTagId,
	open,
	onOpenChange,
	onChoose,
}: {
	item: RowItemOrTag;
	items: Item[];
	tags: Tag[];
	/** Whether the row can name a Tag, as an Ingredient row can. */
	withTags: boolean;
	/** The ID a new Item named `name` gets when the Recipe is saved. */
	newItemId: (name: string) => ItemId;
	/** The ID a new Tag named `name` gets when the Recipe is saved. */
	newTagId: (name: string) => TagId;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onChoose: (item: RowChoice) => void;
}) {
	const panelId = useId();
	const fieldRef = useRef<HTMLButtonElement>(null);

	const close = () => {
		onOpenChange(false);
		fieldRef.current?.focus();
	};
	const choose = (chosen: RowChoice) => {
		onChoose(chosen);
		close();
	};

	return (
		<>
			<button
				ref={fieldRef}
				type="button"
				onClick={() => onOpenChange(!open)}
				aria-expanded={open}
				aria-controls={open ? panelId : undefined}
				className={`${fieldClass()} flex min-w-0 flex-1 basis-48 items-center gap-2 text-left`}
			>
				<ChosenItem
					item={item}
					items={items}
					tags={tags}
					newItemId={newItemId}
					newTagId={newTagId}
				/>
				<svg
					viewBox="0 0 16 16"
					aria-hidden="true"
					className="size-4 shrink-0 text-muted"
				>
					<path
						d="M4 6l4 4 4-4"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.5"
					/>
				</svg>
			</button>
			{open &&
				(withTags ? (
					<IngredientPanel
						id={panelId}
						items={items}
						tags={tags}
						chosen={item}
						newItemId={newItemId}
						newTagId={newTagId}
						onChoose={choose}
						onClose={close}
					/>
				) : (
					<ItemPanel
						id={panelId}
						items={items}
						chosen={namesTag(item) ? null : item}
						newItemId={newItemId}
						onChoose={choose}
						onClose={close}
					/>
				))}
		</>
	);
}

/**
 * What the field shows: the Item's or Tag's icon and "Name (ID)", a new Item's
 * or Tag's name with the icon and the ID it will get, or a prompt to choose.
 */
function ChosenItem({
	item,
	items,
	tags,
	newItemId,
	newTagId,
}: {
	item: RowItemOrTag;
	items: Item[];
	tags: Tag[];
	newItemId: (name: string) => ItemId;
	newTagId: (name: string) => TagId;
}) {
	const { t } = useTranslation();
	const { nameAndIdOf, iconOf } = useItemText(items, tags);

	if (item === null) {
		return (
			<span className="min-w-0 flex-1 truncate text-muted">
				{t("recipe.chooseItem")}
			</span>
		);
	}
	if ("id" in item || "tag" in item) {
		const of = "tag" in item ? item : item.id;
		return (
			<span className="flex min-w-0 flex-1 items-center gap-2">
				<IconTile icon={iconOf(of)} />
				<span className="truncate">{nameAndIdOf(of)}</span>
			</span>
		);
	}
	const isTag = "newTag" in item;
	const name = (isTag ? item.newTag : item.newName).trim();
	const id = isTag ? newTagId(item.newTag) : newItemId(item.newName);
	return (
		<span className="flex min-w-0 flex-1 items-center gap-2">
			<IconTile
				icon={isTag ? tagIcon : itemIcon({ id, name, unit: "pieces" })}
			/>
			<span className="truncate">{name}</span>
			<span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-ink">
				{isTag ? t("recipe.newTag") : t("recipe.newItem")}
			</span>
			<span className="shrink-0 font-mono text-xs text-muted">
				{t("recipe.idInParentheses", { id })}
			</span>
		</span>
	);
}

const entryClass =
	"flex w-full items-center justify-between gap-4 rounded-md px-2 py-1 text-left text-sm hover:bg-hover";

/**
 * The open dropdown: the Bundle's Items to choose from, or a new one. The New
 * Flowsheet popup's + Add Target and a Tag's popup open it too.
 */
export function ItemPanel({
	id,
	items,
	except,
	chosen,
	newItemId,
	onChoose,
	onClose,
}: {
	id: string;
	items: Item[];
	/** The Items the list leaves out, such as those a Tag has already. */
	except?: ItemId[];
	/** The Item chosen already, which the list marks, if any. */
	chosen: RowItem;
	newItemId: (name: string) => ItemId;
	onChoose: (item: NamedItem) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	return (
		<ChoicePanel<NamedItem>
			id={id}
			listingFor={(search) => {
				const { found, offersNew, onEnter } = searchChoices(
					items,
					search,
					except,
				);
				const name = search.trim();
				return {
					offered: offersNew
						? [
								{
									text: t("recipe.newItemOf", { name, id: newItemId(name) }),
									choice: { newName: name },
								},
							]
						: [],
					found: found.map((item) => ({
						of: item,
						icon: itemIcon(item),
						choice: { id: item.id },
					})),
					onEnter,
				};
			}}
			chosen={chosen}
			onChoose={onChoose}
			onClose={onClose}
		/>
	);
}

/** The list of the Bundle's Tags to choose from, or a new one, as `ItemPanel` is for Items. */
export function TagPanel({
	id,
	tags,
	except,
	onChoose,
	onClose,
}: {
	id: string;
	tags: Tag[];
	/** The Tags the list leaves out: those the Item is in already. */
	except: TagId[];
	onChoose: (tag: NamedTag) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	return (
		<ChoicePanel<NamedTag>
			id={id}
			listingFor={(search) => {
				const { found, offersNew, onEnter } = searchChoices(
					tags,
					search,
					except,
				);
				const name = search.trim();
				return {
					offered: offersNew
						? [
								{
									text: t("tags.newTagOf", {
										name,
										id: tagIdFromName(tags, name),
									}),
									choice: { newName: name },
								},
							]
						: [],
					found: found.map((tag) => ({
						of: tag,
						icon: tagIcon,
						choice: { id: tag.id },
					})),
					onEnter,
				};
			}}
			chosen={null}
			onChoose={onChoose}
			onClose={onClose}
		/>
	);
}

/**
 * The list to choose an Ingredient from: the Bundle's Items, then its Tags,
 * or a new Item or a new Tag (`ingredientChoices`).
 */
function IngredientPanel({
	id,
	items,
	tags,
	chosen,
	newItemId,
	newTagId,
	onChoose,
	onClose,
}: {
	id: string;
	items: Item[];
	tags: Tag[];
	/** The Item or Tag chosen already, which the list marks, if any. */
	chosen: RowItemOrTag;
	newItemId: (name: string) => ItemId;
	newTagId: (name: string) => TagId;
	onChoose: (chosen: RowChoice) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	return (
		<ChoicePanel<RowChoice>
			id={id}
			listingFor={(search) => {
				const { found, offersNew, onEnter } = ingredientChoices(
					{ items, tags },
					search,
				);
				const name = search.trim();
				return {
					offered: offersNew
						? [
								{
									text: t("recipe.newItemOf", { name, id: newItemId(name) }),
									choice: { newName: name },
								},
								{
									text: t("tags.newTagOf", { name, id: newTagId(name) }),
									choice: { newTag: name },
								},
							]
						: [],
					found: found.map((each) =>
						"item" in each
							? {
									of: each.item,
									icon: itemIcon(each.item),
									choice: { id: each.item.id },
								}
							: { of: each.tag, icon: tagIcon, choice: { tag: each.tag.id } },
					),
					onEnter,
				};
			}}
			chosen={chosen}
			onChoose={onChoose}
			onClose={onClose}
		/>
	);
}

/**
 * What a list to choose from shows for a search: the new ones it offers by
 * the name searched, what it finds, and what Enter in the search box chooses.
 * A choice is a small object of what the player picks, such as `{ id }` for
 * an Item, and the list tells two apart by their JSON.
 */
interface Listing<C> {
	/** The new ones offered, in order, each with what its entry says. */
	offered: { text: string; choice: C }[];
	/** The Items or Tags found, in order. */
	found: { of: Item | Tag; icon: Icon; choice: C }[];
	onEnter: C | null;
}

/**
 * A search box and the list `listingFor` gives for it, the new ones offered
 * first. What Enter in the search box chooses is highlighted, and so is the
 * one chosen already among those found. Escape closes the panel.
 */
function ChoicePanel<C>({
	id,
	listingFor,
	chosen,
	onChoose,
	onClose,
}: {
	id: string;
	listingFor: (search: string) => Listing<C>;
	/** The one chosen already, if any. */
	chosen: C | null;
	onChoose: (chosen: C) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const searchRef = useRef<HTMLInputElement>(null);
	const [search, setSearch] = useState("");
	const { offered, found, onEnter } = listingFor(search);
	const keyOf = (choice: C) => JSON.stringify(choice);
	const enterKey = onEnter === null ? null : keyOf(onEnter);
	const chosenKey = chosen === null ? null : keyOf(chosen);
	const enterClass = (key: string) =>
		key === enterKey ? "ring-1 ring-inset ring-accent" : "";

	useEffect(() => searchRef.current?.focus(), []);

	return (
		<div
			id={id}
			className="order-last flex max-h-[200px] basis-full flex-col rounded-lg border border-line bg-surface p-2 shadow-card"
		>
			<input
				ref={searchRef}
				type="search"
				value={search}
				onChange={(event) => setSearch(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === "Enter") {
						// Choosing, not saving the Recipe.
						event.preventDefault();
						if (onEnter !== null) onChoose(onEnter);
					}
					if (event.key === "Escape") {
						event.preventDefault();
						onClose();
					}
				}}
				placeholder={t("recipe.searchItems")}
				aria-label={t("recipe.searchItems")}
				autoCapitalize="none"
				autoCorrect="off"
				spellCheck={false}
				className={`${fieldClass()} w-full`}
			/>
			<ul className="mt-1 min-h-0 flex-1 overflow-y-auto">
				{offered.map(({ text, choice }) => {
					const key = keyOf(choice);
					return (
						<li key={key}>
							<button
								type="button"
								onClick={() => onChoose(choice)}
								className={`${entryClass} ${enterClass(key)} font-medium text-accent-ink`}
							>
								{text}
							</button>
						</li>
					);
				})}
				{found.map(({ of, icon, choice }) => {
					const key = keyOf(choice);
					const shown = displayName(of);
					const isChosen = key === chosenKey;
					return (
						<li key={key}>
							<button
								type="button"
								onClick={() => onChoose(choice)}
								aria-current={isChosen || undefined}
								className={`${entryClass} ${enterClass(key)} ${isChosen ? "bg-accent-soft font-medium" : ""}`}
							>
								<span className="flex min-w-0 items-center gap-2">
									<IconTile icon={icon} />
									<span className="truncate">{shown}</span>
								</span>
								{shown !== of.id && (
									<span className="shrink-0 font-mono text-xs text-muted">
										{of.id}
									</span>
								)}
							</button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
