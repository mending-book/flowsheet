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
import { ItemsGrid } from "../items/ItemsGrid";
import { type Solution, solve } from "../solver/solve";
import { graphFrameClass } from "../styles";
import { GatherAndLeftovers } from "../summary/GatherAndLeftovers";
import { type Summary, summarize } from "../summary/summary";
import { Targets } from "../summary/Targets";
import type { Edit } from "../url/useBundleInUrl";
import { useFlowsheetNames } from "../useFlowsheetNames";
import { flowsheetGraph } from "./graph";
import { LazyFlowsheetGraph } from "./LazyFlowsheetGraph";
import { PhoneWorkspace } from "./PhoneWorkspace";
import { resultActions } from "./ResultControls";

/**
 * The workspace under the header: the open Flowsheet's left panel, with its
 * Targets and results and the Bundle's Items, beside its graph, which fills
 * the rest of the window, empty while the Flowsheet is. On a phone, the open
 * Flowsheet only to read. Until the Bundle has a Flowsheet, the left panel
 * holds only its Items, and the graph's place is empty; a phone shows nothing.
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

	// Each time a Flowsheet is opened, the workspace starts afresh, on a phone
	// too, so nothing pinned or selected in one carries over into another.
	return phone ? (
		<PhoneWorkspace
			key={timesOpened}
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
				// The graph sits in a bordered box with round corners, 24 pixels in.
				// Until it has something to draw, the box shows only its dots.
				<div className="min-h-0 flex-1 p-6">
					<div className="h-full overflow-hidden rounded-xl border border-line">
						{solution ? (
							<LazyFlowsheetGraph
								graph={flowsheetGraph(bundle, flowsheet, solution)}
								bundle={bundle}
								flowsheet={flowsheet}
								actions={actions}
							/>
						) : (
							<div className={`${graphFrameClass} dot-grid`} />
						)}
					</div>
				</div>
			}
		/>
	);
}
