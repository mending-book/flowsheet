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
	isPutInto,
	removeTarget,
	replaceTarget,
	streamKey,
} from "../bundle";
import { IconTile } from "../IconTile";
import { machineIcon } from "../icon";
import { ItemsGrid } from "../items/ItemsGrid";
import { type Solution, solve } from "../solver/solve";
import { cardClass, graphFrameClass } from "../styles";
import { GatherAndLeftovers } from "../summary/GatherAndLeftovers";
import { summarize } from "../summary/summary";
import { Targets } from "../summary/Targets";
import type { Edit } from "../url/useBundleInUrl";
import { useItemText } from "../useItemText";
import { flowsheetGraph } from "./graph";
import { LazyFlowsheetGraph } from "./LazyFlowsheetGraph";
import {
	ProcessConnections,
	ProcessFixField,
	RemoveProcessButton,
	type ResultActions,
	recipeAt,
	StreamActions,
	StreamFixField,
	useResultActions,
	useResultText,
} from "./ResultControls";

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

/** Where the graph goes while there is nothing to draw. */
function EmptyGraph() {
	return <div className={`${graphFrameClass} dot-grid`} />;
}

/**
 * One Flowsheet: its summary in the left panel, with its Targets and, per
 * Item, what to gather and what is left over; then the Bundle's Items, and
 * lists of its Processes and Streams; and its graph beside them. The player
 * expands an Input into a Process by picking a Recipe that makes it, and
 * removes a Process to fold its branch back up.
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
					{solution && (
						<ProcessesAndStreams
							bundle={bundle}
							flowsheet={flowsheet}
							solution={solution}
							actions={actions}
						/>
					)}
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
							/>
						</div>
						<p className="border-t border-line bg-surface px-4 py-2 text-xs text-muted">
							{t("graph.hint")}
						</p>
					</>
				) : (
					<EmptyGraph />
				)
			}
		/>
	);
}

/**
 * The solved Flowsheet's Processes, each with its Runs and its connections,
 * and its Streams, listed in the left panel below the Items.
 */
function ProcessesAndStreams({
	bundle,
	flowsheet,
	solution,
	actions,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	solution: Solution;
	actions: ResultActions;
}) {
	const { t } = useTranslation();
	const { iconOf, recipeText, streamName } = useItemText(bundle.items);
	const { perUnit, processName, quantityText, runsText } = useResultText(
		bundle,
		flowsheet,
	);

	return (
		<>
			<section
				aria-labelledby="processes-heading"
				className={panelSectionClass}
			>
				<h2 id="processes-heading" className={panelHeadingClass}>
					{t("design.processes")}
				</h2>
				{flowsheet.processes.length === 0 ? (
					<p className="text-sm text-muted">{t("design.noProcesses")}</p>
				) : (
					<ul className="space-y-2">
						{flowsheet.processes.map((process, index) => {
							const recipe = recipeAt(bundle, process.recipe);
							const result = solution.processes[index];
							if (!result) throw new Error(`No result for Process ${index}`);
							const name = processName(index);
							return (
								<li
									// Processes have no ID. A row keeps only a half-typed time per
									// Run, and only while its field has focus.
									// biome-ignore lint/suspicious/noArrayIndexKey: see above
									key={index}
									className={`${cardClass} space-y-2 p-3`}
								>
									<div className="flex items-start gap-2">
										<IconTile icon={machineIcon(recipe.machine)} />
										<h3 className="min-w-0 flex-1 font-semibold">{name}</h3>
									</div>
									<p className="text-sm text-muted">{recipeText(recipe)}</p>
									<ProcessConnections
										bundle={bundle}
										flowsheet={flowsheet}
										index={index}
										onReconnect={actions.reconnect}
										onExpand={actions.expand}
									/>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<span className="font-semibold">
											{runsText(index, result.runs)}
										</span>
										<RemoveProcessButton
											name={name}
											onRemove={() => actions.remove(index)}
										/>
									</div>
									<ProcessFixField
										bundle={bundle}
										flowsheet={flowsheet}
										index={index}
										result={result}
										onFix={actions.fixProcess}
									/>
								</li>
							);
						})}
					</ul>
				)}
			</section>

			<section aria-labelledby="streams-heading" className={panelSectionClass}>
				<h2 id="streams-heading" className={panelHeadingClass}>
					{t("design.streams")}
				</h2>
				<p className="text-sm text-muted">{t("design.streamsHint")}</p>
				<ul className="space-y-3">
					{solution.streams.map((stream) => (
						<li key={streamKey(stream)} className="space-y-1">
							<p title={stream.item} className="flex items-center gap-2">
								<IconTile icon={iconOf(stream.item)} />
								<span className="min-w-0">
									{streamName(stream)}{" "}
									{isPutInto(flowsheet, stream) && (
										<span className="ml-1 text-sm text-muted">
											{t("design.made", {
												amount: perUnit(quantityText(stream.item, stream.made)),
											})}
										</span>
									)}
								</span>
							</p>
							<div className="ml-8 space-y-1">
								<StreamFixField
									bundle={bundle}
									flowsheet={flowsheet}
									balance={stream}
									onFix={actions.fixStream}
								/>
								<StreamActions
									bundle={bundle}
									flowsheet={flowsheet}
									stream={stream}
									actions={actions}
								/>
							</div>
						</li>
					))}
				</ul>
			</section>
		</>
	);
}

/** A section of the left panel. */
const panelSectionClass = "space-y-3 p-4";

/** The heading of a section of the left panel. */
const panelHeadingClass = "text-base font-semibold";
