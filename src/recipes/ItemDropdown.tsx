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
	type NamedItem,
	type RowItem,
	type RowItemOrTag,
	searchChoices,
} from "./recipeDraft";

/**
 * The Item of a row in the Recipe editor: a field showing the chosen Item,
 * which opens a panel to choose another. The panel is a search box that starts
 * empty, so a chosen Item never filters the list, above every Item. A search
 * that isn't an Item's name or ID offers to add a new Item by that name. An
 * Ingredient row that has a Tag shows it, until the player chooses an Item.
 *
 * Put it in a wrapping flex row: the field fills what the row's other fields
 * leave, and the panel takes a line of its own below them.
 */
export function ItemDropdown({
	item,
	items,
	tags,
	newItemId,
	open,
	onOpenChange,
	onChoose,
}: {
	item: RowItemOrTag;
	items: Item[];
	tags: Tag[];
	/** The ID a new Item named `name` gets when the Recipe is saved. */
	newItemId: (name: string) => ItemId;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onChoose: (item: RowItem) => void;
}) {
	const panelId = useId();
	const fieldRef = useRef<HTMLButtonElement>(null);

	const close = () => {
		onOpenChange(false);
		fieldRef.current?.focus();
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
			{open && (
				<ItemPanel
					id={panelId}
					items={items}
					chosen={item && "tag" in item ? null : item}
					newItemId={newItemId}
					onChoose={(chosen) => {
						onChoose(chosen);
						close();
					}}
					onClose={close}
				/>
			)}
		</>
	);
}

/**
 * What the field shows: the Item's or Tag's icon and "Name (ID)", a new Item's
 * name with the icon and the ID it will get, or a prompt to choose.
 */
function ChosenItem({
	item,
	items,
	tags,
	newItemId,
}: {
	item: RowItemOrTag;
	items: Item[];
	tags: Tag[];
	newItemId: (name: string) => ItemId;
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
	if (!("newName" in item)) {
		const of = "tag" in item ? item : item.id;
		return (
			<span className="flex min-w-0 flex-1 items-center gap-2">
				<IconTile icon={iconOf(of)} />
				<span className="truncate">{nameAndIdOf(of)}</span>
			</span>
		);
	}
	const name = item.newName.trim();
	const id = newItemId(item.newName);
	return (
		<span className="flex min-w-0 flex-1 items-center gap-2">
			<IconTile icon={itemIcon({ id, name, unit: "pieces" })} />
			<span className="truncate">{name}</span>
			<span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-ink">
				{t("recipe.newItem")}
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
	leftOut,
	chosen,
	newItemId,
	onChoose,
	onClose,
}: {
	id: string;
	items: Item[];
	/** The Items the list leaves out, such as those a Tag has already. */
	leftOut?: ItemId[];
	/** The Item chosen already, which the list marks, if any. */
	chosen: RowItem;
	newItemId: (name: string) => ItemId;
	onChoose: (item: NamedItem) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	return (
		<ChoicePanel
			id={id}
			listed={items}
			leftOut={leftOut}
			chosen={chosen && "id" in chosen ? chosen.id : null}
			iconOf={itemIcon}
			newText={(name) => t("recipe.newItemOf", { name, id: newItemId(name) })}
			onChoose={onChoose}
			onClose={onClose}
		/>
	);
}

/** The list of the Bundle's Tags to choose from, or a new one, as `ItemPanel` is for Items. */
export function TagPanel({
	id,
	tags,
	leftOut,
	onChoose,
	onClose,
}: {
	id: string;
	tags: Tag[];
	/** The Tags the list leaves out: those the Item is in already. */
	leftOut: TagId[];
	onChoose: (tag: { id: TagId } | { newName: string }) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	return (
		<ChoicePanel
			id={id}
			listed={tags}
			leftOut={leftOut}
			chosen={null}
			iconOf={() => tagIcon}
			newText={(name) =>
				t("tags.newTagOf", { name, id: tagIdFromName(tags, name) })
			}
			onChoose={onChoose}
			onClose={onClose}
		/>
	);
}

/**
 * A search box and what it finds of `listed`, with a new one by that name
 * first when the search isn't the name or ID of any (`searchChoices`). Enter
 * in the search box chooses the first that matches, or the new one when none
 * does, so typing part of an ID doesn't add a new one by mistake. That entry
 * is highlighted. Escape closes the panel.
 */
function ChoicePanel<T extends Item | Tag>({
	id,
	listed,
	leftOut,
	chosen,
	iconOf,
	newText,
	onChoose,
	onClose,
}: {
	id: string;
	/** The Bundle's Items, or its Tags. */
	listed: T[];
	leftOut: string[] | undefined;
	/** The ID of the one chosen already, if any. */
	chosen: string | null;
	iconOf: (each: T) => Icon;
	/** What the entry for a new one named `name` says. */
	newText: (name: string) => string;
	onChoose: (chosen: { id: string } | { newName: string }) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const searchRef = useRef<HTMLInputElement>(null);
	const [search, setSearch] = useState("");
	const { found, offersNew } = searchChoices(listed, search, leftOut);
	const name = search.trim();
	const [first] = found;
	// What Enter chooses, once the player has typed something.
	const enterChoosesFirst = name !== "" && first !== undefined;
	const enterChoosesNew = name !== "" && !first && offersNew;
	const onEnter = enterChoosesFirst
		? { id: first.id }
		: enterChoosesNew
			? { newName: name }
			: undefined;
	const enterClass = (chosenByEnter: boolean) =>
		chosenByEnter ? "ring-1 ring-inset ring-accent" : "";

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
						if (onEnter) onChoose(onEnter);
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
				{offersNew && (
					<li>
						<button
							type="button"
							onClick={() => onChoose({ newName: name })}
							className={`${entryClass} ${enterClass(enterChoosesNew)} font-medium text-accent-ink`}
						>
							{newText(name)}
						</button>
					</li>
				)}
				{found.map((each) => {
					const shown = displayName(each);
					const isChosen = chosen === each.id;
					return (
						<li key={each.id}>
							<button
								type="button"
								onClick={() => onChoose({ id: each.id })}
								aria-current={isChosen || undefined}
								className={`${entryClass} ${enterClass(enterChoosesFirst && each === first)} ${isChosen ? "bg-accent-soft font-medium" : ""}`}
							>
								<span className="flex min-w-0 items-center gap-2">
									<IconTile icon={iconOf(each)} />
									<span className="truncate">{shown}</span>
								</span>
								{shown !== each.id && (
									<span className="shrink-0 font-mono text-xs text-muted">
										{each.id}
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
