import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import type { Bundle, Flowsheet } from "../bundle";
import { CheckGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import type { Solution } from "../solver/solve";
import { cardClass, graphFrameClass } from "../styles";
import { ItemAmountList } from "../summary/GatherAndLeftovers";
import { isTargetMet, type Summary } from "../summary/summary";
import { useItemText } from "../useItemText";
import { flowsheetGraph } from "./graph";
import { LazyFlowsheetGraph } from "./LazyFlowsheetGraph";
import { useResultText } from "./ResultControls";

/** How tall the graph is drawn on a phone, in pixels. */
const graphHeight = 300;

/**
 * The open Flowsheet on a phone, only to read, in one column the page
 * scrolls down: its Targets, what to gather beside what is left over, and its
 * graph, which pans and zooms but edits nothing. Editing is for a computer,
 * as the last line says.
 */
export function PhoneWorkspace({
	bundle,
	flowsheet,
	solution,
	summary,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	/** What `flowsheet` comes to, or null while it has nothing to solve. */
	solution: Solution | null;
	/** `solution` summed up per Item. */
	summary: Summary;
}) {
	const { t } = useTranslation();

	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<div className="space-y-3 p-4 text-sm">
				<PhoneTargets
					bundle={bundle}
					flowsheet={flowsheet}
					solution={solution}
				/>
				<div className="grid grid-cols-2 items-start gap-3">
					<Card
						heading={t("summary.gather")}
						look="border-gather-border bg-gather-soft"
						headingLook="text-gather-ink"
					>
						<ItemAmountList
							empty={t("summary.nothingToGather")}
							amounts={summary.inputs}
							bundle={bundle}
							flowsheet={flowsheet}
						/>
					</Card>
					<Card
						heading={t("phone.leftOver")}
						look="border-dashed border-faint"
						headingLook="text-muted"
					>
						<ItemAmountList
							empty={t("design.noLeftovers")}
							amounts={summary.leftovers}
							bundle={bundle}
							flowsheet={flowsheet}
						/>
					</Card>
				</div>
				<PhoneGraph bundle={bundle} flowsheet={flowsheet} solution={solution} />
				<p className="px-2 text-center text-xs text-muted">
					{t("phone.editOnComputer")}
				</p>
			</div>
		</div>
	);
}

/** A heading on a phone: 12-pixel bold capitals, spaced out. */
const headingClass = "text-xs font-bold tracking-wider uppercase";

/**
 * A card with a heading: `look` gives its border and fill, and
 * `headingLook` its heading's color.
 */
function Card({
	heading,
	look,
	headingLook,
	children,
}: {
	heading: string;
	look: string;
	headingLook: string;
	children: ReactNode;
}) {
	const headingId = useId();
	return (
		<section
			aria-labelledby={headingId}
			className={`min-w-0 space-y-2 rounded-xl border p-4 ${look}`}
		>
			<h2 id={headingId} className={`${headingClass} ${headingLook}`}>
				{heading}
			</h2>
			{children}
		</section>
	);
}

/**
 * The Targets, under a green heading that names the mode: a row per Target
 * with its amount, in rate mode per the rate unit the heading names, and a
 * check mark once the Flowsheet makes all of it.
 */
function PhoneTargets({
	bundle,
	flowsheet,
	solution,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	solution: Solution | null;
}) {
	const { t } = useTranslation();
	const { iconOf, nameOf, nameAndIdOf } = useItemText(bundle.items);
	const { quantityText } = useResultText(bundle, flowsheet);
	const heading =
		flowsheet.mode === "rate"
			? t("phone.targetsRate", {
					unit: t(`graph.unit.${flowsheet.rateUnit}`),
				})
			: t("phone.targetsTotal");

	return (
		<Card heading={heading} look={cardClass} headingLook="text-ok">
			{flowsheet.targets.length === 0 ? (
				<p className="text-muted">{t("design.noTargets")}</p>
			) : (
				<ul className="space-y-2">
					{flowsheet.targets.map((target, index) => (
						// Targets have no ID, and a row keeps no state of its own.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<li key={index} className="flex items-center gap-2">
							<IconTile icon={iconOf(target.item)} size={22} />
							<span
								title={nameAndIdOf(target.item)}
								className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]"
							>
								{nameOf(target.item)}
							</span>
							<span className="font-bold whitespace-nowrap">
								{quantityText(target.item, target.amount)}
							</span>
							{/* Kept in place while empty, so the amounts line up. */}
							<span className="flex w-4 shrink-0 text-ok">
								{solution && isTargetMet(solution, target) && (
									<span
										role="img"
										aria-label={t("phone.met")}
										title={t("phone.met")}
									>
										<CheckGlyph />
									</span>
								)}
							</span>
						</li>
					))}
				</ul>
			)}
		</Card>
	);
}

/**
 * The graph in a card under its heading, with how to move it: one finger
 * pans it and two zoom it, and a tap does nothing.
 */
function PhoneGraph({
	bundle,
	flowsheet,
	solution,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	solution: Solution | null;
}) {
	const { t } = useTranslation();
	const headingId = useId();
	return (
		<section
			aria-labelledby={headingId}
			className={`${cardClass} overflow-hidden`}
		>
			<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
				<h2 id={headingId} className={`${headingClass} text-muted`}>
					{t("graph.heading")}
				</h2>
				<span className="text-xs text-muted">{t("phone.graphHint")}</span>
			</div>
			<div style={{ height: graphHeight }}>
				{solution ? (
					<LazyFlowsheetGraph
						graph={flowsheetGraph(bundle, flowsheet, solution)}
						bundle={bundle}
						flowsheet={flowsheet}
						actions={null}
					/>
				) : (
					// Nothing to draw yet: the guide's steps are for a computer.
					<div className={`${graphFrameClass} dot-grid`} />
				)}
			</div>
		</section>
	);
}
