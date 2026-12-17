import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
	displayName,
	type Ingredient,
	type Item,
	type ItemId,
	type ItemOrTag,
	nameAndId,
	type Output,
	type Recipe,
	type Tag,
	type Unit,
} from "./bundle";
import { formatAmount } from "./format";
import type { Fraction } from "./fraction";
import { itemIcon, tagIcon } from "./icon";

/** What is written: an Item, by its ID alone too, or a Tag. */
export type Written = ItemId | ItemOrTag;

/**
 * Writes the Bundle's Items, and amounts of them, as the player reads them.
 * Where an Ingredient can be written, `tags` are the Bundle's, and a Tag is
 * written as an Item is.
 */
export function useItemText(items: Item[], tags: Tag[] = []) {
	const { t } = useTranslation();
	return itemText(items, t, tags);
}

/** `useItemText` outside a component, writing with `t`. */
export function itemText(items: Item[], t: TFunction, tags: Tag[] = []) {
	const itemsById = new Map(items.map((item) => [item.id, item]));
	const tagsById = new Map(tags.map((tag) => [tag.id, tag]));

	const isTag = (of: Written) => typeof of !== "string" && "tag" in of;

	/** The Item or Tag `of` is. One that isn't listed yet has no name, and is counted in pieces. */
	const listed = (of: Written): Item => {
		const what = typeof of === "string" ? { item: of } : of;
		const [id, found] =
			"tag" in what
				? [what.tag, tagsById.get(what.tag)]
				: [what.item, itemsById.get(what.item)];
		return found ?? { id, name: "", unit: "pieces" };
	};

	const nameOf = (of: Written) => displayName(listed(of));

	/** An Item or a Tag where they are listed for choosing: its name and its ID. */
	const nameAndIdOf = (of: Written) => nameAndId(listed(of));

	/** How an Item or a Tag is counted. */
	const unitOf = (of: Written): Unit => listed(of).unit;

	/** The icon of an Item or a Tag. An Item that isn't listed yet gets its icon from the ID. */
	const iconOf = (of: Written) => (isTag(of) ? tagIcon : itemIcon(listed(of)));

	/** An amount of an Item or a Tag, in its unit, such as `3 × Stick` or `250 mB × Milk`. */
	const amountText = (amount: number | Fraction, of: Written) => {
		const values = {
			amount:
				typeof amount === "number" ? String(amount) : formatAmount(amount),
			item: nameOf(of),
		};
		return unitOf(of) === "mB"
			? t("recipe.fluidAmountOf", values)
			: t("recipe.amountOf", values);
	};

	/** An Output, with its chance when it is a Chance Output, such as `1 × Flint (25%)`. */
	const outputText = ({ item, amount, chance }: Output) =>
		chance === undefined
			? amountText(amount, item)
			: t("recipe.chanceOf", {
					amount: amountText(amount, item),
					chance: String(chance),
				});

	const recipeText = (recipe: Recipe) => {
		const list = (ingredients: Ingredient[]) =>
			ingredients.map((ingredient) =>
				amountText(ingredient.amount, ingredient),
			);
		return t("design.recipe", {
			machine: recipe.machine,
			ingredients:
				recipe.ingredients.length > 0
					? list(recipe.ingredients).join(" + ")
					: t("recipe.noIngredients"),
			outputs: recipe.outputs.map(outputText).join(" + "),
		});
	};

	return {
		nameOf,
		nameAndIdOf,
		unitOf,
		iconOf,
		amountText,
		outputText,
		recipeText,
	};
}
