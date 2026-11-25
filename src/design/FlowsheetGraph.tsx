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
	useReactFlow,
} from "@xyflow/react";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import { type Bundle, type ItemId, recipesMaking } from "../bundle";
import { graphFrameClass } from "../styles";
import { elkInWorker } from "./elk";
import type { Graph, GraphNode } from "./graph";
import {
	type GraphShape,
	type Layout,
	layOutGraph,
	nodeSizes,
	type Point,
} from "./layout";
import { type Expand, MakeWithRecipe } from "./MakeWithRecipe";
import { useNames } from "./useNames";

/** A node as React Flow draws it, carrying the node of the graph. */
type FlowNode = Node<GraphNode, "box">;

/** A connection as React Flow draws it: along the route the layout gave it. */
type FlowEdge = Edge<{ route: Point[] }, "routed">;

/** The node of the graph of one kind. */
type NodeOf<Kind extends GraphNode["kind"]> = Extract<
	GraphNode,
	{ kind: Kind }
>;

export interface GraphProps {
	graph: Graph;
	bundle: Bundle;
	onExpand: Expand;
}

/** What a drawn node needs beyond its own data. */
const GraphContext = createContext<{ bundle: Bundle; expand: Expand } | null>(
	null,
);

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

function GraphView({ graph, bundle, onExpand }: GraphProps) {
	const { t } = useTranslation();
	const layout = useLayout(graph);
	const [selected, setSelected] = useState<string | null>(null);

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
			data: node,
			position: point ?? { x: 0, y: 0 },
			hidden: !point,
			...nodeSizes[node.kind],
			selected: node.id === selected,
			className: "group",
			domAttributes: { "aria-roledescription": t(`graph.${node.kind}`) },
		};
	});
	const edges = graph.edges.map(({ id, from, to }): FlowEdge => {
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
			markerEnd: { type: MarkerType.ArrowClosed },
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

	const expand: Expand = (item, recipe) => {
		setSelected(null);
		onExpand(item, recipe);
	};

	return (
		<GraphContext value={{ bundle, expand }}>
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
		</GraphContext>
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
		edges: graph.edges,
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
function RoutedEdge({ id, data, markerEnd }: EdgeProps<FlowEdge>) {
	return (
		<BaseEdge
			id={id}
			path={routePath(data?.route ?? [])}
			{...(markerEnd && { markerEnd })}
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

/** A node of the graph: its box, and what selecting it offers above it. */
function NodeBox({ data: node, selected }: NodeProps<FlowNode>) {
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
						return <InputBox node={node} selected={selected} />;
					case "stream":
						return <StreamBox node={node} selected={selected} />;
					case "process":
						return <ProcessBox node={node} selected={selected} />;
					case "target":
						return <TargetBox node={node} selected={selected} />;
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

/** An Input, offering to make it with a Recipe. */
function InputBox({
	node,
	selected,
}: {
	node: NodeOf<"input">;
	selected: boolean;
}) {
	const { t } = useTranslation();
	const { bundle, expand } = useGraphContext();
	return (
		<>
			<Frame
				className="rounded-md border-2 border-dashed border-amber-500 bg-amber-50"
				selected={selected}
			>
				<KindAndAmount node={node} />
			</Frame>
			<Offer>
				{recipesMaking(bundle, node.item).length > 0 ? (
					<MakeWithRecipe bundle={bundle} item={node.item} onExpand={expand} />
				) : (
					<p>{t("graph.noRecipe")}</p>
				)}
			</Offer>
		</>
	);
}

/** A Stream: everything put into it, and how much of that is left over. */
function StreamBox({
	node,
	selected,
}: {
	node: NodeOf<"stream">;
	selected: boolean;
}) {
	const { t } = useTranslation();
	const { bundle } = useGraphContext();
	const { nameOf } = useNames(bundle.items);
	const name = nameOf(node.item);
	return (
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
			<span className="text-xs text-gray-700">
				{node.leftover.isZero()
					? node.putIn.toString()
					: t("graph.leftover", {
							amount: node.putIn.toString(),
							leftover: node.leftover.toString(),
						})}
			</span>
		</Frame>
	);
}

/** A Process, named by the Item it was added for, showing its whole Recipe. */
function ProcessBox({
	node,
	selected,
}: {
	node: NodeOf<"process">;
	selected: boolean;
}) {
	const { t } = useTranslation();
	const { bundle } = useGraphContext();
	const { nameOf, recipeText } = useNames(bundle.items);
	const name = nameOf(node.item);
	const { machine } = node.recipe;
	return (
		<>
			<Frame
				className="rounded-lg border border-gray-500 bg-white shadow-sm"
				selected={selected}
			>
				<span
					className="truncate font-semibold"
					title={withId(name, node.item)}
				>
					{name}
				</span>
				<span className="flex gap-1 text-xs text-gray-700">
					<span className="min-w-0 truncate" title={machine}>
						{machine}
					</span>
					<span className="shrink-0 font-semibold text-gray-900 before:mr-1 before:content-['·']">
						{t("design.runs", { runs: node.runs.toString() })}
					</span>
				</span>
			</Frame>
			<Offer>
				<p>{recipeText(node.recipe)}</p>
			</Offer>
		</>
	);
}

/** A Target. Its Item and amount are changed above the graph. */
function TargetBox({
	node,
	selected,
}: {
	node: NodeOf<"target">;
	selected: boolean;
}) {
	return (
		<Frame
			className="rounded-md border-2 border-emerald-600 bg-emerald-50"
			selected={selected}
		>
			<KindAndAmount node={node} />
		</Frame>
	);
}

/** What an Input or a Target box says: which it is, and its amount of its Item. */
function KindAndAmount({ node }: { node: NodeOf<"input" | "target"> }) {
	const { t } = useTranslation();
	const { bundle } = useGraphContext();
	const { amountText } = useNames(bundle.items);
	const text = amountText(node.amount, node.item);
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

/** What selecting a node offers, shown just above it while it is selected. */
function Offer({ children }: { children: ReactNode }) {
	return (
		<NodeToolbar
			position={Position.Top}
			className="max-w-sm rounded-md border border-gray-300 bg-white p-2 text-sm shadow-md"
		>
			{children}
		</NodeToolbar>
	);
}

function useGraphContext() {
	const context = useContext(GraphContext);
	if (!context) throw new Error("A node is drawn outside FlowsheetGraph");
	return context;
}

/**
 * A box's text and its Item's ID, for the tooltip of text that may be cut
 * short. The lists show an Item's ID on hover too.
 */
function withId(text: string, item: ItemId): string {
	return `${text}\n${item}`;
}
