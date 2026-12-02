import type { ELK, ElkNode, ElkPort } from "elkjs/lib/elk-api";
import type { Fraction } from "../fraction";
import {
	type Graph,
	type GraphNode,
	gatherPort,
	leftoverPort,
	type Port,
	pillPorts,
} from "./graph";

export interface Size {
	width: number;
	height: number;
}

/** A point in the graph's own coordinates, which zooming and panning leave as they are. */
export interface Point {
	x: number;
	y: number;
}

/*
 * The heights of the parts of the drawing, in pixels. The cards and pills are
 * drawn to them, and the layout places their ports by them.
 */

/** The header of a Process card: its Machine and Runs. */
export const cardHeaderHeight = 36;
/** The space above a card's first row and below its last. */
export const cardPadding = 8;
/** One row of a card: an Ingredient, an Output, or one of each. */
export const rowHeight = 24;
/** A GATHER tag. */
export const tagSize: Size = { width: 92, height: 22 };
/** A Leftover tag, beside an Output or under a Stream's pill. */
export const leftoverTagSize: Size = { width: 76, height: 20 };

/** How far down a Process card the port of its row numbered `row`, from 0, is. */
export function rowPortY(row: number): number {
	return cardHeaderHeight + cardPadding + row * rowHeight + rowHeight / 2;
}

/** How tall a Stream's pill is: a Target's is taller. Its Leftover's tag hangs under it. */
export function pillHeight({ wanted }: { wanted: Fraction | null }): number {
	return wanted ? 32 : 28;
}

/**
 * A port of a node, where lines attach: on its left edge for what goes in, on
 * its right edge for what comes out, `y` pixels from its top.
 */
export interface ShapePort {
	id: string;
	side: "in" | "out";
	y: number;
}

/** A node as the layout sees it: how big it is, and where its ports are. */
export interface ShapeNode extends Size {
	id: string;
	ports: ShapePort[];
	/** Where it goes among the nodes beside it. */
	place: "last" | "beforeNext" | "afterPrevious" | null;
}

/**
 * What the layout depends on: the nodes, how big they are and where their
 * ports are, and the lines between the ports. A change to amounts that leaves
 * the sizes alone leaves it as it was.
 */
export interface GraphShape {
	nodes: ShapeNode[];
	edges: { id: string; from: Port; to: Port }[];
}

/** Where the nodes and lines of a graph go. */
export interface Layout {
	/** Each node's top left corner, by its ID. */
	nodes: Map<string, Point>;
	/** Each line's route, by its ID: from the port it leaves, through each bend, to the port it enters. */
	edges: Map<string, Point[]>;
}

/**
 * The shape of `graph`, each node of the size in `sizes`. A Target nothing
 * draws from goes at the right, after everything else. A GATHER tag goes just
 * before what it gathers into, and a Leftover tag just after the Output it
 * hangs from.
 */
export function shapeOf(graph: Graph, sizes: Map<string, Size>): GraphShape {
	const drawnFrom = new Set(graph.edges.map(({ from }) => from.node));
	const placeOf = (node: GraphNode): ShapeNode["place"] => {
		switch (node.kind) {
			case "gather":
				return "beforeNext";
			case "leftover":
				return "afterPrevious";
			case "stream":
				return node.wanted && !drawnFrom.has(node.id) ? "last" : null;
			case "process":
				return null;
		}
	};
	return {
		nodes: graph.nodes.map((node) => {
			const size = sizes.get(node.id);
			if (!size) throw new Error(`No size for ${node.id}`);
			const { width, height } = size;
			return {
				id: node.id,
				width,
				height,
				ports: portsOf(node),
				place: placeOf(node),
			};
		}),
		edges: graph.edges.map(({ id, from, to }) => ({ id, from, to })),
	};
}

/** The ports of `node`: a card's at each of its rows, a pill's and a tag's halfway down. */
function portsOf(node: GraphNode): ShapePort[] {
	switch (node.kind) {
		case "process": {
			return [
				...node.ingredients.map(({ port }, row) => ({
					id: port,
					side: "in" as const,
					y: rowPortY(row),
				})),
				...node.outputs.map(({ port }, row) => ({
					id: port,
					side: "out" as const,
					y: rowPortY(row),
				})),
			];
		}
		case "stream": {
			const y = pillHeight(node) / 2;
			return [
				{ id: pillPorts.in, side: "in", y },
				{ id: pillPorts.out, side: "out", y },
			];
		}
		case "gather":
			return [{ id: gatherPort, side: "out", y: tagSize.height / 2 }];
		case "leftover":
			return [{ id: leftoverPort, side: "in", y: leftoverTagSize.height / 2 }];
	}
}

