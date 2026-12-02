import "@xyflow/react/dist/style.css";
import {
	Background,
	BackgroundVariant,
	type Edge,
	type EdgeProps,
	type FitViewOptions,
	type OnNodesChange,
	Panel,
	ReactFlow,
	ReactFlowProvider,
	useReactFlow,
	useUpdateNodeInternals,
} from "@xyflow/react";
import { type ReactNode, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Bundle, Flowsheet, ItemId } from "../bundle";
import { FitGlyph, MinusGlyph, PlusGlyph } from "../glyphs";
import { graphFrameClass } from "../styles";
import { useItemText } from "../useItemText";
import { elkInWorker } from "./elk";
import {
	type FlowNode,
	type Hover,
	HoverContext,
	NodeBox,
	nothingHovered,
	shownFor,
} from "./GraphNodes";
import type { Graph, GraphNode } from "./graph";
import {
	type GraphShape,
	type Layout,
	layOutGraph,
	type Point,
	type Size,
	shapeOf,
} from "./layout";

/**
 * A line as React Flow draws it: along the route the layout gave it, in its
 * Item's color. A GATHER tag's line is dashed amber, and an invalid one
 * dashed red.
 */
type FlowEdge = Edge<
	{
		route: Point[];
		item: ItemId;
		color: string;
		gathers: boolean;
		invalid: boolean;
	},
	"line"
>;

export interface GraphProps {
	graph: Graph;
	bundle: Bundle;
	/** The Flowsheet the graph is of. */
	flowsheet: Flowsheet;
}

const nodeTypes = { box: NodeBox };
const edgeTypes = { line: Line };

/** Padding in pixels. Small graphs aren't blown up past their real size. */
const fitViewOptions: FitViewOptions = { padding: 32, maxZoom: 1 };

/** How round a line's bends are at most, in pixels. */
const bendRadius = 14;

/**
 * The Flowsheet drawn as a graph that flows from left to right: Process
 * cards, Stream pills in their Items' colors, green Targets, and GATHER tags.
 * The layout is automatic. The player pans by dragging empty space and zooms
 * with the wheel, a pinch, or the buttons in the corner; the graph opens
 * showing all of it. Pointing at a Stream or a line highlights its Item.
 */
export function FlowsheetGraph(props: GraphProps) {
	return (
		<ReactFlowProvider>
			<GraphView {...props} />
		</ReactFlowProvider>
	);
}

function GraphView({ graph, bundle, flowsheet }: GraphProps) {
	const { t } = useTranslation();
	const { iconOf } = useItemText(bundle.items);
	const { sizes, onNodesChange } = useMeasuredSizes();
	const { layout, fits } = useLayout(graph, sizes);
	const [hover, setHover] = useState<Hover>(nothingHovered);

	// Laid out anew with other nodes or lines, the graph is shown whole again.
	const { fitView } = useReactFlow();
	useEffect(() => {
		if (fits > 0) void fitView(fitViewOptions);
	}, [fits, fitView]);

	// A Process card keeps its node when its rows change, as when its Recipe or
	// an Item's ID is edited while the graph shows, so React Flow is told to
	// find its ports anew; until then, lines to its new ports can't be drawn.
	const updateNodeInternals = useUpdateNodeInternals();
	const cardPorts = JSON.stringify(
		graph.nodes.flatMap((node) =>
			node.kind === "process"
				? [
						[
							node.id,
							...[...node.ingredients, ...node.outputs].map((row) => row.port),
						],
					]
				: [],
		),
	);
	useEffect(() => {
		const cards: string[][] = JSON.parse(cardPorts);
		updateNodeInternals(cards.map(([id]) => id ?? ""));
	}, [cardPorts, updateNodeInternals]);

	const tags = new Set(
		graph.nodes.filter(({ kind }) => kind === "gather").map(({ id }) => id),
	);
	const nodes = graph.nodes.map((node): FlowNode => {
		// A node the layout hasn't placed yet is drawn hidden, so it can be
		// measured for the layout.
		const point = layout?.nodes.get(node.id);
		const measured = sizes.get(node.id);
		return {
			id: node.id,
			type: "box",
			data: { node, bundle, flowsheet },
			position: point ?? { x: 0, y: 0 },
			...(measured && { measured }),
			...(!point && { style: { visibility: "hidden" } }),
			domAttributes: { "aria-roledescription": t(roleOf(node)) },
		};
	});
	const edges = graph.edges.map(({ id, from, to, item, invalid }): FlowEdge => {
		const route = layout?.edges.get(id) ?? [];
		return {
			id,
			type: "line",
			source: from.node,
			sourceHandle: from.port,
			target: to.node,
			targetHandle: to.port,
			data: {
				route,
				item,
				color: iconOf(item).color,
				gathers: tags.has(from.node),
				invalid,
			},
			hidden: route.length < 2,
		};
	});

	return (
		<HoverContext value={hover}>
			<div className={graphFrameClass}>
				<ReactFlow
					nodes={nodes}
					edges={edges}
					nodeTypes={nodeTypes}
					edgeTypes={edgeTypes}
					onNodesChange={onNodesChange}
					nodesDraggable={false}
					nodesConnectable={false}
					nodesFocusable={false}
					edgesFocusable={false}
					elementsSelectable={false}
					deleteKeyCode={null}
					selectionKeyCode={null}
					multiSelectionKeyCode={null}
					minZoom={0.1}
					onNodeMouseEnter={(_, { data: { node } }) => {
						if (node.kind === "stream") {
							setHover({ item: node.item, pill: node.id });
						}
					}}
					onNodeMouseLeave={() => setHover(nothingHovered)}
					onEdgeMouseEnter={(_, { data }) => {
						if (data) setHover({ item: data.item, pill: null });
					}}
					onEdgeMouseLeave={() => setHover(nothingHovered)}
				>
					{/* The same dots as `dot-grid` in index.css, where there is no graph yet. */}
					<Background
						variant={BackgroundVariant.Dots}
						gap={20}
						size={1.5}
						color="var(--color-dot)"
					/>
					<ZoomButtons />
				</ReactFlow>
			</div>
		</HoverContext>
	);
}

