import {
	displayName,
	type Ingredient,
	type Item,
	type ItemId,
	idFromName,
	isAmount,
	isChance,
	isItemName,
	type Output,
	parseAmount,
	parseChance,
	type Recipe,
	searchByNameOrId,
	type Tag,
	type TagId,
} from "../bundle";

/**
 * An Item the player names in a form or a popup: one of the Bundle's Items, or
 * a new Item by the name they typed. A form adds it when it is saved, a Tag's
 * popup at once.
 */
export type NamedItem = { id: ItemId } | { newName: string };

/** A Tag the player names for an Item to join: one of the Bundle's, or a new one by the name they typed. */
export type NamedTag = { id: TagId } | { newName: string };

/** The Item a row of the Recipe editor names, or none yet. */
export type RowItem = NamedItem | null;

/** What an Ingredient row names: an Item, or a Tag the Recipe has already. */
export type RowItemOrTag = RowItem | { tag: TagId };

/** An Ingredient as the player is typing it. */
export interface IngredientRow {
	item: RowItemOrTag;
	amount: string;
}

/** An Output as the player is typing it, with its chance in percent. */
export interface OutputRow {
	item: RowItem;
	amount: string;
	chance: string;
}

/** A Recipe as the player is typing it in the Recipe editor. */
export interface RecipeDraft {
	machine: string;
	ingredients: IngredientRow[];
	outputs: OutputRow[];
}

/** What saving a draft gives: the Recipe, and the new Items its rows name. */
export interface SavedDraft {
	recipe: Recipe;
	newItems: Item[];
}

/** Which rows of a draft: its Ingredients or its Outputs. */
export type RowKind = "ingredients" | "outputs";

/**
 * Why a draft can't be saved: it has no Machine; the row at `index` of `rows`
 * has an amount that isn't a whole number, 1 or more; or the Output at
 * `index` has a chance that isn't from 0 to 100%; or every Output row is left
 * out.
 */
export type DraftProblem =
	| { problem: "machine" }
	| { problem: "amount"; rows: RowKind; index: number }
	| { problem: "chance"; index: number }
	| { problem: "output" };

/**
 * Why a row is left out of the saved Recipe: it names no Item, its amount is
 * 0, or its chance is 0%.
 */
export type LeftOutReason = "item" | "amount" | "chance";

/** A row as saving reads it: what it saves, why it is left out, or what is wrong with it. */
type RowReading =
	| { kept: Ingredient | Output }
	| { leftOut: LeftOutReason }
	| { wrong: ("amount" | "chance")[] };

/**
 * The Recipe the player typed in `draft`, for a Bundle that has `items`, or
 * why it can't be saved.
 */
export function recipeFromDraft(
	items: Item[],
	draft: RecipeDraft,
): SavedDraft | { problems: DraftProblem[] } {
	const problems: DraftProblem[] = [];
	const machine = draft.machine.trim();
	if (!machine) problems.push({ problem: "machine" });

	const idOf = newItemIds(items, rowItems(draft));
	const newItems = new Map<ItemId, Item>();
	const read = (rows: RowKind, drafted: (IngredientRow | OutputRow)[]) =>
		drafted.flatMap((row, index): (Ingredient | Output)[] => {
			const reading = readRow(row, idOf);
			if ("kept" in reading) {
				if (row.item && "newName" in row.item) {
					const id = idOf(row.item.newName);
					const name = row.item.newName.trim();
					if (!newItems.has(id)) newItems.set(id, { id, name, unit: "pieces" });
				}
				return [reading.kept];
			}
			if ("wrong" in reading) {
				for (const wrong of reading.wrong) {
					problems.push(
						wrong === "amount"
							? { problem: "amount", rows, index }
							: { problem: "chance", index },
					);
				}
			}
			return [];
		});
	const ingredients: Ingredient[] = read("ingredients", draft.ingredients);
	// An Output row never names a Tag.
	const outputs = read("outputs", draft.outputs).filter((use) => "item" in use);
	if (draft.outputs.every((row) => leftOut(row) !== null)) {
		problems.push({ problem: "output" });
	}

	if (problems.length > 0) return { problems };
	return {
		recipe: { machine, ingredients, outputs },
		newItems: [...newItems.values()],
	};
}

/**
 * The ID of each new Item that `named` names, made from its name
 * (`idFromName`) so that it is unique among `items` and the other new Items.
 * Names that make the same ID before any `_2`, such as "Bamboo" and "bamboo",
 * name one new Item. A name `named` doesn't have yet gets the ID it would get
 * if it came next.
 */
