import {
	type Item,
	type ItemId,
	ingredientKey,
	type Recipe,
	type Tag,
	type TagId,
} from "../bundle";
import type { Preset } from "./preset";

/**
 * Everything in `presets`, as a new Bundle starts with it (ADR-0013). Items
 * with the same ID become one, with the name and unit of the Preset given
 * first. Tags with the same ID become one with the Items of all, and the first
 * one's name and unit. A Recipe exactly like one of an earlier Preset is kept
 * once; a Preset's own are copied as it has them. An Item's Default Recipe is
 * the one chosen by the first Preset that chose one for it.
 */
export function mergePresets(presets: Preset[]): Preset {
	const recipes: Recipe[] = [];
	/** The place among `recipes` of each Recipe of the Presets merged so far, by `recipeKey`. */
	const places = new Map<string, number>();
	const items = new Map<ItemId, Item>();
	const tags = new Map<TagId, Tag>();

	for (const preset of presets) {
		const added = new Map<string, number>();
		/** Where each of the Preset's Recipes is among all. */
		const placeOf = preset.recipes.map((recipe) => {
			const key = recipeKey(recipe);
			const earlier = places.get(key);
			if (earlier !== undefined) return earlier;
			const place = recipes.push(recipe) - 1;
			if (!added.has(key)) added.set(key, place);
			return place;
		});
		for (const [key, place] of added) places.set(key, place);

		for (const { chosenRecipe, ...item } of preset.items) {
			const first: Item = items.get(item.id) ?? item;
			const chosen =
				chosenRecipe === undefined ? undefined : placeOf[chosenRecipe];
			items.set(
				item.id,
				first.chosenRecipe === undefined && chosen !== undefined
					? { ...first, chosenRecipe: chosen }
					: first,
			);
		}
		for (const tag of preset.tags) {
			const first = tags.get(tag.id);
			tags.set(
				tag.id,
				first
					? { ...first, items: [...new Set([...first.items, ...tag.items])] }
					: tag,
			);
		}
	}

	return {
		items: [...items.values()],
		tags: [...tags.values()],
		recipes,
	};
}

/**
 * Names `recipe` in text, unlike any Recipe that isn't exactly alike: its
 * Machine, and each of its Ingredients and Outputs, in order.
 */
function recipeKey({ machine, ingredients, outputs }: Recipe): string {
	return JSON.stringify([
		machine,
		ingredients.map((ingredient) => [
			ingredientKey(ingredient),
			ingredient.amount,
		]),
		outputs.map(({ item, amount, chance }) => [item, amount, chance ?? null]),
	]);
}
