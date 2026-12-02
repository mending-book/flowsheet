import type { TFunction } from "i18next";
import type { Bundle } from "../bundle";
import { itemText } from "../useItemText";

/** What an entry of the Recent Bundles shows, so the player can recognise the Bundle. */
export interface RecentDescription {
	/** The Bundle's name, or the Targets of its Flowsheets while it is unnamed. */
	title: string;
	/** How many Recipes and Items it has. */
	contents: string;
}

export function describeRecent(
	bundle: Bundle,
	t: TFunction,
): RecentDescription {
	return {
		title: bundle.name.trim() || targetsOf(bundle, t),
		contents: t("recent.contents", {
			recipes: t("recent.recipeCount", { count: bundle.recipes.length }),
			items: t("recent.itemCount", { count: bundle.items.length }),
		}),
	};
}

/** The Targets of the Bundle's Flowsheets: the first few, and how many more. */
function targetsOf(bundle: Bundle, t: TFunction): string {
	const { amountText } = itemText(bundle.items, t);
	/** Each Target, written out: in rate mode, as a rate per the rate unit. */
	const targets = bundle.flowsheets.flatMap(({ mode, rateUnit, targets }) =>
		targets.map(({ item, amount }) =>
			mode === "rate"
				? t("design.amountPer", {
						amount: amountText(amount, item),
						per: t(`design.per.${rateUnit}`),
					})
				: amountText(amount, item),
		),
	);
	const named = targets.slice(0, namedTargets).join(", ");
	if (targets.length === 0) return t("recent.noTargets");
	if (targets.length > namedTargets) {
		return t("recent.moreTargets", {
			targets: named,
			count: targets.length - namedTargets,
		});
	}
	return named;
}

/** How many Targets a row names. */
const namedTargets = 3;
