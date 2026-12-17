import {
	type FlowsheetSetup,
	type Item,
	type ItemId,
	type Mode,
	parseTargetAmount,
	type RateUnit,
} from "../bundle";
import { type NamedItem, newItemIds } from "../recipes/recipeDraft";

/** A Target as the player is typing it in the New Flowsheet popup. */
export interface TargetDraft {
	/** One of the Bundle's Items, or a new Item the player named, added on Create. */
	item: NamedItem;
	amount: string;
}

/** A Flowsheet as the player is setting it up in the New Flowsheet popup. */
export interface FlowsheetDraft {
	name: string;
	mode: Mode;
	rateUnit: RateUnit;
	targets: TargetDraft[];
}

/** What Create gives: the Flowsheet's setup, and the new Items its Targets name. */
export interface CreatedFlowsheet {
	setup: FlowsheetSetup;
	newItems: Item[];
}

/**
 * The ID each new Item the Targets of `draft` name gets, for a Bundle that
 * has `items`: made from its name, as in the Recipe editor (`newItemIds`).
 */
export function newTargetItemIds(
	items: Item[],
	draft: FlowsheetDraft,
): (name: string) => ItemId {
	return newItemIds(
		items,
		draft.targets.map(({ item }) => item),
	);
}

/**
 * The Flowsheet the player set up in `draft`, for a Bundle that has `items`,
 * with the new Items its Targets name (`newTargetItemIds`); or the indexes of
 * the Targets whose amount can't be a Target's in its mode
 * (`parseTargetAmount`).
 */
export function flowsheetFromDraft(
	items: Item[],
	draft: FlowsheetDraft,
): CreatedFlowsheet | { problems: number[] } {
	const { name, mode, rateUnit } = draft;
	const idOf = newTargetItemIds(items, draft);
	const problems: number[] = [];
	const newItems = new Map<ItemId, Item>();
	const targets = draft.targets.flatMap(({ item, amount }, index) => {
		const parsed = parseTargetAmount(amount, mode);
		if (!parsed) {
			problems.push(index);
			return [];
		}
		if ("id" in item) return [{ item: item.id, amount: parsed }];
		const id = idOf(item.newName);
		if (!newItems.has(id)) {
			newItems.set(id, { id, name: item.newName.trim(), unit: "pieces" });
		}
		return [{ item: id, amount: parsed }];
	});
	if (problems.length > 0) return { problems };
	return {
		setup: { name: name.trim(), mode, rateUnit, targets },
		newItems: [...newItems.values()],
	};
}

/**
 * The Targets of `targets` that are of one of `items`, or of a new Item, in
 * order: those left once a Preset whose Items they were of is gone.
 */
export function targetsOfItems(
	targets: TargetDraft[],
	items: Item[],
): TargetDraft[] {
	const ids = new Set(items.map(({ id }) => id));
	return targets.filter(({ item }) => !("id" in item) || ids.has(item.id));
}
