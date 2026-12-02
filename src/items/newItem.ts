import {
	displayName,
	type Item,
	type ItemId,
	idFromName,
	isItemName,
	itemIdProblem,
	type Unit,
} from "../bundle";

/** A new Item as the player is typing it in the New Item popup. */
export interface NewItemDraft {
	name: string;
	/** The ID the player typed: empty to make one from the name. */
	id: string;
	unit: Unit;
}

/** What Add Item does: asks for a name, opens another Item, or adds one. */
export type NewItemOutcome =
	| { problem: "name" }
	| { existing: ItemId }
	| { add: Item };

/**
 * What Add Item does with `draft`, for a Bundle that has `items`: asks for a
 * name; opens the Item that has the typed ID instead; or adds the Item, with
 * an ID made from its name when none is typed (`idFromName`), even when
 * another Item has its name.
 */
export function newItemOutcome(
	items: Item[],
	draft: NewItemDraft,
): NewItemOutcome {
	const name = draft.name.trim();
	if (!isItemName(name)) return { problem: "name" };
	const typed = draft.id.trim();
	if (itemIdProblem(items, typed) === "taken") return { existing: typed };
	return {
		add: { id: typed || idFromName(items, name), name, unit: draft.unit },
	};
}

/**
 * The first of `items` whose display name is `name`, ignoring case and the
 * spaces around it, which the New Item popup points out. Missing when none is,
 * or `name` is empty.
 */
export function sameNamedItem(items: Item[], name: string): Item | undefined {
	const named = name.trim().toLowerCase();
	if (named === "") return undefined;
	return items.find((item) => displayName(item).toLowerCase() === named);
}