/** The ID ELK knows the port `port` of a node by, unlike any other port's. */
function elkPortId({ node, port }: Port): string {
	return JSON.stringify([node, port]);
}

/**
 * Places the nodes of `graph` with ELK's layered layout, flowing from left to
 * right, and routes each line from port to port around the nodes in between.
 * `elk` runs the layout, in a web worker in the app.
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
			// Routes around the nodes in between, also for a line that points back.
			"elk.edgeRouting": "ORTHOGONAL",
			"elk.layered.spacing.nodeNodeBetweenLayers": "40",
			"elk.spacing.nodeNode": "28",
			"elk.spacing.edgeNode": "16",
			"elk.spacing.edgeEdge": "10",
		},
		children: graph.nodes.map(({ id, width, height, ports, place }) => ({
			id,
			width,
			height,
			layoutOptions: {
				"elk.portConstraints": "FIXED_POS",
				...(place === "last" && {
					"elk.layered.layering.layerConstraint": "LAST_SEPARATE",
				}),
				// Against the right of its layer, so next to what it goes into.
				...(place === "beforeNext" && { "elk.alignment": "RIGHT" }),
				// Against the left of its layer, so next to what it comes from.
				...(place === "afterPrevious" && { "elk.alignment": "LEFT" }),
			},
			ports: ports.map(
				({ id: port, side, y }): ElkPort => ({
					id: elkPortId({ node: id, port }),
					x: side === "in" ? 0 : width,
					y,
					width: 0,
					height: 0,
					layoutOptions: { "elk.port.side": side === "in" ? "WEST" : "EAST" },
				}),
			),
		})),
		edges: graph.edges.map(({ id, from, to }) => ({
			id,
			sources: [elkPortId(from)],
			targets: [elkPortId(to)],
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

/**
 * How the graph is moved and zoomed in its box: a point `p` of the graph
 * shows `p.x * zoom + x` pixels from the box's left and `p.y * zoom + y` from
 * its top.
 */
export interface View {
	x: number;
	y: number;
	zoom: number;
}

/** How much room fitting the graph in its box leaves around it, in pixels. */
export const fitPadding = 32;

/** How far the right edge of a phone's graph opens inside its box's right edge, in pixels. */
const targetsEndMargin = 16;

/** The box around `boxes`, or null when there are none. */
function bounds(
	boxes: (Point & Size)[],
): { left: number; right: number; top: number; bottom: number } | null {
	if (boxes.length === 0) return null;
	return {
		left: Math.min(...boxes.map(({ x }) => x)),
		right: Math.max(...boxes.map(({ x, width }) => x + width)),
		top: Math.min(...boxes.map(({ y }) => y)),
		bottom: Math.max(...boxes.map(({ y, height }) => y + height)),
	};
}

/**
 * Where a phone's graph opens in a box of size `box`, its nodes placed by
 * `layout`, each of the size in `sizes`: at 100%, with its right edge
 * `targetsEndMargin` inside the box's and the Targets that then show in the
 * box halfway down it. A Target further left and out of view, such as one
 * other Processes draw from, doesn't move the graph up or down. Null when all
 * of it fits in the box at 100%, with `fitPadding` around it, so that it
 * opens fitted. Nodes `layout` hasn't placed yet, as while the graph is laid
 * out anew, are left out.
 */
export function targetsEndView(
	graph: Graph,
	layout: Layout,
	sizes: Map<string, Size>,
	box: Size,
): View | null {
	const placed = graph.nodes.flatMap((node) => {
		const point = layout.nodes.get(node.id);
		const size = sizes.get(node.id);
		return point && size ? [{ node, ...point, ...size }] : [];
	});
	const all = bounds(placed);
	if (
		!all ||
		(all.right - all.left + 2 * fitPadding <= box.width &&
			all.bottom - all.top + 2 * fitPadding <= box.height)
	) {
		return null;
	}
	const x = box.width - targetsEndMargin - all.right;
	const targets = placed.filter(
		({ node }) => node.kind === "stream" && node.wanted,
	);
	const shown = targets.filter(
		({ x: left, width }) => left + x < box.width && left + width + x > 0,
	);
	const centered = bounds(shown) ?? bounds(targets) ?? all;
	return {
		x,
		y: box.height / 2 - (centered.top + centered.bottom) / 2,
		zoom: 1,
	};
}
