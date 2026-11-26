import "@xyflow/react/dist/style.css";
import {
	BaseEdge,
	Controls,
	type Edge,
	type EdgeProps,
	type FitViewOptions,
	Handle,
	MarkerType,
	type Node,
	type NodeProps,
	NodeToolbar,
	type OnNodesChange,
	Position,
	ReactFlow,
	ReactFlowProvider,
	useInternalNode,
	useNodeId,
	useReactFlow,
	useShallow,
	useViewportStore,
} from "@xyflow/react";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
	type Bundle,
	changeConnections,
	type Flowsheet,
	fixedAmount,
	type ItemId,
	recipesMaking,
	replaceTarget,
} from "../bundle";
import { graphFrameClass } from "../styles";
import { useItemText } from "../useItemText";
import { elkInWorker } from "./elk";
import type { Graph, GraphNode } from "./graph";
import {
	type GraphShape,
	type Layout,
	layOutGraph,
	nodeSizes,
	type Point,
} from "./layout";
import {
	MakeInput,
	ProcessConnections,
	ProcessFixField,
	RemoveProcessButton,
	type ResultActions,
	StreamActions,
	StreamFixField,
	TargetStream,
	TimePerRunField,
	useResultText,
} from "./ResultControls";

/** What a node's box is drawn from. */
type Drawn = { bundle: Bundle; flowsheet: Flowsheet };

/**
 * A node as React Flow draws it: the node of the graph, and what its box is
 * drawn from. After a change to the Flowsheet, React Flow can draw a node once
 * more with the data it had, such as a Process just removed, so a box takes
 * everything it shows from its own data.
 */
type FlowNode = Node<{ node: GraphNode } & Drawn, "box">;

/**
 * A connection as React Flow draws it: along the route the layout gave it,
 * dashed and red when it is invalid.
 */
type FlowEdge = Edge<{ route: Point[] }, "routed">;

/** The colour of an invalid connection. */
const invalidColor = "var(--color-red-600)";

/** The node of the graph of one kind. */
type NodeOf<Kind extends GraphNode["kind"]> = Extract<
	GraphNode,
	{ kind: Kind }
>;

export interface GraphProps {
	graph: Graph;
	bundle: Bundle;
	/** The Flowsheet the graph is of. */
	flowsheet: Flowsheet;
	actions: ResultActions;
}

/** What the player can do from a node's box. */
const ActionsContext = createContext<ResultActions | null>(null);

const nodeTypes = { box: NodeBox };
const edgeTypes = { routed: RoutedEdge };

/** Padding in pixels. Small graphs aren't blown up past their real size. */
const fitViewOptions: FitViewOptions = { padding: 32, maxZoom: 1 };

/** How round a connection's bends are, in pixels. */
const bendRadius = 8;

/**
 * The Flowsheet drawn as a graph that flows from left to right. The layout is
 * automatic: nodes can't be dragged, but the player can zoom and pan. The
 * mouse wheel scrolls the page; Ctrl and the wheel, or a pinch, zooms.
 * Selecting a node offers what the lists below offer for it.
 */
export function FlowsheetGraph(props: GraphProps) {
	return (
		<ReactFlowProvider>
			<GraphView {...props} />
		</ReactFlowProvider>
	);
}