/** What a node is called for a screen reader. */
function roleOf(node: GraphNode) {
	switch (node.kind) {
		case "process":
			return "graph.process";
		case "stream":
			return node.wanted ? "graph.target" : "graph.stream";
		case "gather":
			return "graph.input";
	}
}

/**
 * Where the nodes of `graph` go, laid out off the main thread once each has
 * its size in `sizes`, as measured once drawn. Only the graph's shape is laid
 * out, so a change to amounts that leaves the sizes alone keeps the layout.
 * While a new shape is being laid out, this is still the last layout. `fits`
 * counts the layouts with other nodes or lines than the one before. A layout
 * that fails is thrown to the error boundary around the graph.
 */
function useLayout(
	graph: Graph,
	sizes: Map<string, Size>,
): { layout: Layout | null; fits: number } {
	const shape = graph.nodes.every(({ id }) => sizes.has(id))
		? JSON.stringify(shapeOf(graph, sizes))
		: null;
	const [laidOut, setLaidOut] = useState<{
		layout: Layout | null;
		/** The IDs of the nodes and lines laid out. */
		of: string;
		fits: number;
	}>({ layout: null, of: "", fits: 0 });

	useEffect(() => {
		if (!shape) return;
		let current = true;
		const parsed = JSON.parse(shape) as GraphShape;
		const of = JSON.stringify([
			parsed.nodes.map(({ id }) => id),
			parsed.edges.map(({ id }) => id),
		]);
		layOutGraph(parsed, elkInWorker()).then(
			(layout) => {
				if (!current) return;
				setLaidOut((last) => ({
					layout,
					of,
					fits: last.of === of ? last.fits : last.fits + 1,
				}));
			},
			(error: unknown) => {
				if (current) {
					setLaidOut(() => {
						throw error;
					});
				}
			},
		);
		return () => {
			current = false;
		};
	}, [shape]);

	return { layout: laidOut.layout, fits: laidOut.fits };
}

/**
 * How big each node is drawn, by ID, as React Flow measures it, rounded up
 * to whole pixels. The nodes hand their sizes back to React Flow, which would
 * otherwise forget them each time they change.
 */
function useMeasuredSizes() {
	const [sizes, setSizes] = useState<Map<string, Size>>(() => new Map());
	const onNodesChange: OnNodesChange<FlowNode> = (changes) => {
		const measured = changes
			.getByType("dimensions")
			.flatMap(({ id, dimensions }) =>
				dimensions?.width && dimensions.height
					? [
							[
								id,
								{
									width: Math.ceil(dimensions.width),
									height: Math.ceil(dimensions.height),
								},
							] as const,
						]
					: [],
			);
		if (measured.length === 0) return;
		setSizes((last) => {
			const changed = measured.filter(([id, { width, height }]) => {
				const size = last.get(id);
				return size?.width !== width || size.height !== height;
			});
			return changed.length > 0 ? new Map([...last, ...changed]) : last;
		});
	};
	return { sizes, onNodesChange };
}

/**
 * A line, drawn along the route the layout gave it, with its bends rounded.
 * ELK routes it around the nodes in between, also when it points back left.
 * While its Item is highlighted it is thicker; while another is, it fades.
 * A wider, unseen stroke along it catches the pointer: React Flow turns
 * pointer events off on lines that can't be selected.
 */
function Line({ data }: EdgeProps<FlowEdge>) {
	const { item: hovered } = useContext(HoverContext);
	if (!data) return null;
	const { route, item, color, gathers, invalid } = data;
	const on = hovered === item;
	const look = gathers
		? {
				stroke: "var(--color-gather-line)",
				strokeWidth: on ? 2.5 : 1.5,
				strokeDasharray: "3 3",
			}
		: {
				stroke: invalid ? "var(--color-danger-line)" : color,
				strokeWidth: on ? 3.5 : 2,
				...(invalid && { strokeDasharray: "6 4" }),
			};
	const path = routePath(route);
	return (
		<>
			<path
				d={path}
				fill="none"
				strokeLinecap="round"
				style={{
					...look,
					opacity: shownFor(hovered, item),
					transition: "opacity 150ms, stroke-width 150ms",
				}}
			/>
			<path
				d={path}
				fill="none"
				stroke="transparent"
				strokeWidth={16}
				style={{ pointerEvents: "stroke" }}
			/>
		</>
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

/** +, −, and fit, stacked in the bottom-left corner. */
function ZoomButtons() {
	const { t } = useTranslation();
	const { zoomIn, zoomOut, fitView } = useReactFlow();
	const button = (label: string, onClick: () => void, glyph: ReactNode) => (
		<button
			type="button"
			aria-label={label}
			title={label}
			onClick={onClick}
			className="flex size-8 items-center justify-center rounded-lg border border-line-strong bg-surface text-ink-soft shadow-card hover:bg-hover"
		>
			{glyph}
		</button>
	);
	return (
		<Panel
			position="bottom-left"
			role="group"
			aria-label={t("graph.zoom")}
			className="flex flex-col gap-1"
		>
			{button(t("graph.zoomIn"), () => void zoomIn(), <PlusGlyph />)}
			{button(t("graph.zoomOut"), () => void zoomOut(), <MinusGlyph />)}
			{button(
				t("graph.fitView"),
				() => void fitView(fitViewOptions),
				<FitGlyph />,
			)}
		</Panel>
	);
}
