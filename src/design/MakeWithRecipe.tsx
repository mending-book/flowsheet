import { useTranslation } from "react-i18next";
import { type Bundle, type ItemId, recipesMaking } from "../bundle";
import { fieldClass } from "../styles";
import { useNames } from "./useNames";

/** Expands an Item into a Process that fills its Stream with the Recipe at index `recipe`. */
export type Expand = (item: ItemId, recipe: number) => void;

/**
 * Picks a Recipe to make an Input with, expanding its Item into a Process.
 * Shows nothing when no Recipe makes the Item.
 */
export function MakeWithRecipe({
	bundle,
	item,
	onExpand,
}: {
	bundle: Bundle;
	item: ItemId;
	onExpand: Expand;
}) {
	const { t } = useTranslation();
	const { nameOf, recipeText } = useNames(bundle.items);
	const recipes = recipesMaking(bundle, item);
	if (recipes.length === 0) return null;

	return (
		<select
			value=""
			onChange={(event) => onExpand(item, Number(event.target.value))}
			aria-label={t("design.makeWithOf", { item: nameOf(item) })}
			className={`${fieldClass()} max-w-full text-sm`}
		>
			<option value="" disabled>
				{t("design.makeWith")}
			</option>
			{recipes.map((index) => {
				const recipe = bundle.recipes[index];
				return (
					recipe && (
						<option key={index} value={index}>
							{recipeText(recipe)}
						</option>
					)
				);
			})}
		</select>
	);
}
