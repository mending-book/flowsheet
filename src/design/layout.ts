import type { ELK, ElkNode } from "elkjs/lib/elk-api";
import type { GraphEdge, GraphNode } from "./graph";

export interface Size {
	width: number;
	height: number;
}

/** A point in the graph's own coordinates, which zooming and panning leave as they are. */
export interface Point {
	x: number;
	y: number;
}

/** Where the nodes and connections of a graph go. */
export interface Layout {
	/** Each node's top left corner, by its ID. */
	nodes: Map<string, Point>;
	/**
	 * Each connection's route, by its ID: from the edge of the node it leaves,
	 * through each bend, to the edge of the node it enters.
	 */
	edges: Map<string, Point[]>;
}

/**
 * What the layout depends on: which nodes there are, of which kind, and how
 * they connect. A change to amounts alone leaves it as it was.
 */
export interface GraphShape {
	nodes: Pick<GraphNode, "id" | "kind">[];
	edges: Pick<GraphEdge, "id" | "from" | "to">[];
}

/** How big each kind of node is drawn. The layout leaves room for exactly this. */
export const nodeSizes: Record<GraphNode["kind"], Size> = {
	input: { width: 176, height: 52 },
	stream: { width: 176, height: 52 },
	process: { width: 240, height: 72 },
	target: { width: 176, height: 52 },
};

/**
 * The layer each kind of node is kept in, with no other kind in it. Left
 * alone, ELK puts an Input or a Target next to the node it is connected to,
 * which can be in the middle; and where it turns a Loop's connection around,
 * a node in the Loop can share the first or last layer.
 */
const layers: Partial<
	Record<GraphNode["kind"], "FIRST_SEPARATE" | "LAST_SEPARATE">
> = {
	input: "FIRST_SEPARATE",
	target: "LAST_SEPARATE",
};

/**
 * Places the nodes of `graph` with ELK's layered layout, flowing from left to
 * right, with the Inputs at the left and the Targets at the right. `elk` runs
 * the layout, in a web worker in the app.
 */
export async function layOutGraph(
	graph: GraphShape,
	elk: Pick<ELK, "layout">,
): Promise<Layout> {
	const root: ElkNode = {
		id: "root",
		layoutOptions: {
			"elk.algorithm": "layered",
			"elk.direction": "RIGHT",
			// Routes around the nodes in between, also for a connection that points back.
			"elk.edgeRouting": "ORTHOGONAL",
			"elk.layered.spacing.nodeNodeBetweenLayers": "32",
			"elk.spacing.edgeNode": "16",
		},
		children: graph.nodes.map((node) => {
			const layer = layers[node.kind];
			return {
				id: node.id,
				...nodeSizes[node.kind],
				...(layer && {
					layoutOptions: { "elk.layered.layering.layerConstraint": layer },
				}),
			};
		}),
		edges: graph.edges.map(({ id, from, to }) => ({
			id,
			sources: [from],
			targets: [to],
		})),
	};
	const { children = [], edges = [] } = await elk.layout(root);
	return {
		nodes: new Map(children.map(({ id, x = 0, y = 0 }) => [id, { x, y }])),
		edges: new Map(
			edges.map(({ id, sections = [] }) => [
				id,
				sections.flatMap(({ startPoint, bendPoints = [], endPoint }) => [
					startPoint,
					...bendPoints,
					endPoint,
				]),
			]),
		),
	};
}
