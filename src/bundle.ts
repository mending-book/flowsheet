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
 * `items` holds exactly the Items its Recipes use, in the order they were
 * first used.
 */
export interface Bundle {
	items: Item[];
	recipes: Recipe[];
}

export const emptyBundle: Bundle = { items: [], recipes: [] };

/** What the player sees for an Item: its display name, or its ID when the name is empty. */
export function displayName(item: Item): string {
	return item.name.trim() || item.id;
}

/** Adds `recipe` as a new Recipe, or replaces the Recipe at `index`. */
export function saveRecipe(
	bundle: Bundle,
	index: number | null,
	recipe: Recipe,
): Bundle {
	const recipes =
		index === null
			? [...bundle.recipes, recipe]
			: bundle.recipes.map((old, i) => (i === index ? recipe : old));
	return withRecipes(bundle, recipes);
}

export function deleteRecipe(bundle: Bundle, index: number): Bundle {
	return withRecipes(
		bundle,
		bundle.recipes.filter((_, i) => i !== index),
	);
}

export function renameItem(bundle: Bundle, id: ItemId, name: string): Bundle {
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === id ? { ...item, name } : item,
		),
	};
}

/**
 * Keeps `items` to exactly the Items the Recipes use: an Item no Recipe uses
 * any more is dropped, and a new one is added with an empty display name.
 */
function withRecipes(bundle: Bundle, recipes: Recipe[]): Bundle {
	const used = new Set(
		recipes.flatMap((recipe) =>
			[...recipe.ingredients, ...recipe.outputs].map((amount) => amount.item),
		),
	);
	const items = bundle.items.filter((item) => used.has(item.id));
	const known = new Set(items.map((item) => item.id));
	for (const id of used) {
		if (!known.has(id)) items.push({ id, name: "" });
	}
	return { items, recipes };
}
