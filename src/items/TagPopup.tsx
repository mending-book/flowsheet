import { useTranslation } from "react-i18next";
import { AskBeforeDelete } from "../AskBeforeDelete";
import {
	addItem,
	addItemToTag,
	type Bundle,
	deleteTag,
	displayName,
	type ItemId,
	idFromName,
	removeItemFromTag,
	renameTag,
	setTagUnit,
	type Tag,
	type TagId,
	tagIdProblem,
	toTagId,
} from "../bundle";
import { IconTile } from "../IconTile";
import { tagIcon } from "../icon";
import { Popup } from "../Popup";
import { ItemPanel } from "../recipes/ItemDropdown";
import type { NamedItem } from "../recipes/recipeDraft";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { ChipRow } from "./ChipRow";
import { NameIdUnitFields } from "./NameIdUnitFields";

/**
 * A Tag's popup: its name, ID, and unit to change, and its Items, to open,
 * take out, and add to, also new ones. The Tag can be deleted, after one
 * warning.
 */
export function TagPopup({
	tag,
	bundle,
	edit,
	onChangeId,
	onOpenItem,
	onClose,
}: {
	tag: Tag;
	bundle: Bundle;
	edit: Edit;
	/** Changes the Tag's ID to `to`, which no other Tag has. */
	onChangeId: (to: TagId) => void;
	/** Opens the Item `id`'s popup in place of this one. */
	onOpenItem: (id: ItemId) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(bundle.items, bundle.tags);
	const name = displayName(tag);

	const idProblem = (id: TagId) => {
		switch (tagIdProblem(bundle.tags, id, tag.id)) {
			case "taken":
				return t("tags.idTaken", { tag: nameOf({ tag: id }) });
			case "invalid":
				return t("tags.needsId");
			case null:
				return null;
		}
	};

	/** Puts an Item in the Tag. A new one is counted in pieces, as in a Recipe. */
	const put = (chosen: NamedItem) =>
		edit((bundle) => {
			if ("id" in chosen) return addItemToTag(bundle, tag.id, chosen.id);
			const id = idFromName(bundle.items, chosen.newName);
			return addItemToTag(
				addItem(bundle, { id, name: chosen.newName, unit: "pieces" }),
				tag.id,
				id,
			);
		});

	return (
		<Popup
			title={name}
			icon={<IconTile icon={tagIcon} size={44} />}
			subtitle={
				<p className="font-mono text-xs break-all text-muted">{tag.id}</p>
			}
			onClose={onClose}
		>
			<NameIdUnitFields
				of={tag}
				needsName={t("tags.needsName")}
				toId={toTagId}
				idProblem={idProblem}
				onRename={(name) => edit((bundle) => renameTag(bundle, tag.id, name))}
				onChangeId={onChangeId}
				onSetUnit={(unit) => edit((bundle) => setTagUnit(bundle, tag.id, unit))}
			/>
			<ChipRow
				label={t("items.heading")}
				chips={tag.items.map((item) => ({ item }))}
				bundle={bundle}
				onOpen={({ item }) => onOpenItem(item)}
				removeLabel={(item) => t("tags.takeOut", { item, tag: name })}
				onRemove={({ item }) =>
					edit((bundle) => removeItemFromTag(bundle, tag.id, item))
				}
				addLabel={t("items.add")}
				panel={(props) => (
					<ItemPanel
						{...props}
						items={bundle.items}
						except={tag.items}
						chosen={null}
						newItemId={(name) => idFromName(bundle.items, name)}
						onChoose={(chosen) => {
							put(chosen);
							props.onClose();
						}}
					/>
				)}
			/>
			<div className="border-t border-line pt-4">
				<AskBeforeDelete
					label={t("tags.delete")}
					question={t("tags.deleteQuestion", { tag: name })}
					consequence={t("tags.deleteConsequence")}
					onDelete={() => {
						edit((bundle) => deleteTag(bundle, tag.id));
						onClose();
					}}
				/>
			</div>
		</Popup>
	);
}
