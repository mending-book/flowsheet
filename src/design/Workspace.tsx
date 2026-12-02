import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addTarget,
	type Bundle,
	canChangeMode,
	changeFlowsheet,
	changeMode,
	changeRateUnit,
	emptyFlowsheet,
	type Flowsheet,
	flowsheetsOf,
	type ItemId,
	removeTarget,
	replaceTarget,
} from "../bundle";
import { CheckGlyph } from "../glyphs";
import { ItemsGrid } from "../items/ItemsGrid";
import { solve } from "../solver/solve";
import { GatherAndLeftovers } from "../summary/GatherAndLeftovers";
import { summarize } from "../summary/summary";
import { Targets } from "../summary/Targets";
import type { Edit } from "../url/useBundleInUrl";
import { flowsheetGraph } from "./graph";
import { guideSteps } from "./guide";
import { LazyFlowsheetGraph } from "./LazyFlowsheetGraph";
import { useResultActions } from "./ResultControls";

/**
 * The workspace under the header: the open Flowsheet's left panel, with its
 * Targets and results and the Bundle's Items, beside its graph, which fills
 * the rest of the window.
 */
export function Workspace({
	bundle,
	edit,
	at,
	timesOpened,
}: {
	bundle: Bundle;
	edit: Edit;
	/** The index of the Flowsheet the workspace shows. */
	at: number;
	/**
	 * How many times the player opened a Flowsheet. Each time, the open
	 * Flowsheet starts with fresh forms.
	 */
	timesOpened: number;
}) {
	const flowsheet = flowsheetsOf(bundle)[at] ?? emptyFlowsheet;

	return (
		<FlowsheetDesign
			key={timesOpened}
			bundle={bundle}
			flowsheet={flowsheet}
			at={at}
			edit={edit}
		/>
	);
}

/**
 * The left panel, about 300 pixels wide, beside the graph. Each scrolls or
 * pans inside, so the page itself doesn't. On a narrow screen the panel sits
 * above the graph.
 */
function WorkspaceLayout({
	panel,
	graph,
}: {
	panel: ReactNode;
	graph: ReactNode;
}) {
	const { t } = useTranslation();
	return (
		<div className="flex min-h-0 flex-1 flex-col md:flex-row">
			<aside
				aria-label={t("app.panel")}
				className="max-h-[45%] shrink-0 divide-y divide-line overflow-y-auto border-b border-line bg-canvas text-sm md:max-h-none md:w-[300px] md:border-r md:border-b-0"
			>
				{panel}
			</aside>
			<section
				aria-label={t("graph.heading")}
				className="flex min-h-60 min-w-0 flex-1 flex-col"
			>
				{graph}
			</section>
		</div>
	);
}

/**
 * Where the graph goes while it has nothing to draw: a card with the steps
 * that start a Flowsheet, each checked once the player has done it.
 */
function Guide({
	bundle,
	flowsheet,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
}) {
	const { t } = useTranslation();

	return (
		// The card sits in the middle, and scrolls when the graph area is shorter.
		<div className="dot-grid flex h-full w-full overflow-y-auto bg-canvas p-6">
			<div className="m-auto w-full max-w-[420px] rounded-[10px] border border-line bg-surface p-6 shadow-card">
				<h2 className="text-lg font-semibold">{t("guide.heading")}</h2>
				<ol className="mt-4 space-y-3">
					{guideSteps(bundle, flowsheet).map(({ step, done }, index) => (
						<li key={step} className="flex gap-3">
							{/* The list numbers the steps for screen readers; a done step's ✓ says "Done". */}
							<span
								{...(done
									? { role: "img", "aria-label": t("guide.done") }
									: { "aria-hidden": true })}
								className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
									done ? "bg-ok text-on-accent" : "bg-line text-muted"
								}`}
							>
								{done ? <CheckGlyph /> : index + 1}
							</span>
							<p className="pt-0.5 text-sm text-ink-soft">
								{/* GATHER as the graph's tags write it. */}
								{t(`guide.${step}`, { gather: t("graph.gather") })}
							</p>
						</li>
					))}
				</ol>
			</div>
		</div>
	);
}

/**
 * One Flowsheet: its summary in the left panel, with its Targets and, per
 * Item, what to gather and what is left over, above the Bundle's Items; and
 * its graph beside them, where the player edits its Processes and Streams.
 */
function FlowsheetDesign({
	bundle,
	flowsheet,
	at,
	edit,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	/** The index of `flowsheet` among the Flowsheets the player designs. */
	at: number;
	edit: Edit;
}) {
	const { t } = useTranslation();
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));
	const actions = useResultActions(bundle, flowsheet, at, edit);
	/** The Item whose tile the player is dragging out of the Items grid. */
	const [dragged, setDragged] = useState<ItemId | null>(null);
	const solution =
		flowsheet.targets.length > 0 || flowsheet.processes.length > 0
			? solve(bundle, flowsheet)
			: null;

	return (
		<WorkspaceLayout
			panel={
				<>
					<Targets
						flowsheet={flowsheet}
						items={bundle.items}
						modeCanChange={canChangeMode(bundle, at)}
						dragged={dragged}
						onMode={(mode) => edit((bundle) => changeMode(bundle, at, mode))}
						onRateUnit={(unit) =>
							change((flowsheet) => changeRateUnit(flowsheet, unit))
						}
						onAdd={(target) =>
							change((flowsheet) => addTarget(flowsheet, target))
						}
						onChange={(index, target) =>
							change((flowsheet) => replaceTarget(flowsheet, index, target))
						}
						onRemove={(index) =>
							actions.reconnect((flowsheet) => removeTarget(flowsheet, index))
						}
					/>
					<GatherAndLeftovers
						summary={
							solution
								? summarize(solution, bundle.items)
								: { inputs: [], leftovers: [] }
						}
						bundle={bundle}
						flowsheet={flowsheet}
					/>
					<ItemsGrid bundle={bundle} edit={edit} onDragItem={setDragged} />
				</>
			}
			graph={
				solution ? (
					<>
						<div className="min-h-0 flex-1">
							<LazyFlowsheetGraph
								graph={flowsheetGraph(bundle, flowsheet, solution)}
								bundle={bundle}
								flowsheet={flowsheet}
								actions={actions}
							/>
						</div>
						<p className="border-t border-line bg-surface px-4 py-2 text-xs text-muted">
							{t("graph.hint")}
						</p>
					</>
				) : (
					<Guide bundle={bundle} flowsheet={flowsheet} />
				)
			}
		/>
	);
}
