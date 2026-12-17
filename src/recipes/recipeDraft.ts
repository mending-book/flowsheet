import {
	type Bundle,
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
	searchItemsAndTags,
	type Tag,
	type TagId,
	tagIdFromName,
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

/**
 * What an Ingredient row names: an Item, one of the Bundle's Tags, a new Tag
 * by the name the player typed, which is added when the Recipe is saved, or
 * nothing yet.
 */
export type RowItemOrTag = RowItem | { tag: TagId } | { newTag: string };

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

/** What saving a draft gives: the Recipe, and the new Items and Tags its rows name. */
export interface SavedDraft {
	recipe: Recipe;
	newItems: Item[];
	newTags: Tag[];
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
 * The Recipe the player typed in `draft`, for a Bundle that has `items` and
 * `tags`, or why it can't be saved.
 */
export function recipeFromDraft(
	{ items, tags }: Pick<Bundle, "items" | "tags">,
	draft: RecipeDraft,
): SavedDraft | { problems: DraftProblem[] } {
	const problems: DraftProblem[] = [];
	const machine = draft.machine.trim();
	if (!machine) problems.push({ problem: "machine" });

	const ids: NewIds = {
		item: newItemIds(items, rowItems(draft)),
		tag: newTagIds(tags, draft),
	};
	const newItems = new Map<ItemId, Item>();
	const newTags = new Map<TagId, Tag>();
	const read = (rows: RowKind, drafted: (IngredientRow | OutputRow)[]) =>
		drafted.flatMap((row, index): (Ingredient | Output)[] => {
			const reading = readRow(row, ids);
			if ("kept" in reading) {
				const { item } = row;
				if (item && "newName" in item) {
					const id = ids.item(item.newName);
					const name = item.newName.trim();
					if (!newItems.has(id)) newItems.set(id, { id, name, unit: "pieces" });
				}
				if (item && "newTag" in item) {
					const id = ids.tag(item.newTag);
					const name = item.newTag.trim();
					if (!newTags.has(id)) {
						newTags.set(id, { id, name, unit: "pieces", items: [] });
					}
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
		newTags: [...newTags.values()],
	};
}

/**
 * The draft of the saved `recipe`, as the Recipe editor opens it: a row for
 * each Ingredient, Item or Tag, and each Output, with its amount and chance.
 * A Recipe without Ingredients gets an empty row to fill in, which is left
 * out while it names nothing.
 */
export function draftFromRecipe(recipe: Recipe): RecipeDraft {
	const ingredients = recipe.ingredients.map(
		(ingredient): IngredientRow => ({
			item:
				"tag" in ingredient ? { tag: ingredient.tag } : { id: ingredient.item },
			amount: String(ingredient.amount),
		}),
	);
	return {
		machine: recipe.machine,
		ingredients:
			ingredients.length > 0 ? ingredients : [{ item: null, amount: "" }],
		outputs: recipe.outputs.map(({ item, amount, chance }) => ({
			item: { id: item },
			amount: String(amount),
			chance: chance === undefined ? "" : String(chance),
		})),
	};
}

/** The IDs that new Items and new Tags get, by the names the player typed. */
interface NewIds {
	item: (name: string) => ItemId;
	tag: (name: string) => TagId;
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
	return newIds(
		items,
		named.flatMap((item) => (item && "newName" in item ? [item.newName] : [])),
		idFromName,
	);
}

/**
 * The ID of each new Tag that the Ingredient rows of `draft` name, made from
 * its name (`tagIdFromName`) so that it is unique among `tags` and the other
 * new Tags, as `newItemIds` makes them for new Items.
 */
export function newTagIds(
	tags: Tag[],
	draft: RecipeDraft,
): (name: string) => TagId {
	return newIds(
		tags,
		draft.ingredients.flatMap(({ item }) =>
			item && "newTag" in item ? [item.newTag] : [],
		),
		tagIdFromName,
	);
}

/**
 * The ID of each new one that `names` name, made by `idFrom` so that it is
 * unique among `listed` and the other new ones. Names that make the same ID
 * before any `_2` name one new one. A name `names` doesn't have yet gets the
 * ID it would get if it came next.
 */
function newIds(
	listed: { id: string }[],
	names: string[],
	idFrom: (listed: { id: string }[], name: string) => string,
): (name: string) => string {
	const made = new Map<string, string>();
	const taken = [...listed];
	for (const name of names) {
		const key = idFrom([], name);
		if (key && !made.has(key)) {
			const id = idFrom(taken, name);
			made.set(key, id);
			taken.push({ id });
		}
	}
	return (name) => made.get(idFrom([], name)) ?? idFrom(taken, name);
}

/** The Items the rows of `draft` name, Ingredients first. */
export function rowItems(draft: RecipeDraft): RowItem[] {
	return [...draft.ingredients, ...draft.outputs].flatMap(({ item }) =>
		namesTag(item) ? [] : [item],
	);
}

/**
 * Whether a row names a Tag, one of the Bundle's or a new one, as only an
 * Ingredient row can.
 */
export function namesTag(
	item: RowItemOrTag,
): item is { tag: TagId } | { newTag: string } {
	return item !== null && ("tag" in item || "newTag" in item);
}

/**
 * Why `row` is left out of the saved Recipe, or null when it isn't: also
 * while its amount or chance has a problem to fix.
 */
export function leftOut(row: IngredientRow | OutputRow): LeftOutReason | null {
	const reading = readRow(row, { item: () => "", tag: () => "" });
	return "leftOut" in reading ? reading.leftOut : null;
}

/** How saving reads `row`, giving a new Item or Tag the ID `ids` gives its name. */
function readRow(row: IngredientRow | OutputRow, ids: NewIds): RowReading {
	const { item } = row;
	if (
		item === null ||
		("newName" in item && !isItemName(item.newName)) ||
		("newTag" in item && !isItemName(item.newTag))
	) {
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
	if ("newTag" in item) return { kept: { tag: ids.tag(item.newTag), amount } };
	const id = "id" in item ? item.id : ids.item(item.newName);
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

/**
 * What the list to choose an Ingredient from shows for `search`: the Items
 * and then the Tags that it finds (`searchItemsAndTags`); and whether it
 * offers a new Item and a new Tag by that name, which it does unless the
 * search is the name or ID of an Item or a Tag, ignoring case.
 *
 * `onEnter` is what Enter in the search box chooses: the first one found, or
 * a new Item when the search finds none. Null while the search is empty.
 */
export function ingredientChoices(
	listed: Pick<Bundle, "items" | "tags">,
	search: string,
): {
	found: ({ item: Item } | { tag: Tag })[];
	offersNew: boolean;
	onEnter: { id: ItemId } | { tag: TagId } | { newName: string } | null;
} {
	const name = search.trim();
	const found = searchItemsAndTags(listed, search);
	const [first] = found;
	const choice =
		first === undefined
			? { newName: name }
			: "item" in first
				? { id: first.item.id }
				: { tag: first.tag.id };
	return {
		found,
		offersNew:
			searchChoices(listed.items, search).offersNew &&
			searchChoices(listed.tags, search).offersNew,
		onEnter: name === "" ? null : choice,
	};
}
