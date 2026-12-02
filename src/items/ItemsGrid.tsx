import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addItem,
	type Bundle,
	changeItemId,
	displayName,
	type ItemId,
	nameAndId,
	searchItems,
} from "../bundle";
import { PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { itemIcon } from "../icon";
import { fieldClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { ItemPopup } from "./ItemPopup";
import { startItemDrag } from "./itemDrag";
import { NewItemPopup } from "./NewItemPopup";

/**
 * The Items grid in the left panel: a search box, + to add an Item, and a tile
 * per Item, which opens the Item's popup with the Recipes that make it and use
 * it. The search matches an Item's name or ID, ignoring case. A tile can be
 * dragged onto the Targets to add one.
 */
export function ItemsGrid({
	bundle,
	edit,
	onDragItem,
}: {
	bundle: Bundle;
	edit: Edit;
	/** Says which Item's tile the player starts dragging, and null when they let go. */
	onDragItem: (item: ItemId | null) => void;
}) {
	const { t } = useTranslation();
	const [search, setSearch] = useState("");
	const [addingItem, setAddingItem] = useState(false);
	/** The Item whose popup is open, and what the popup says when it opens, if anything. */
	const [shown, setShown] = useState<{
		id: ItemId;
		notice?: string | undefined;
	} | null>(null);
	const found = searchItems(bundle.items, search);
	const openItem = bundle.items.find((item) => item.id === shown?.id);

	return (
		<section aria-labelledby="items-heading" className="space-y-3 p-4">
			<h2 id="items-heading" className="text-base font-semibold">
				{t("items.heading")}
			</h2>
			<div className="flex gap-2">
				<input
					type="search"
					value={search}
					onChange={(event) => setSearch(event.target.value)}
					placeholder={t("items.search")}
					aria-label={t("items.search")}
					autoCapitalize="none"
					autoCorrect="off"
					spellCheck={false}
					className={`${fieldClass()} min-w-0 flex-1`}
				/>
				<button
					type="button"
					onClick={() => setAddingItem(true)}
					aria-label={t("items.add")}
					title={t("items.add")}
					className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent hover:bg-accent-hover"
				>
					<PlusGlyph />
				</button>
			</div>
			{bundle.items.length === 0 ? (
				<p className="text-sm text-muted">{t("items.empty")}</p>
			) : found.length === 0 ? (
				<p className="text-sm text-muted">{t("items.noMatch")}</p>
			) : (
				<ul className="grid grid-cols-3 gap-2">
					{found.map((item) => (
						<li key={item.id}>
							<button
								type="button"
								onClick={() => setShown({ id: item.id })}
								draggable
								onDragStart={(event) => {
									startItemDrag(event, item.id);
									onDragItem(item.id);
								}}
								onDragEnd={() => onDragItem(null)}
								title={nameAndId(item)}
								aria-label={nameAndId(item)}
								className="block aspect-square w-full overflow-hidden rounded-md border border-line bg-surface hover:bg-hover"
							>
								{/* Fills the tile: Firefox starts dragging a button only from its content. */}
								<span className="flex size-full flex-col items-center justify-center gap-1 p-1">
									<IconTile icon={itemIcon(item)} size={32} />
									<span className="line-clamp-2 text-center text-[11px] leading-tight [overflow-wrap:anywhere]">
										{displayName(item)}
									</span>
								</span>
							</button>
						</li>
					))}
				</ul>
			)}
			{addingItem && (
				<NewItemPopup
					items={bundle.items}
					onAdd={(item) => {
						edit((bundle) => addItem(bundle, item));
						setAddingItem(false);
						setShown({ id: item.id });
					}}
					onOpenItem={(id, notice) => {
						setAddingItem(false);
						setShown({ id, notice });
					}}
					onClose={() => setAddingItem(false)}
				/>
			)}
			{openItem && (
				<ItemPopup
					item={openItem}
					bundle={bundle}
					edit={edit}
					notice={shown?.notice}
					onChangeId={(to) => {
						edit((bundle) => changeItemId(bundle, openItem.id, to));
						// The ID can apply as the popup closes, when its field loses the
						// focus; a closed popup stays closed.
						setShown((shown) => shown && { ...shown, id: to });
					}}
					onClose={() => setShown(null)}
				/>
			)}
		</section>
	);
}
