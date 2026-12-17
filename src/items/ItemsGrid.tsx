import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addItem,
	type Bundle,
	changeItemId,
	changeTagId,
	displayName,
	type Item,
	type ItemId,
	nameAndId,
	searchItemsAndTags,
	type Tag,
	type TagId,
} from "../bundle";
import { PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { type Icon, itemIcon, tagIcon } from "../icon";
import { fieldClass } from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { ItemPopup } from "./ItemPopup";
import { startItemDrag } from "./itemDrag";
import { NewItemPopup } from "./NewItemPopup";
import { TagPopup } from "./TagPopup";

/**
 * The Items grid in the left panel: a search box, + to add an Item, and a tile
 * per Item and then per Tag, marked with `#`. An Item's tile opens its popup,
 * with the Recipes that make it and use it, and a Tag's its own. The search
 * matches a name or ID, ignoring case. An Item's tile can be dragged onto the
 * Targets to add one; a Tag's can't, as a Target is always of one Item.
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
	/** The Item or Tag whose popup is open, and what an Item's says when it opens, if anything. */
	const [shown, setShown] = useState<
		{ item: ItemId; notice?: string | undefined } | { tag: TagId } | null
	>(null);
	const found = searchItemsAndTags(bundle, search);
	const openItem =
		shown &&
		"item" in shown &&
		bundle.items.find((item) => item.id === shown.item);
	const openTag =
		shown && "tag" in shown && bundle.tags.find((tag) => tag.id === shown.tag);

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
			{found.length > 0 && (
				<ul className="grid grid-cols-3 gap-2">
					{found.map((each) =>
						"tag" in each ? (
							<li key={`tag ${each.tag.id}`}>
								<Tile
									of={each.tag}
									icon={tagIcon}
									onClick={() => setShown({ tag: each.tag.id })}
								/>
							</li>
						) : (
							<li key={`item ${each.item.id}`}>
								<Tile
									of={each.item}
									icon={itemIcon(each.item)}
									onClick={() => setShown({ item: each.item.id })}
									draggable
									onDragStart={(event) => {
										startItemDrag(event, each.item.id);
										onDragItem(each.item.id);
									}}
									onDragEnd={() => onDragItem(null)}
								/>
							</li>
						),
					)}
				</ul>
			)}
			{addingItem && (
				<NewItemPopup
					items={bundle.items}
					onAdd={(item) => {
						edit((bundle) => addItem(bundle, item));
						setAddingItem(false);
						setShown({ item: item.id });
					}}
					onOpenItem={(id, notice) => {
						setAddingItem(false);
						setShown({ item: id, notice });
					}}
					onClose={() => setAddingItem(false)}
				/>
			)}
			{openItem && (
				<ItemPopup
					item={openItem}
					bundle={bundle}
					edit={edit}
					notice={shown.notice}
					onChangeId={(to) => {
						edit((bundle) => changeItemId(bundle, openItem.id, to));
						// The ID can apply as the popup closes, when its field loses the
						// focus; a closed popup stays closed.
						setShown((shown) =>
							shown && "item" in shown ? { ...shown, item: to } : shown,
						);
					}}
					onOpenTag={(tag) => setShown({ tag })}
					onClose={() => setShown(null)}
				/>
			)}
			{openTag && (
				<TagPopup
					tag={openTag}
					bundle={bundle}
					edit={edit}
					onChangeId={(to) => {
						edit((bundle) => changeTagId(bundle, openTag.id, to));
						setShown((shown) =>
							shown && "tag" in shown ? { tag: to } : shown,
						);
					}}
					onOpenItem={(item) => setShown({ item })}
					onClose={() => setShown(null)}
				/>
			)}
		</section>
	);
}

/** The square tile of an Item or a Tag: its icon over its name. */
function Tile({
	of,
	icon,
	...button
}: { of: Item | Tag; icon: Icon } & ComponentProps<"button">) {
	return (
		<button
			{...button}
			type="button"
			title={nameAndId(of)}
			aria-label={nameAndId(of)}
			className="block aspect-square w-full overflow-hidden rounded-md border border-line bg-surface hover:bg-hover"
		>
			{/* Fills the tile: Firefox starts dragging a button only from its content. */}
			<span className="flex size-full flex-col items-center justify-center gap-1 p-1">
				<IconTile icon={icon} size={32} />
				<span className="line-clamp-2 text-center text-[11px] leading-tight [overflow-wrap:anywhere]">
					{displayName(of)}
				</span>
			</span>
		</button>
	);
}