export function newItemIds(
	items: Item[],
	named: RowItem[],
): (name: string) => ItemId {
	const made = new Map<ItemId, ItemId>();
	const taken = [...items];
	const idOf = (name: string) =>
		made.get(idFromName([], name)) ?? idFromName(taken, name);
	for (const item of named) {
		const key = item && "newName" in item ? idFromName([], item.newName) : "";
		if (item && "newName" in item && key && !made.has(key)) {
			const id = idFromName(taken, item.newName);
			made.set(key, id);
			taken.push({ id, name: item.newName, unit: "pieces" });
		}
	}
	return idOf;
}

/** The Items the rows of `draft` name, Ingredients first. */
export function rowItems(draft: RecipeDraft): RowItem[] {
	return [...draft.ingredients, ...draft.outputs].flatMap(({ item }) =>
		item && "tag" in item ? [] : [item],
	);
}

/**
 * Why `row` is left out of the saved Recipe, or null when it isn't: also
 * while its amount or chance has a problem to fix.
 */
export function leftOut(row: IngredientRow | OutputRow): LeftOutReason | null {
	const reading = readRow(row, () => "");
	return "leftOut" in reading ? reading.leftOut : null;
}

/** How saving reads `row`, giving a new Item the ID `idOf` its name. */
function readRow(
	row: IngredientRow | OutputRow,
	idOf: (name: string) => ItemId,
): RowReading {
	const { item } = row;
	if (item === null || ("newName" in item && !isItemName(item.newName))) {
		return { leftOut: "item" };
	}
	const amount = amountOf(row.amount);
	const chance = "chance" in row ? chanceOf(row.chance) : "always";
	if (amount === 0) return { leftOut: "amount" };
	if (chance === 0) return { leftOut: "chance" };
	const wrong = [
		...(amount === null ? (["amount"] as const) : []),
		...(chance === null ? (["chance"] as const) : []),
	];
	if (amount === null || chance === null) return { wrong };
	if ("tag" in item) return { kept: { tag: item.tag, amount } };
	const id = "id" in item ? item.id : idOf(item.newName);
	return {
		kept:
			chance === "always" ? { item: id, amount } : { item: id, amount, chance },
	};
}

/**
 * The amount the player typed as `text`: 1 when it is empty, 0 for a row to
 * leave out, and null when it is anything but a whole number.
 */
function amountOf(text: string): number | null {
	if (text.trim() === "") return 1;
	const amount = parseAmount(text);
	return amount === 0 || isAmount(amount) ? amount : null;
}

/**
 * The chance the player typed as `text`, in percent: "always" when it is
 * empty or 100, 0 for a row to leave out, and null when it is anything but a
 * percentage from 0 to 100.
 */
function chanceOf(text: string): number | "always" | null {
	if (text.trim() === "") return "always";
	const chance = parseChance(text);
	if (chance === 0) return 0;
	if (chance === 100) return "always";
	return isChance(chance) ? chance : null;
}

/**
 * What a list to choose from shows for `search`: those of `listed`, the
 * Bundle's Items or its Tags, that it finds (`searchByNameOrId`), without
 * those whose ID is in `except`, such as the Items a Tag has already; and
 * whether it offers a new one by that name, which it does unless the search is
 * the name or ID of any of `listed`, also in `except`, ignoring case.
 *
 * `onEnter` is what Enter in the search box chooses: the first one shown, or
 * a new one when the search finds none at all, so typing part of an ID doesn't
 * add a new one by mistake. Null while the search is empty, or when all it
 * finds is in `except`.
 */
export function searchChoices<T extends Item | Tag>(
	listed: T[],
	search: string,
	except: string[] = [],
): {
	found: T[];
	offersNew: boolean;
	onEnter: { id: string } | { newName: string } | null;
} {
	const name = search.trim();
	const matching = searchByNameOrId(listed, search);
	const [closest] = matching;
	const isSearched =
		closest !== undefined &&
		[displayName(closest), closest.id].some(
			(text) => text.toLowerCase() === name.toLowerCase(),
		);
	const found = matching.filter(({ id }) => !except.includes(id));
	const [first] = found;
	const choice = first ? { id: first.id } : closest ? null : { newName: name };
	return {
		found,
		offersNew: name !== "" && !isSearched,
		onEnter: name === "" ? null : choice,
	};
}