function GraphView({ graph, bundle, flowsheet, actions }: GraphProps) {
	const { t } = useTranslation();
	const layout = useLayout(graph);
	const [selected, setSelected] = useState<string | null>(null);
	// A node a change took away is no longer selected, so a node that later
	// takes its ID isn't either.
	if (selected !== null && !graph.nodes.some(({ id }) => id === selected)) {
		setSelected(null);
	}

	// Laid out anew, the graph is shown whole again.
	const { fitView } = useReactFlow();
	useEffect(() => {
		if (layout) void fitView(fitViewOptions);
	}, [layout, fitView]);

	const nodes = graph.nodes.map((node): FlowNode => {
		// A node the layout hasn't placed yet waits, hidden, for a moment.
		const point = layout?.nodes.get(node.id);
		return {
			id: node.id,
			type: "box",
			data: { node, bundle, flowsheet },
			position: point ?? { x: 0, y: 0 },
			hidden: !point,
			...nodeSizes[node.kind],
			selected: node.id === selected,
			className: "group",
			domAttributes: { "aria-roledescription": t(`graph.${node.kind}`) },
		};
	});
	const edges = graph.edges.map(({ id, from, to, invalid }): FlowEdge => {
		const route = layout?.edges.get(id) ?? [];
		return {
			id,
			type: "routed",
			source: from,
			target: to,
			data: { route },
			hidden: route.length < 2,
			selectable: false,
			focusable: false,
			markerEnd: invalid
				? { type: MarkerType.ArrowClosed, color: invalidColor }
				: { type: MarkerType.ArrowClosed },
			...(invalid && {
				style: { stroke: invalidColor, strokeDasharray: "6 4" },
			}),
		};
	});

	const onNodesChange: OnNodesChange<FlowNode> = (changes) => {
		const selections = changes.getByType("select");
		if (selections.length === 0) return;
		setSelected((current) =>
			selections.reduce<string | null>(
				(next, change) =>
					change.selected ? change.id : change.id === next ? null : next,
				current,
			),
		);
	};

	// A node expanded or removed gives way to others, which may take its ID.
	const nodeActions: ResultActions = {
		...actions,
		expand: (stream, recipe, draws) => {
			setSelected(null);
			actions.expand(stream, recipe, draws);
		},
		reconnect: (change) => {
			const { removed } = changeConnections(flowsheet, change);
			const changed = actions.reconnect(change);
			if (changed && removed.length > 0) setSelected(null);
			return changed;
		},
		remove: (index) => {
			const removed = actions.remove(index);
			if (removed) setSelected(null);
			return removed;
		},
	};

	return (
		<ActionsContext value={nodeActions}>
			<div
				className={`${graphFrameClass} [--xy-edge-stroke-width:1.5] [--xy-edge-stroke:var(--color-gray-500)]`}
			>
				<ReactFlow
					nodes={nodes}
					edges={edges}
					nodeTypes={nodeTypes}
					edgeTypes={edgeTypes}
					onNodesChange={onNodesChange}
					nodesDraggable={false}
					nodesConnectable={false}
					edgesFocusable={false}
					deleteKeyCode={null}
					selectionKeyCode={null}
					multiSelectionKeyCode={null}
					// The wheel scrolls the page, even over the graph, which is as wide as the window.
					zoomOnScroll={false}
					preventScrolling={false}
					minZoom={0.1}
					defaultMarkerColor="var(--color-gray-500)"
					ariaLabelConfig={{
						"node.a11yDescription.default": t("graph.selectHelp"),
						"node.a11yDescription.keyboardDisabled": t("graph.selectHelp"),
						"controls.ariaLabel": t("graph.zoom"),
						"controls.zoomIn.ariaLabel": t("graph.zoomIn"),
						"controls.zoomOut.ariaLabel": t("graph.zoomOut"),
						"controls.fitView.ariaLabel": t("graph.fitView"),
					}}
				>
					<Controls showInteractive={false} fitViewOptions={fitViewOptions} />
				</ReactFlow>
			</div>
		</ActionsContext>
	);
}

/**
 * Where the nodes of `graph` go, laid out off the main thread. Only the
 * graph's shape is laid out, so a change to amounts alone keeps the layout.
 * While a new shape is being laid out, this is still the last layout. A
 * layout that fails is thrown to the error boundary around the graph.
 */
function useLayout(graph: Graph): Layout | null {
	const shape = JSON.stringify({
		nodes: graph.nodes.map(({ id, kind }) => ({ id, kind })),
		edges: graph.edges.map(({ id, from, to }) => ({ id, from, to })),
	} satisfies GraphShape);
	const [layout, setLayout] = useState<Layout | null>(null);

	useEffect(() => {
		let current = true;
		layOutGraph(JSON.parse(shape) as GraphShape, elkInWorker()).then(
			(laidOut) => {
				if (current) setLayout(laidOut);
			},
			(error: unknown) => {
				if (current) {
					setLayout(() => {
						throw error;
					});
				}
			},
		);
		return () => {
			current = false;
		};
	}, [shape]);

	return layout;
}

