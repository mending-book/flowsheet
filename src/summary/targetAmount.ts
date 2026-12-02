import { useTranslation } from "react-i18next";
import type { Mode, RateUnit } from "../bundle";

/*
 * Target amounts, and other amounts in the summary, as the player types and
 * reads them.
 */

/** What the player has to fix in a Target amount in `mode`. */
export function useAmountProblem(mode: Mode): string {
	const { t } = useTranslation();
	return mode === "total" ? t("recipe.needsAmount") : t("design.needsRate");
}

/** The keyboard a Target amount field asks for: whole numbers in total mode, decimals in rate mode. */
export function amountInputMode(mode: Mode): "numeric" | "decimal" {
	return mode === "total" ? "numeric" : "decimal";
}

/** Writes rates per the rate unit `unit` the short way, as the graph does. */
export function useShortRate(unit: RateUnit) {
	const { t } = useTranslation();
	const short = t(`graph.unit.${unit}`);
	return {
		/** `amount` per the rate unit, such as "2 / min" or "pieces / min". */
		per: (amount: string) => t("summary.perUnit", { amount, unit: short }),
		/** What follows a rate's field, such as "/ min". */
		suffix: t("summary.slashUnit", { unit: short }),
	};
}
