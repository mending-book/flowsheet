import { useTranslation } from "react-i18next";
import {
	displayName,
	type Ingredient,
	type Item,
	type ItemId,
	type Output,
	type Recipe,
} from "../bundle";

/** Names the Bundle's Items as the player sees them. */
export function useNames(items: Item[]) {
	const { t } = useTranslation();
	const byId = new Map(items.map((item) => [item.id, item]));
	const nameOf = (id: ItemId) => {
		const item = byId.get(id);
		return item ? displayName(item) : id;
	};
	const amountText = (amount: { toString(): string }, id: ItemId) =>
		t("recipe.amountOf", { amount: amount.toString(), item: nameOf(id) });
	const recipeText = (recipe: Recipe) => {
		const list = (entries: (Ingredient | Output)[]) =>
			entries.map(({ item, amount }) => amountText(amount, item)).join(" + ");
		return t("design.recipe", {
			machine: recipe.machine,
			ingredients: list(recipe.ingredients),
			outputs: list(recipe.outputs),
		});
	};
	return { nameOf, amountText, recipeText };
}