/**
 * A connection, drawn along the route the layout gave it. ELK routes it
 * around the nodes in between, also when it points back left.
 */
function RoutedEdge({ id, data, markerEnd, style }: EdgeProps<FlowEdge>) {
	return (
		<BaseEdge
			id={id}
			path={routePath(data?.route ?? [])}
			{...(markerEnd && { markerEnd })}
			{...(style && { style })}
		/>
	);
}

/** An SVG path along `route`, with its bends rounded off. */
function routePath(route: Point[]): string {
	const [start] = route;
	if (!start) return "";
	const toward = (from: Point, to: Point, distance: number): Point => {
		const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
		return {
			x: from.x + ((to.x - from.x) * distance) / length,
			y: from.y + ((to.y - from.y) * distance) / length,
		};
	};
	let path = `M ${start.x} ${start.y}`;
	for (let i = 1; i < route.length; i++) {
		const [before, bend, after] = [route[i - 1], route[i], route[i + 1]];
		if (!before || !bend) continue;
		if (!after) {
			path += ` L ${bend.x} ${bend.y}`;
			continue;
		}
		const radius = Math.min(
			bendRadius,
			Math.hypot(bend.x - before.x, bend.y - before.y) / 2,
			Math.hypot(after.x - bend.x, after.y - bend.y) / 2,
		);
		const into = toward(bend, before, radius);
		const out = toward(bend, after, radius);
		path += ` L ${into.x} ${into.y} Q ${bend.x} ${bend.y} ${out.x} ${out.y}`;
	}
	return path;
}

/** What the box of a node of `Kind` is given. */
type BoxProps<Kind extends GraphNode["kind"]> = {
	node: NodeOf<Kind>;
	selected: boolean;
} & Drawn;

/** A node of the graph: its box, and what selecting it offers above it. */
function NodeBox({ data: { node, ...drawn }, selected }: NodeProps<FlowNode>) {
	return (
		<>
			<Handle
				type="target"
				position={Position.Left}
				isConnectable={false}
				className="invisible"
			/>
			{(() => {
				switch (node.kind) {
					case "input":
						return <InputBox node={node} selected={selected} {...drawn} />;
					case "stream":
						return <StreamBox node={node} selected={selected} {...drawn} />;
					case "process":
						return <ProcessBox node={node} selected={selected} {...drawn} />;
					case "target":
						return <TargetBox node={node} selected={selected} {...drawn} />;
				}
			})()}
			<Handle
				type="source"
				position={Position.Right}
				isConnectable={false}
				className="invisible"
			/>
		</>
	);
}

/** An Input, offering to make it with a Recipe, as the list of Inputs does. */
function InputBox({ node, selected, bundle, flowsheet }: BoxProps<"input">) {
	const { t } = useTranslation();
	const actions = useActions();
	return (
		<>
			<Frame
				className="rounded-md border-2 border-dashed border-amber-500 bg-amber-50"
				selected={selected}
			>
				<KindAndAmount node={node} bundle={bundle} flowsheet={flowsheet} />
			</Frame>
			<Offer selected={selected}>
				{recipesMaking(bundle, node.item).length > 0 ? (
					<MakeInput
						bundle={bundle}
						flowsheet={flowsheet}
						input={node}
						onExpand={actions.expand}
					/>
				) : (
					<p>{t("graph.noRecipe")}</p>
				)}
			</Offer>
		</>
	);
}

/**
 * A Stream: everything put into it, and how much of that is left over.
 * Selecting it offers what its row in the list of Streams does.
 */
