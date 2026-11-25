/** A Minecraft ID, such as `create:brass_ingot`. */
export type ItemId = string;

export interface Item {
	id: ItemId;
	/** The name the player gave the Item. Empty shows the ID instead. */
	name: string;
}

export interface Ingredient {
	item: ItemId;
	amount: number;
}

export interface Output {
	item: ItemId;
	amount: number;
}

export interface Recipe {
	/** Named in the player's own words, such as "Mixing (Heated)". */
	machine: string;
	ingredients: Ingredient[];
	outputs: Output[];
}

/**
 * The app's single internal representation of a Bundle.
 * `items` lists every Item its Recipes use, and any other Item the player
 * added, in the order they were added. An Item stays listed when no Recipe
 * uses it any more, until the player deletes it.
 */
export interface Bundle {
	items: Item[];
	recipes: Recipe[];
}

export const emptyBundle: Bundle = { items: [], recipes: [] };

/** Whether `id` is a Minecraft ID: `namespace:path`, in lowercase. */
export function isItemId(id: string): boolean {
	return /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);
}

/** Whether `amount` can be the amount of an Ingredient or an Output: a whole number above 0. */
export function isAmount(amount: number): boolean {
	return Number.isSafeInteger(amount) && amount > 0;
}

/** What the player sees for an Item: its display name, or its ID when the name is empty. */
export function displayName(item: Item): string {
	return item.name.trim() || item.id;
}

export function addRecipe(bundle: Bundle, recipe: Recipe): Bundle {
	return withRecipes(bundle, [...bundle.recipes, recipe]);
}

/** Puts `recipe` in place of the Recipe at `index`. */
export function replaceRecipe(
	bundle: Bundle,
	index: number,
	recipe: Recipe,
): Bundle {
	return withRecipes(
		bundle,
		bundle.recipes.map((old, i) => (i === index ? recipe : old)),
	);
}

/** Removes the Recipe at `index`. */
export function deleteRecipe(bundle: Bundle, index: number): Bundle {
	return withRecipes(
		bundle,
		bundle.recipes.filter((_, i) => i !== index),
	);
}

/** Adds `item` to the Bundle's Items, unless an Item with its ID is listed already. */
export function addItem(bundle: Bundle, item: Item): Bundle {
	if (bundle.items.some(({ id }) => id === item.id)) return bundle;
	return { ...bundle, items: [...bundle.items, item] };
}

/** Changes an Item's display name. */
export function renameItem(bundle: Bundle, id: ItemId, name: string): Bundle {
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === id ? { ...item, name } : item,
		),
	};
}

/** Removes an Item, unless a Recipe uses it. */
export function deleteItem(bundle: Bundle, id: ItemId): Bundle {
	if (usedItems(bundle.recipes).has(id)) return bundle;
	return { ...bundle, items: bundle.items.filter((item) => item.id !== id) };
}

/** The Items `recipes` use, as Ingredients or Outputs, in the order they're first used. */
export function usedItems(recipes: Recipe[]): Set<ItemId> {
	return new Set(
		recipes.flatMap((recipe) =>
			[...recipe.ingredients, ...recipe.outputs].map(({ item }) => item),
		),
	);
}

/**
 * Puts `recipes` in the Bundle. An Item they use that isn't listed yet is
 * added with an empty display name. Items they no longer use stay listed.
 */
function withRecipes(bundle: Bundle, recipes: Recipe[]): Bundle {
	const items = [...bundle.items];
	const known = new Set(items.map((item) => item.id));
	for (const id of usedItems(recipes)) {
		if (!known.has(id)) items.push({ id, name: "" });
	}
	return { items, recipes };
}
