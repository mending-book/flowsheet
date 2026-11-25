import type { TFunction } from "i18next";
import type { Bundle } from "../bundle";
import { itemText } from "../useItemText";

/** What an entry of the Recent Bundles shows, so the player can recognise the Bundle. */
export interface RecentDescription {
	/** The Targets of its Flowsheets. */
	title: string;
	/** How many Recipes and Items it has. */
	contents: string;
}

export function describeRecent(
	bundle: Bundle,
	t: TFunction,
): RecentDescription {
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
	let title = named;
	if (targets.length === 0) title = t("recent.noTargets");
	else if (targets.length > namedTargets) {
		title = t("recent.moreTargets", {
			targets: named,
			count: targets.length - namedTargets,
		});
	}
	return {
		title,
		contents: t("recent.contents", {
			recipes: t("recent.recipeCount", { count: bundle.recipes.length }),
			items: t("recent.itemCount", { count: bundle.items.length }),
		}),
	};
}

/** How many Targets a row names. */
const namedTargets = 3;