function StreamBox({ node, selected, bundle, flowsheet }: BoxProps<"stream">) {
	const { t } = useTranslation();
	const actions = useActions();
	const { streamName } = useItemText(bundle.items);
	const { perUnit, quantityText } = useResultText(bundle, flowsheet);
	const name = streamName(node);
	const putIn = perUnit(quantityText(node.item, node.putIn));
	const carried = node.leftover.isZero()
		? putIn
		: t("graph.leftover", {
				amount: putIn,
				leftover: quantityText(node.item, node.leftover),
			});
	const amounts = fixedAmount(flowsheet, node)
		? t("design.fixed", { amount: carried })
		: carried;
	return (
		<>
			<Frame
				className="rounded-full border border-sky-500 bg-sky-50 px-5"
				selected={selected}
			>
				<span
					className="truncate text-sm font-medium"
					title={withId(name, node.item)}
				>
					{name}
				</span>
				<span className="truncate text-xs text-gray-700" title={amounts}>
					{amounts}
				</span>
			</Frame>
			<Offer selected={selected}>
				<div className="space-y-2">
					<p className="font-medium">{name}</p>
					<StreamFixField
						bundle={bundle}
						flowsheet={flowsheet}
						balance={node}
						onFix={actions.fixStream}
					/>
					<StreamActions
						bundle={bundle}
						flowsheet={flowsheet}
						stream={node}
						actions={actions}
					/>
				</div>
			</Offer>
		</>
	);
}

/**
 * A Process, led by its Recipe's Machine, then the Streams its Outputs go
 * into and its Runs. Selecting it offers what its row in the list of
 * Processes does.
 */
function ProcessBox({
	node,
	selected,
	bundle,
	flowsheet,
}: BoxProps<"process">) {
	const actions = useActions();
	const { recipeText, streamName } = useItemText(bundle.items);
	const { per, processName, processResultTexts } = useResultText(
		bundle,
		flowsheet,
	);
	const { index, recipe, outputs, result } = node;
	const process = flowsheet.processes[index];
	if (!process) throw new Error(`No Process ${index}`);
	const name = processName(index);
	const into = outputs.map(streamName).join(" + ");
	const amounts = processResultTexts(index, result).join(" · ");
	return (
		<>
			<Frame
				className="rounded-lg border border-gray-500 bg-white shadow-sm"
				selected={selected}
			>
				<span className="truncate font-semibold" title={recipe.machine}>
					{recipe.machine}
				</span>
				<span className="truncate text-xs text-gray-700" title={into}>
					{into}
				</span>
				<span
					className="truncate text-xs font-semibold text-gray-900"
					title={amounts}
				>
					{amounts}
				</span>
			</Frame>
			<Offer selected={selected}>
				<div className="space-y-2">
					<p>{recipeText(recipe)}</p>
					<ProcessConnections
						bundle={bundle}
						flowsheet={flowsheet}
						index={index}
						onReconnect={actions.reconnect}
					/>
					<ProcessFixField
						bundle={bundle}
						flowsheet={flowsheet}
						index={index}
						result={result}
						onFix={actions.fixProcess}
					/>
					{per && (
						<TimePerRunField
							process={process}
							recipe={recipe}
							name={name}
							onChange={(time) => actions.changeTimePerRun(index, time)}
						/>
					)}
					<div className="flex justify-end">
						<RemoveProcessButton
							name={name}
							onRemove={() => actions.remove(index)}
						/>
					</div>
				</div>
			</Offer>
		</>
	);
}

/**
 * A Target. Selecting it offers to change the Stream it takes from; its Item
 * and amount are changed above the graph.
 */
function TargetBox({ node, selected, bundle, flowsheet }: BoxProps<"target">) {
	const actions = useActions();
	const target = flowsheet.targets[node.index];
	return (
		<>
			<Frame
				className="rounded-md border-2 border-emerald-600 bg-emerald-50"
				selected={selected}
			>
				<KindAndAmount node={node} bundle={bundle} flowsheet={flowsheet} />
			</Frame>
			{target && (
				<Offer selected={selected}>
					<TargetStream
						target={target}
						number={node.index + 1}
						items={bundle.items}
						streams={flowsheet.streams}
						onChoose={(stream) =>
							actions.reconnect((flowsheet) =>
								replaceTarget(flowsheet, node.index, { ...target, stream }),
							)
						}
					/>
				</Offer>
			)}
		</>
	);
}

