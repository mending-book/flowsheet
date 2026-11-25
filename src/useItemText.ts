import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
	displayName,
	type Ingredient,
	type Item,
	type ItemId,
	type Output,
	type Recipe,
	type Stream,
	type Unit,
} from "./bundle";
import type { Fraction } from "./solver/fraction";

/**
 * The decimal places an amount the solver works out is shown to. The solver
 * keeps it exact, and only what the player sees is rounded.
 */
const shownPlaces = 2;

/** Writes the Bundle's Items, and amounts of them, as the player reads them. */
export function useItemText(items: Item[]) {
	const { t } = useTranslation();
	return itemText(items, t);
}

/** `useItemText` outside a component, writing with `t`. */
export function itemText(items: Item[], t: TFunction) {
	const byId = new Map(items.map((item) => [item.id, item]));

	const nameOf = (id: ItemId) => {
		const item = byId.get(id);
		return item ? displayName(item) : id;
	};

	/** How an Item is counted. One that isn't listed yet is counted in pieces. */
	const unitOf = (id: ItemId): Unit => byId.get(id)?.unit ?? "pieces";

	/** An amount of an Item, in its unit, such as `3 × Stick` or `250 mB × Milk`. */
	const amountText = (amount: number | Fraction, id: ItemId) =>
		amountNamed(amount, id, nameOf(id));

	/** A Stream, named by its Item and its number: Iron Ingot 2. */
	const streamName = ({ item, stream }: Stream) =>
		t("design.streamName", { item: nameOf(item), number: stream });

	/**
	 * An amount in a Stream, such as `3 × Stick 2`, or, with no `stream`, of
	 * an Item in no Stream, such as a Byproduct left over: `3 × Sawdust`.
	 */
	const streamAmountText = ({
		item,
		stream,
		amount,
	}: {
		item: ItemId;
		stream?: number;
		amount: Fraction;
	}) =>
		amountNamed(
			amount,
			item,
			stream === undefined ? nameOf(item) : streamName({ item, stream }),
		);

	/** An amount of the Item `id`, in its unit, with `name` for what it is in. */
	function amountNamed(amount: number | Fraction, id: ItemId, name: string) {
		const values = {
			amount:
				typeof amount === "number"
					? String(amount)
					: amount.toDecimal(shownPlaces),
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
			ingredients: list(recipe.ingredients).join(" + "),
			outputs: recipe.outputs.map(outputText).join(" + "),
		});
	};

	return {
		nameOf,
		unitOf,
		amountText,
		outputText,
		recipeText,
		streamName,
		streamAmountText,
	};
}
