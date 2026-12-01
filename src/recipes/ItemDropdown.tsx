import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { displayName, type Item, type ItemId } from "../bundle";
import { fieldClass } from "../styles";
import { useItemText } from "../useItemText";
import { itemChoices, type RowItem } from "./recipeDraft";

/**
 * The Item of a row in the Recipe editor: a field showing the chosen Item,
 * which opens a panel to choose another. The panel is a search box that starts
 * empty, so a chosen Item never filters the list, above every Item. A search
 * that isn't an Item's name or ID offers to add a new Item by that name.
 *
 * Put it in a wrapping flex row: the panel takes a line of its own below the
 * row's other fields.
 */
export function ItemDropdown({
	item,
	items,
	newItemId,
	open,
	onOpenChange,
	onChoose,
}: {
	item: RowItem;
	items: Item[];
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
				className={`${fieldClass()} flex w-80 max-w-full items-center gap-2 text-left`}
			>
				<ChosenItem item={item} items={items} newItemId={newItemId} />
				<svg
					viewBox="0 0 16 16"
					aria-hidden="true"
					className="size-4 shrink-0 text-gray-500"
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
					chosen={item}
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

/** What the field shows: "Name (ID)", a new Item's name and the ID it will get, or a prompt to choose. */
function ChosenItem({
	item,
	items,
	newItemId,
}: {
	item: RowItem;
	items: Item[];
	newItemId: (name: string) => ItemId;
}) {
	const { t } = useTranslation();
	const { nameAndIdOf } = useItemText(items);

	if (item === null) {
		return (
			<span className="min-w-0 flex-1 truncate text-gray-500">
				{t("recipe.chooseItem")}
			</span>
		);
	}
	if ("id" in item) {
		return (
			<span className="min-w-0 flex-1 truncate">{nameAndIdOf(item.id)}</span>
		);
	}
	return (
		<span className="flex min-w-0 flex-1 items-baseline gap-2">
			<span className="truncate">{item.newName.trim()}</span>
			<span className="shrink-0 rounded bg-amber-100 px-1 text-xs text-amber-800">
				{t("recipe.newItem")}
			</span>
			<span className="shrink-0 font-mono text-xs text-gray-500">
				{t("recipe.idInParentheses", { id: newItemId(item.newName) })}
			</span>
		</span>
	);
}

const entryClass =
	"flex w-full items-baseline justify-between gap-4 rounded px-2 py-1 text-left text-sm hover:bg-gray-100";

/**
 * The open dropdown: a search box and the Items it matches, with "+ New Item"
 * first when the search isn't an Item's name or ID. Enter in the search box
 * chooses the first Item that matches, or the new Item when none does, so
 * typing part of an ID doesn't add a new Item by mistake. That entry is
 * highlighted. Escape closes the panel.
 */
function ItemPanel({
	id,
	items,
	chosen,
	newItemId,
	onChoose,
	onClose,
}: {
	id: string;
	items: Item[];
	chosen: RowItem;
	newItemId: (name: string) => ItemId;
	onChoose: (item: RowItem) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const searchRef = useRef<HTMLInputElement>(null);
	const [search, setSearch] = useState("");
	const { items: listed, offersNewItem } = itemChoices(items, search);
	const name = search.trim();
	const [first] = listed;
	// What Enter chooses, once the player has typed something.
	const enterChoosesItem = name !== "" && first !== undefined;
	const enterChoosesNew = name !== "" && !first && offersNewItem;
	const onEnter: RowItem | undefined = enterChoosesItem
		? { id: first.id }
		: enterChoosesNew
			? { newName: name }
			: undefined;
	const enterClass = (chosenByEnter: boolean) =>
		chosenByEnter ? "ring-1 ring-inset ring-blue-400" : "";

	useEffect(() => searchRef.current?.focus(), []);

	return (
		<div
			id={id}
			className="order-last flex max-h-[200px] basis-full flex-col rounded border border-gray-300 bg-white p-2 shadow-sm"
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
				{offersNewItem && (
					<li>
						<button
							type="button"
							onClick={() => onChoose({ newName: name })}
							className={`${entryClass} ${enterClass(enterChoosesNew)} font-medium text-blue-700`}
						>
							{t("recipe.newItemOf", { name, id: newItemId(name) })}
						</button>
					</li>
				)}
				{listed.map((item) => {
					const shown = displayName(item);
					const isChosen =
						chosen !== null && "id" in chosen && chosen.id === item.id;
					return (
						<li key={item.id}>
							<button
								type="button"
								onClick={() => onChoose({ id: item.id })}
								aria-current={isChosen || undefined}
								className={`${entryClass} ${enterClass(enterChoosesItem && item === first)} ${isChosen ? "bg-blue-50 font-medium" : ""}`}
							>
								<span className="truncate">{shown}</span>
								{shown !== item.id && (
									<span className="shrink-0 font-mono text-xs text-gray-500">
										{item.id}
									</span>
								)}
							</button>
						</li>
					);
				})}
			</ul>
			{items.length === 0 && !offersNewItem && (
				<p className="px-2 py-1 text-sm text-gray-600">
					{t("recipe.typeNewItem")}
				</p>
			)}
		</div>
	);
}
