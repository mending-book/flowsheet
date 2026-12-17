import { useId } from "react";
import { useTranslation } from "react-i18next";
import { type Bundle, type Flowsheet, ingredientKey } from "../bundle";
import { useResultText } from "../design/ResultControls";
import { IconTile } from "../IconTile";
import { useItemText } from "../useItemText";
import type { InputAmount, Summary } from "./summary";
import { useShortRate } from "./targetAmount";

/**
 * What the player gathers and what is left over, side by side under the
 * Targets, each summed per Item or Tag. They only show: clicking does nothing.
 */
export function GatherAndLeftovers({
	summary,
	bundle,
	flowsheet,
}: {
	summary: Summary;
	bundle: Bundle;
	flowsheet: Flowsheet;
}) {
	const { t } = useTranslation();

	return (
		<div className="grid grid-cols-2 gap-4 p-4">
			<ItemAmounts
				heading={t("summary.gather")}
				amounts={summary.inputs}
				bundle={bundle}
				flowsheet={flowsheet}
			/>
			<ItemAmounts
				heading={t("design.leftovers")}
				amounts={summary.leftovers}
				bundle={bundle}
				flowsheet={flowsheet}
			/>
		</div>
	);
}

/** A column of amounts under its heading. */
function ItemAmounts({
	heading,
	...list
}: { heading: string } & ItemAmountListProps) {
	const headingId = useId();
	return (
		<section aria-labelledby={headingId} className="min-w-0 space-y-2">
			<h2 id={headingId} className="text-base font-semibold">
				{heading}
			</h2>
			<ItemAmountList {...list} />
		</section>
	);
}

interface ItemAmountListProps {
	amounts: InputAmount[];
	bundle: Bundle;
	flowsheet: Flowsheet;
}

/**
 * Amounts, a row per Item or Tag: its icon, its name, and the amount in bold, in
 * rate mode per the rate unit, such as "2 / min". A long name wraps, and the
 * amount moves under it when both don't fit.
 */
export function ItemAmountList({
	amounts,
	bundle,
	flowsheet,
}: ItemAmountListProps) {
	const { iconOf, nameOf, nameAndIdOf } = useItemText(
		bundle.items,
		bundle.tags,
	);
	const { quantityText } = useResultText(bundle, flowsheet);
	const { per } = useShortRate(flowsheet.rateUnit);

	/** The amount in its Item's or Tag's unit, and in rate mode per the rate unit. */
	const amountText = (of: InputAmount) => {
		const quantity = quantityText(of, of.amount);
		return flowsheet.mode === "rate" ? per(quantity) : quantity;
	};

	if (amounts.length === 0) return null;
	return (
		<ul className="space-y-1.5">
			{amounts.map((amount) => (
				<li
					key={ingredientKey(amount)}
					title={nameAndIdOf(amount)}
					className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
				>
					<IconTile icon={iconOf(amount)} size={20} />
					<span className="min-w-18 flex-1 leading-tight [overflow-wrap:anywhere]">
						{nameOf(amount)}
					</span>
					<span className="ml-auto font-bold whitespace-nowrap">
						{amountText(amount)}
					</span>
				</li>
			))}
		</ul>
	);
}
