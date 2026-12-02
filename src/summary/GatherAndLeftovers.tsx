import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { Bundle, Flowsheet } from "../bundle";
import { useResultText } from "../design/ResultControls";
import { IconTile } from "../IconTile";
import { useItemText } from "../useItemText";
import type { ItemAmount, Summary } from "./summary";
import { useShortRate } from "./targetAmount";

/**
 * What the player gathers and what is left over, side by side under the
 * Targets, each summed per Item. They only show: clicking does nothing.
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
				empty={t("summary.nothingToGather")}
				amounts={summary.inputs}
				bundle={bundle}
				flowsheet={flowsheet}
			/>
			<ItemAmounts
				heading={t("design.leftovers")}
				empty={t("design.noLeftovers")}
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
	/** What the list says when it has no amounts. */
	empty: string;
	amounts: ItemAmount[];
	bundle: Bundle;
	flowsheet: Flowsheet;
}

/**
 * Amounts, a row per Item: its icon, its name, and the amount in bold, in
 * rate mode per the rate unit, such as "2 / min". A long name wraps, and the
 * amount moves under it when both don't fit.
 */
export function ItemAmountList({
	empty,
	amounts,
	bundle,
	flowsheet,
}: ItemAmountListProps) {
	const { iconOf, nameOf, nameAndIdOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const { per } = useShortRate(flowsheet.rateUnit);

	/** `amount` of the Item `item`, in its unit, and in rate mode per the rate unit. */
	const amountText = ({ item, amount }: ItemAmount) => {
		const quantity = quantityText(item, amount);
		return flowsheet.mode === "rate" ? per(quantity) : quantity;
	};

	if (amounts.length === 0) return <p className="text-muted">{empty}</p>;
	return (
		<ul className="space-y-1.5">
			{amounts.map((amount) => (
				<li
					key={amount.item}
					title={nameAndIdOf(amount.item)}
					className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
				>
					<IconTile icon={iconOf(amount.item)} size={20} />
					<span className="min-w-18 flex-1 leading-tight [overflow-wrap:anywhere]">
						{nameOf(amount.item)}
					</span>
					<span className="ml-auto font-bold whitespace-nowrap">
						{amountText(amount)}
					</span>
				</li>
			))}
		</ul>
	);
}
