import ELK from "elkjs/lib/elk.bundled.js";
import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { solve } from "../solver/solve";
import {
	bundleOf,
	crafting,
	type FlowsheetSketch,
	fills,
	finishedWoodenTools,
	log,
	makePickaxe,
	makePlanks,
	makeSticks,
	pickaxe,
	planks,
	process,
	stick,
	sword,
	target,
	woodworking,
} from "../testing/woodworking";
import { flowsheetGraph, type Graph, type GraphNode } from "./graph";
import {
	cardHeaderHeight,
	cardPadding,
	type GraphShape,
	layOutGraph,
	leftoverTagSize,
	type Point,
	pillHeight,
	rowHeight,
	type Size,
	shapeOf,
	tagSize,
	targetsEndView,
} from "./layout";

/** How big each node is drawn: in the app, as measured once drawn. */
function sizeOf(node: GraphNode): Size {
	switch (node.kind) {
		case "process":
			return {
				width: 200,
				height:
					cardHeaderHeight +
					2 * cardPadding +
					rowHeight * Math.max(node.ingredients.length, node.outputs.length),
			};
		case "stream":
			// Room for the Leftover's tag under the pill: 6 pixels down, 20 tall.
			return {
				width: 120,
				height: pillHeight(node) + (node.leftover.isZero() ? 0 : 26),
			};
		case "gather":
			return tagSize;
		case "leftover":
			return leftoverTagSize;
	}
}

/** The graph of the Bundle's one Flowsheet, and how big each node of it is drawn. */
function drawn(bundle: Bundle): { graph: Graph; sizes: Map<string, Size> } {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	const graph = flowsheetGraph(bundle, flowsheet, solve(bundle, flowsheet));
	return {
		graph,
		sizes: new Map(graph.nodes.map((node) => [node.id, sizeOf(node)])),
	};
}

/** The shape of the graph of the Bundle's one Flowsheet. */
function shapeFor(bundle: Bundle): GraphShape {
	const { graph, sizes } = drawn(bundle);
	return shapeOf(graph, sizes);
}

/** A tree farm that replants its own Saplings, the Dirt gathered into a Stream. */
const sapling = "minecraft:oak_sapling";
const dirt = "minecraft:dirt";
const treeFarm = bundleOf(
	[
		crafting(
			[
				[sapling, 1],
				[dirt, 1],
			],
			[
				[log, 4],
				[sapling, 2],
			],
		),
	],
	{
		targets: [target([log, 1], 9)],
		processes: [
			process(
				0,
				[
					[sapling, 1],
					[dirt, 1],
				],
				[
					[log, 1],
					[sapling, 1],
				],
			),
		],
	},
);

async function layOut(shape: GraphShape) {
	const layout = await layOutGraph(shape, new ELK());
	const at = (id: string): Point => {
		const point = layout.nodes.get(id);
		if (!point) throw new Error(`${id} has no position`);
		return point;
	};
	const nodeOf = (id: string) => {
		const node = shape.nodes.find((node) => node.id === id);
		if (!node) throw new Error(`No node ${id}`);
		return node;
	};
	/** Where the port named `port` of the node `id` is laid out. */
	const portAt = ({ node, port }: { node: string; port: string }): Point => {
		const { width, ports } = nodeOf(node);
		const found = ports.find(({ id }) => id === port);
		if (!found) throw new Error(`No port ${port} on ${node}`);
		const { x, y } = at(node);
		return { x: found.side === "in" ? x : x + width, y: y + found.y };
	};
	const boxOf = (id: string) => ({ ...at(id), ...nodeOf(id) });
	return { layout, at, portAt, boxOf };
}

/** Whether `point` is within a pixel of `expected`. */
function near(point: Point | undefined, expected: Point): boolean {
	return (
		!!point &&
		Math.abs(point.x - expected.x) <= 1 &&
		Math.abs(point.y - expected.y) <= 1
	);
}

/**
 * The lines of `shape` that don't start at the port they leave and end at the
 * port they enter, or that pass through a node.
 */
function misrouted(
	shape: GraphShape,
	{ layout, portAt, boxOf }: Awaited<ReturnType<typeof layOut>>,
) {
	type Box = ReturnType<typeof boxOf>;
	const inside = ({ x, y }: Point, box: Box) =>
		x > box.x + 1 &&
		x < box.x + box.width - 1 &&
		y > box.y + 1 &&
		y < box.y + box.height - 1;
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

	return shape.edges.flatMap(({ id, from, to }) => {
		const route = layout.edges.get(id);
		if (!route || route.length < 2) return [`${id} has no route`];
		const problems = [];
		if (!near(route[0], portAt(from))) {
			problems.push(`${id} doesn't start at its port`);
		}
		if (!near(route.at(-1), portAt(to))) {
			problems.push(`${id} doesn't end at its port`);
		}
		for (const node of shape.nodes) {
			if (along(route).some((point) => inside(point, boxOf(node.id)))) {
				problems.push(`${id} passes through ${node.id}`);
			}
		}
		return problems;
	});
}

