import ELK from "elkjs/lib/elk.bundled.js";
import { describe, expect, it } from "vitest";
import type { GraphNode } from "./graph";
import {
	type GraphShape,
	type Layout,
	layOutGraph,
	nodeSizes,
	type Point,
} from "./layout";

type Graph = GraphShape;
type Node = Graph["nodes"][number];

function graph(
	nodes: [GraphNode["kind"], string][],
	edges: [string, string][],
): Graph {
	return {
		nodes: nodes.map(([kind, id]) => ({ kind, id })),
		edges: edges.map(([from, to]) => ({ id: `${from}->${to}`, from, to })),
	};
}

/**
 * A chain of three Processes, where a second Input feeds only the last
 * Process and a second Target draws from the middle. Left alone, ELK would
 * put both next to their neighbours, in the middle of the chain.
 */
const chain = graph(
	[
		["input", "input A"],
		["stream", "A"],
		["process", "make B"],
		["stream", "B"],
		["process", "make C"],
		["stream", "C"],
		["process", "make D"],
		["stream", "D"],
		["target", "target D"],
		["input", "input E"],
		["stream", "E"],
		["target", "target B"],
	],
	[
		["input A", "A"],
		["A", "make B"],
		["make B", "B"],
		["B", "make C"],
		["make C", "C"],
		["C", "make D"],
		["make D", "D"],
		["D", "target D"],
		["input E", "E"],
		["E", "make D"],
		["B", "target B"],
	],
);

/** Saplings grow into Logs, and Logs drop Saplings that are planted again. */
const loop = graph(
	[
		["input", "input dirt"],
		["stream", "dirt"],
		["process", "grow log"],
		["stream", "log"],
		["process", "drop sapling"],
		["stream", "sapling"],
		["target", "target log"],
	],
	[
		["input dirt", "dirt"],
		["dirt", "grow log"],
		["sapling", "grow log"],
		["grow log", "log"],
		["log", "drop sapling"],
		["drop sapling", "sapling"],
		["log", "target log"],
	],
);

/**
 * Iron Ingots made from Blocks of Iron, made from Iron Ingots. The Loop is
 * left out of the results, so an Input covers the Target, and the Block
 * Stream is reached only through the Loop.
 */
const leftOutLoop = graph(
	[
		["input", "input ingot"],
		["stream", "ingot"],
		["process", "make ingot"],
		["process", "make block"],
		["stream", "block"],
		["target", "target ingot"],
	],
	[
		["input ingot", "ingot"],
		["block", "make ingot"],
		["make ingot", "ingot"],
		["ingot", "make block"],
		["make block", "block"],
		["ingot", "target ingot"],
	],
);

async function layOut(graph: Graph) {
	const layout = await layOutGraph(graph, new ELK());
	const at = (id: string): Point => {
		const point = layout.nodes.get(id);
		if (!point) throw new Error(`${id} has no position`);
		return point;
	};
	return { layout, at };
}

/** The box `node` takes up where it is laid out. */
function boxOf(node: Node, at: (id: string) => Point) {
	return { ...at(node.id), ...nodeSizes[node.kind] };
}

/**
 * The connections of `graph` whose routes pass through a node, or don't start
 * on the edge of the node they leave and end on the edge of the node they enter.
 */
