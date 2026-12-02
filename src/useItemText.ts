import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
	displayName,
	type Ingredient,
	type Item,
	type ItemId,
	nameAndId,
	type Output,
	type Recipe,
	type Stream,
	type Unit,
} from "./bundle";
import { formatAmount } from "./format";
import type { Fraction } from "./fraction";
import { itemIcon } from "./icon";

/** Writes the Bundle's Items, and amounts of them, as the player reads them. */
export function useItemText(items: Item[]) {
	const { t } = useTranslation();
	return itemText(items, t);
}

/** `useItemText` outside a component, writing with `t`. */
export function itemText(items: Item[], t: TFunction) {
	const byId = new Map(items.map((item) => [item.id, item]));

	/** The Item `id` as `write` writes it, or its ID when it isn't listed yet. */
	const writeItem = (id: ItemId, write: (item: Item) => string) => {
		const item = byId.get(id);
		return item ? write(item) : id;
	};

	const nameOf = (id: ItemId) => writeItem(id, displayName);

	/** An Item where Items are listed for choosing: its name and its ID. */
	const nameAndIdOf = (id: ItemId) => writeItem(id, nameAndId);

	/** How an Item is counted. One that isn't listed yet is counted in pieces. */
	const unitOf = (id: ItemId): Unit => byId.get(id)?.unit ?? "pieces";

	/** The icon of the Item `id`. One that isn't listed yet gets its icon from the ID. */
	const iconOf = (id: ItemId) =>
		itemIcon(byId.get(id) ?? { id, name: "", unit: "pieces" });

	/** An amount of an Item, in its unit, such as `3 × Stick` or `250 mB × Milk`. */
	const amountText = (amount: number | Fraction, id: ItemId) =>
		amountNamed(amount, id, nameOf(id));

	/** A Stream, named by its Item and its number: Iron Ingot 2. */
	const streamName = ({ item, stream }: Stream) =>
		t("design.streamName", { item: nameOf(item), number: stream });

	/** An amount in a Stream, such as `3 × Stick 2`. */
	const streamAmountText = ({
		item,
		stream,
		amount,
	}: Stream & { amount: Fraction }) =>
		amountNamed(amount, item, streamName({ item, stream }));

	/** An amount of the Item `id`, in its unit, with `name` for what it is in. */
	function amountNamed(amount: number | Fraction, id: ItemId, name: string) {
		const values = {
			amount:
				typeof amount === "number" ? String(amount) : formatAmount(amount),
			item: name,
		};
		return unitOf(id) === "mB"
			? t("recipe.fluidAmountOf", values)
			: t("recipe.amountOf", values);
	}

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
			ingredients.map(({ item, amount }) => amountText(amount, item));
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
		streamName,
		streamAmountText,
	};
}