/** Whether any two nodes of `shape` overlap where they're laid out. */
function overlaps(
	shape: GraphShape,
	boxOf: (id: string) => Point & Size,
): string[] {
	const boxes = shape.nodes.map(({ id }) => ({ id, ...boxOf(id) }));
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
	it("starts and ends every line at its ports, around the nodes in between", async () => {
		const shape = shapeFor(bundleOf(woodworking, finishedWoodenTools));
		const laidOut = await layOut(shape);

		expect(misrouted(shape, laidOut)).toEqual([]);
		expect(overlaps(shape, laidOut.boxOf)).toEqual([]);
	});

	it("flows from left to right along every line", async () => {
		const shape = shapeFor(bundleOf(woodworking, finishedWoodenTools));
		const { portAt } = await layOut(shape);

		const backwards = shape.edges.filter(
			({ from, to }) => portAt(from).x >= portAt(to).x,
		);
		expect(backwards).toEqual([]);
	});

	it.each([
		["at the first card", finishedWoodenTools],
		[
			"at a card further right",
			{
				targets: [target([pickaxe, 1], 1)],
				// Sticks gathered at the pickaxe, which draws Planks made from Logs.
				processes: [
					fills(makePickaxe, [pickaxe, 1], [[planks, 1]]),
					fills(makePlanks, [planks, 1], []),
				],
			},
		],
	])(
		"puts each GATHER tag just left of the port it gathers into, %s",
		async (_, sketch) => {
			const shape = shapeFor(bundleOf(woodworking, sketch));
			const { portAt, boxOf } = await layOut(shape);

			const gathers = shape.edges.filter(({ from }) =>
				from.node.startsWith("gather:"),
			);
			expect(gathers).not.toEqual([]);
			for (const { from, to } of gathers) {
				const tag = boxOf(from.node);
				const port = portAt(to);
				expect(port.x - (tag.x + tag.width)).toBeGreaterThan(0);
				expect(port.x - (tag.x + tag.width)).toBeLessThanOrEqual(48);
			}
		},
	);

	/** Sawing a Log into 6 Planks and 1 Sawdust, then 2 Planks into 4 Sticks. */
	const sawdust = "mekanism:sawdust";
	const stick = "minecraft:stick";
	const sawing = [
		crafting(
			[[log, 1]],
			[
				[planks, 6],
				[sawdust, 1],
			],
		),
		crafting(
			[
				[planks, 2],
				[sawdust, 1],
			],
			[[stick, 4]],
		),
	];
	it.each([
		[
			"at the last card",
			{
				targets: [target([planks, 1], 6)],
				processes: [fills(0, [planks, 1], [])],
			},
		],
		[
			"at a card further left, beside lines that pass it",
			{
				targets: [target([stick, 1], 4)],
				// The Sticks gather their Sawdust, so the Sawmill's is left over.
				processes: [
					fills(1, [stick, 1], [[planks, 1]]),
					fills(0, [planks, 1], []),
				],
			},
		],
	])(
		"puts each Leftover tag just right of the Output it hangs from, %s",
		async (_, sketch) => {
			const shape = shapeFor(bundleOf(sawing, sketch));
			const laidOut = await layOut(shape);
			const { portAt, boxOf } = laidOut;

			const leftovers = shape.edges.filter(({ to }) =>
				to.node.startsWith("leftover:"),
			);
			expect(leftovers).not.toEqual([]);
			for (const { from, to } of leftovers) {
				const tag = boxOf(to.node);
				const port = portAt(from);
				expect(tag.x - port.x).toBeGreaterThan(0);
				expect(tag.x - port.x).toBeLessThanOrEqual(48);
			}
			expect(misrouted(shape, laidOut)).toEqual([]);
			expect(overlaps(shape, laidOut.boxOf)).toEqual([]);
		},
	);

	it("puts the Targets nothing draws from at the right", async () => {
		const shape = shapeFor(bundleOf(woodworking, finishedWoodenTools));
		const { at } = await layOut(shape);

		const targets = [`stream:${pickaxe}#1`, `stream:${sword}#1`];
		const others = shape.nodes.filter(({ id }) => !targets.includes(id));
		for (const id of targets) {
			expect(at(id).x).toBeGreaterThan(
				Math.max(...others.map((node) => at(node.id).x)),
			);
		}
	});

	it("lays out a Loop, its line pointing back left", async () => {
		const shape = shapeFor(treeFarm);
		const laidOut = await layOut(shape);

		expect(laidOut.layout.nodes.size).toBe(shape.nodes.length);
		expect(misrouted(shape, laidOut)).toEqual([]);
		expect(overlaps(shape, laidOut.boxOf)).toEqual([]);
	});
});