/** What an Input or a Target box says: which it is, and its amount of its Item. */
function KindAndAmount({
	node,
	bundle,
	flowsheet,
}: { node: NodeOf<"input" | "target"> } & Drawn) {
	const { t } = useTranslation();
	const { resultText } = useResultText(bundle, flowsheet);
	const text = resultText(node);
	return (
		<>
			<span className="text-xs text-gray-700">{t(`graph.${node.kind}`)}</span>
			<span className="truncate font-medium" title={withId(text, node.item)}>
				{text}
			</span>
		</>
	);
}

/** The box itself, with a ring while it is selected or has the keyboard focus. */
function Frame({
	className,
	selected,
	children,
}: {
	className: string;
	selected: boolean;
	children: ReactNode;
}) {
	return (
		<div
			className={`flex h-full w-full flex-col justify-center px-3 ${className} ${
				selected
					? "ring-2 ring-blue-600 ring-offset-2"
					: "group-focus-visible:ring-2 group-focus-visible:ring-blue-400 group-focus-visible:ring-offset-2"
			}`}
		>
			{children}
		</div>
	);
}

/** The space between what selecting a node offers and the node, or the graph's edge, in pixels. */
const offerGap = 8;

/** The widest that what selecting a node offers gets, in pixels: Tailwind's max-w-sm. */
const offerWidth = 384;

/**
 * What selecting a node offers, shown next to the node while it is selected.
 * It goes above or below the node, and starts from its left or its right
 * edge, wherever the graph has more room, and it scrolls when it is taller
 * than that room. The graph clips anything outside it, so an offer that
 * stuck out would lose its buttons.
 */
function Offer({
	selected,
	children,
}: {
	selected: boolean;
	children: ReactNode;
}) {
	// Only a selected node follows the viewport, so panning redraws one box.
	return selected ? <PlacedOffer>{children}</PlacedOffer> : null;
}

function PlacedOffer({ children }: { children: ReactNode }) {
	const node = useInternalNode(useNodeId() ?? "");
	const {
		transform: [panX, panY, zoom],
		width,
		height,
	} = useViewportStore(
		useShallow(({ transform, width, height }) => ({
			transform,
			width,
			height,
		})),
	);
	if (!node) return null;
	// Where the node is on screen, within the graph.
	const left = panX + node.internals.positionAbsolute.x * zoom;
	const top = panY + node.internals.positionAbsolute.y * zoom;
	const right = left + (node.measured.width ?? 0) * zoom;
	const bottom = top + (node.measured.height ?? 0) * zoom;
	const above = top - 2 * offerGap;
	const below = height - bottom - 2 * offerGap;
	const onTop = above >= below;
	const fromLeft = width - left >= right;

	return (
		<NodeToolbar
			position={onTop ? Position.Top : Position.Bottom}
			align={fromLeft ? "start" : "end"}
			offset={offerGap}
			style={{
				maxHeight: Math.max(onTop ? above : below, 0),
				maxWidth: Math.min(
					offerWidth,
					(fromLeft ? width - left : right) - offerGap,
				),
			}}
			className="overflow-y-auto rounded-md border border-gray-300 bg-white p-2 text-sm shadow-md"
		>
			{children}
		</NodeToolbar>
	);
}

function useActions() {
	const actions = useContext(ActionsContext);
	if (!actions) throw new Error("A node is drawn outside FlowsheetGraph");
	return actions;
}

/**
 * A box's text and its Item's ID, for the tooltip of text that may be cut
 * short. The lists show an Item's ID on hover too.
 */
function withId(text: string, item: ItemId): string {
	return `${text}\n${item}`;
}
