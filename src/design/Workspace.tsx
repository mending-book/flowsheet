import { type ReactNode, type Ref, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addTarget,
	type Bundle,
	changeFlowsheet,
	changeRateUnit,
	type Flowsheet,
	type ItemId,
	removeTarget,
	renameFlowsheet,
	replaceTarget,
} from "../bundle";
import { FlowsheetTitle } from "../flowsheets/FlowsheetTitle";
import { CheckGlyph } from "../glyphs";
import { ItemsGrid } from "../items/ItemsGrid";
import { type Solution, solve } from "../solver/solve";
import { GatherAndLeftovers } from "../summary/GatherAndLeftovers";
import { type Summary, summarize } from "../summary/summary";
import { Targets } from "../summary/Targets";
import type { Edit } from "../url/useBundleInUrl";
import { useFlowsheetNames } from "../useFlowsheetNames";
import { flowsheetGraph } from "./graph";
import { guideSteps } from "./guide";
import { LazyFlowsheetGraph } from "./LazyFlowsheetGraph";
import { PhoneWorkspace } from "./PhoneWorkspace";
import { resultActions } from "./ResultControls";

/**
 * The workspace under the header: the open Flowsheet's left panel, with its
 * Targets and results and the Bundle's Items, beside its graph, which fills
 * the rest of the window. On a phone, the open Flowsheet only to read. Until
 * the Bundle has a Flowsheet, the left panel holds only its Items, and the
 * graph's place is empty; a phone shows nothing.
 */
export function Workspace({
	bundle,
	edit,
	at,
	timesOpened,
	phone,
	graphAreaRef,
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
	/** Whether the window is as narrow as a phone's. */
	phone: boolean;
	/**
	 * Gets the graph area, where notes such as "Link copied" show. A phone has
	 * none.
	 */
	graphAreaRef?: Ref<HTMLDivElement>;
}) {
	const flowsheet = bundle.flowsheets[at];
	if (!flowsheet) {
		return phone ? null : (
			<WorkspaceLayout
				panel={<ItemsGrid bundle={bundle} edit={edit} onDragItem={() => {}} />}
				graph={null}
				graphAreaRef={graphAreaRef}
			/>
		);
	}
	// A Flowsheet with no Target and no Process has nothing to solve.
	const solution =
		flowsheet.targets.length > 0 || flowsheet.processes.length > 0
			? solve(bundle, flowsheet)
			: null;
	const summary: Summary = solution
		? summarize(solution, bundle.items)
		: { inputs: [], leftovers: [] };

	// Each Flowsheet gets a graph of its own, so nothing pinned or selected in
	// one carries over into another.
	return phone ? (
		<PhoneWorkspace
			key={at}
			bundle={bundle}
			flowsheet={flowsheet}
			solution={solution}
			summary={summary}
		/>
	) : (
		<FlowsheetDesign
			key={timesOpened}
			bundle={bundle}
			flowsheet={flowsheet}
			solution={solution}
			summary={summary}
			at={at}
			edit={edit}
			graphAreaRef={graphAreaRef}
		/>
	);
}

/**
 * The left panel, 300 pixels wide, beside the graph. Each scrolls or pans
 * inside, so the page itself doesn't.
 */
function WorkspaceLayout({
	panel,
	graph,
	graphAreaRef,
}: {
	panel: ReactNode;
	graph: ReactNode;
	graphAreaRef: Ref<HTMLDivElement> | undefined;
}) {
	const { t } = useTranslation();
	return (
		<div className="flex min-h-0 flex-1">
			<aside
				aria-label={t("app.panel")}
				className="w-[300px] shrink-0 divide-y divide-line overflow-y-auto border-r border-line bg-canvas text-sm"
			>
				{panel}
			</aside>
			<section
				aria-label={t("graph.heading")}
				className="relative flex min-h-60 min-w-0 flex-1 flex-col"
			>
				{graph}
				{/* Where notes show over the graph: inside its frame, 24 pixels in. */}
				<div
					ref={graphAreaRef}
					className="pointer-events-none absolute inset-6"
				/>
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
 * One Flowsheet: its summary in the left panel, with its name and mode, its
 * Targets, and, per Item, what to gather and what is left over, above the
 * Bundle's Items; and its graph beside them, where the player edits its
 * Processes and Streams.
 */
function FlowsheetDesign({
	bundle,
	flowsheet,
	solution,
	summary,
	at,
	edit,
	graphAreaRef,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	/** What `flowsheet` comes to, or null while it has nothing to solve. */
	solution: Solution | null;
	/** `solution` summed up per Item. */
	summary: Summary;
	/** The index of `flowsheet` among the Flowsheets the player designs. */
	at: number;
	edit: Edit;
	graphAreaRef: Ref<HTMLDivElement> | undefined;
}) {
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));
	const actions = resultActions(at, edit);
	/** The Item whose tile the player is dragging out of the Items grid. */
	const [dragged, setDragged] = useState<ItemId | null>(null);
	const { numberedName } = useFlowsheetNames();

	return (
		<WorkspaceLayout
			graphAreaRef={graphAreaRef}
			panel={
				<>
					<FlowsheetTitle
						flowsheet={flowsheet}
						numberedName={numberedName(at)}
						onRename={(name) =>
							edit((bundle) => renameFlowsheet(bundle, at, name))
						}
						onRateUnit={(unit) =>
							change((flowsheet) => changeRateUnit(flowsheet, unit))
						}
					/>
					<Targets
						flowsheet={flowsheet}
						items={bundle.items}
						dragged={dragged}
						onAdd={(item, amount) =>
							change((flowsheet) => addTarget(flowsheet, item, amount))
						}
						onChange={(index, target) =>
							change((flowsheet) => replaceTarget(flowsheet, index, target))
						}
						onRemove={(index) =>
							actions.reconnect((flowsheet) => removeTarget(flowsheet, index))
						}
					/>
					<GatherAndLeftovers
						summary={summary}
						bundle={bundle}
						flowsheet={flowsheet}
					/>
					<ItemsGrid bundle={bundle} edit={edit} onDragItem={setDragged} />
				</>
			}
			graph={
				solution ? (
					// The graph sits in a bordered box with round corners, 24 pixels in.
					<div className="min-h-0 flex-1 p-6">
						<div className="h-full overflow-hidden rounded-xl border border-line">
							<LazyFlowsheetGraph
								// A graph of its own for each Flowsheet, as on a phone.
								key={at}
								graph={flowsheetGraph(bundle, flowsheet, solution)}
								bundle={bundle}
								flowsheet={flowsheet}
								actions={actions}
							/>
						</div>
					</div>
				) : (
					<Guide bundle={bundle} flowsheet={flowsheet} />
				)
			}
		/>
	);
}