describe("the shape of a graph", () => {
	it("gives a card a port on its left for each Ingredient's row and on its right for each Output's, a row apart", () => {
		const shape = shapeFor(bundleOf(woodworking, finishedWoodenTools));
		const pickaxeCard = shape.nodes.find(({ id }) => id === "process:0");

		expect(pickaxeCard?.ports.map(({ side, y }) => `${side} ${y}`)).toEqual([
			"in 56",
			"in 80",
			"out 56",
		]);
	});

	it("leaves the layout as it was when only amounts change", () => {
		const one = shapeFor(bundleOf(woodworking, finishedWoodenTools));
		const more: FlowsheetSketch = {
			...finishedWoodenTools,
			targets: [target([pickaxe, 1], 5), target([sword, 1], 3)],
		};

		expect(shapeFor(bundleOf(woodworking, more))).toEqual(one);
	});
});

describe("where a phone's graph opens", () => {
	/** The graph's box on a phone 390 pixels wide: the page's 16-pixel margins and the card's border off its sides. */
	const phoneBox: Size = { width: 356, height: 300 };

	/** The graph of the Bundle's one Flowsheet laid out and opened in `box`, and where its nodes then are in the box. */
	async function opened(bundle: Bundle, box: Size) {
		const { graph, sizes } = drawn(bundle);
		const { layout, boxOf } = await layOut(shapeOf(graph, sizes));
		const view = targetsEndView(graph, layout, sizes, box);
		const inBox = (id: string) => {
			const { x, y, width, height } = boxOf(id);
			if (!view) throw new Error("The graph opens fitted");
			return {
				left: x * view.zoom + view.x,
				right: (x + width) * view.zoom + view.x,
				top: y * view.zoom + view.y,
				bottom: (y + height) * view.zoom + view.y,
			};
		};
		return { graph, view, inBox };
	}

	it("opens the wooden tools at 100%, their right edge 16 pixels inside the box and their Targets halfway down it", async () => {
		const { graph, view, inBox } = await opened(
			bundleOf(woodworking, finishedWoodenTools),
			phoneBox,
		);

		expect(view?.zoom).toBe(1);
		const right = Math.max(...graph.nodes.map(({ id }) => inBox(id).right));
		expect(right).toBeCloseTo(phoneBox.width - 16);
		const targets = [`stream:${pickaxe}#1`, `stream:${sword}#1`].map(inBox);
		for (const target of targets) {
			expect(target.left).toBeGreaterThanOrEqual(0);
			expect(target.right).toBeLessThanOrEqual(phoneBox.width);
			expect(target.top).toBeGreaterThanOrEqual(0);
			expect(target.bottom).toBeLessThanOrEqual(phoneBox.height);
		}
		const top = Math.min(...targets.map((target) => target.top));
		const bottom = Math.max(...targets.map((target) => target.bottom));
		expect((top + bottom) / 2).toBeCloseTo(phoneBox.height / 2);
	});

	it("centers on the Targets it shows, not on one further left out of view", async () => {
		// The Oak Planks are a Target too, but the Sticks and the pickaxe are
		// made from them, so they sit in the middle of the graph.
		const { view, inBox } = await opened(
			bundleOf(woodworking, {
				targets: [target([planks, 1], 2), target([pickaxe, 1], 1)],
				processes: [
					fills(
						makePickaxe,
						[pickaxe, 1],
						[
							[planks, 1],
							[stick, 1],
						],
					),
					fills(makeSticks, [stick, 1], [[planks, 1]]),
					fills(makePlanks, [planks, 1], [[log, 1]]),
				],
			}),
			phoneBox,
		);

		expect(view?.zoom).toBe(1);
		expect(inBox(`stream:${planks}#1`).right).toBeLessThan(0);
		const end = inBox(`stream:${pickaxe}#1`);
		expect((end.top + end.bottom) / 2).toBeCloseTo(phoneBox.height / 2);
	});

	it("opens a graph that fits at 100% fitted, as on a computer", async () => {
		const { view } = await opened(
			bundleOf(woodworking, { targets: [target([pickaxe, 1], 1)] }),
			phoneBox,
		);

		expect(view).toBeNull();
	});
});