function misrouted(graph: Graph, layout: Layout, at: (id: string) => Point) {
	const byId = new Map(graph.nodes.map((node) => [node.id, node]));
	const boxNamed = (id: string) => {
		const node = byId.get(id);
		if (!node) throw new Error(`No node ${id}`);
		return boxOf(node, at);
	};
	type Box = ReturnType<typeof boxNamed>;
	const inside = ({ x, y }: Point, box: Box) =>
		x > box.x + 1 &&
		x < box.x + box.width - 1 &&
		y > box.y + 1 &&
		y < box.y + box.height - 1;
	const onEdge = (point: Point, box: Box) =>
		point.x >= box.x - 1 &&
		point.x <= box.x + box.width + 1 &&
		point.y >= box.y - 1 &&
		point.y <= box.y + box.height + 1 &&
		!inside(point, box);
	/** Every point along a route, a pixel apart. */
	const along = (route: Point[]) =>
		route.slice(1).flatMap((end, i) => {
			const start = route[i] ?? end;
			const steps = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y));
			return Array.from({ length: steps + 1 }, (_, step) => ({
				x: start.x + ((end.x - start.x) * step) / Math.max(steps, 1),
				y: start.y + ((end.y - start.y) * step) / Math.max(steps, 1),
			}));
		});

	return graph.edges.flatMap(({ id, from, to }) => {
		const route = layout.edges.get(id);
		if (!route || route.length < 2) return [`${id} has no route`];
		const [first] = route;
		const last = route.at(-1);
		const problems = [];
		if (!first || !onEdge(first, boxNamed(from))) {
			problems.push(`${id} doesn't start on ${from}`);
		}
		if (!last || !onEdge(last, boxNamed(to))) {
			problems.push(`${id} doesn't end on ${to}`);
		}
		for (const node of graph.nodes) {
			const box = boxOf(node, at);
			if (along(route).some((point) => inside(point, box))) {
				problems.push(`${id} passes through ${node.id}`);
			}
		}
		return problems;
	});
}

/** Whether any two nodes of `graph` overlap where they're laid out. */
function overlaps(graph: Graph, at: (id: string) => Point): string[] {
	const boxes = graph.nodes.map((node) => ({
		id: node.id,
		...boxOf(node, at),
	}));
	return boxes.flatMap((a, i) =>
		boxes
			.slice(i + 1)
			.filter(
				(b) =>
					a.x < b.x + b.width &&
					b.x < a.x + a.width &&
					a.y < b.y + b.height &&
					b.y < a.y + a.height,
			)
			.map((b) => `${a.id} overlaps ${b.id}`),
	);
}

describe("laying out the graph of a Flowsheet", () => {
	it.each([
		["a chain of Processes", chain],
		["a Loop left out of the results", leftOutLoop],
	])(
		"puts every Input at the left and every Target at the right, in %s",
		async (_, graph) => {
			const { at } = await layOut(graph);

			const xOf = (kind: GraphNode["kind"]) =>
				graph.nodes
					.filter((node) => node.kind === kind)
					.map(({ id }) => at(id).x);
			const others = (kind: GraphNode["kind"]) =>
				graph.nodes
					.filter((node) => node.kind !== kind)
					.map(({ id }) => at(id).x);
			expect(Math.max(...xOf("input"))).toBeLessThan(
				Math.min(...others("input")),
			);
			expect(Math.min(...xOf("target"))).toBeGreaterThan(
				Math.max(...others("target")),
			);
		},
	);

	it("flows from left to right along every connection", async () => {
		const { at } = await layOut(chain);

		const backwards = chain.edges.filter(
			({ from, to }) => at(from).x >= at(to).x,
		);
		expect(backwards).toEqual([]);
	});

	it("keeps nodes from overlapping", async () => {
		const { at } = await layOut(chain);

		expect(overlaps(chain, at)).toEqual([]);
	});

	it("routes each connection around the nodes in between", async () => {
		const { layout, at } = await layOut(chain);

		expect(misrouted(chain, layout, at)).toEqual([]);
	});

	it("lays out a connection that points back left, as a Loop has", async () => {
		const { layout, at } = await layOut(loop);

		expect(misrouted(loop, layout, at)).toEqual([]);
		expect(layout.nodes.size).toBe(loop.nodes.length);
		expect(overlaps(loop, at)).toEqual([]);
		expect(at("input dirt").x).toBeLessThan(at("grow log").x);
		expect(at("target log").x).toBeGreaterThan(at("drop sapling").x);
	});
});
