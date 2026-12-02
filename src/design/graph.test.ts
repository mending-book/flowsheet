import { describe, expect, it } from "vitest";
import { type Bundle, replaceRecipe } from "../bundle";
import { solve } from "../solver/solve";
import {
	bundleOf,
	crafting,
	fills,
	finishedWoodenTools,
	log,
	makePickaxe,
	makeSticks,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	process,
	stick,
	sword,
	target,
	woodworking,
} from "../testing/woodworking";
import { flowsheetGraph, type GraphNode, type Port } from "./graph";

/** The graph of the Bundle's one Flowsheet. */
function graphFor(bundle: Bundle) {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return flowsheetGraph(bundle, flowsheet, solve(bundle, flowsheet));
}

/**
 * The graph of the Bundle's one Flowsheet, written out as the player reads
 * it. A Process card is named by the Items it makes, a Stream pill by its
 * Item and number, and a GATHER tag by its Item. A line that ends at a row of
 * a card names the row's Item in brackets.
 */
function drawingOf(bundle: Bundle) {
	const graph = graphFor(bundle);
	const byId = new Map(graph.nodes.map((node) => [node.id, node]));
	const nodeAt = (id: string) => {
		const node = byId.get(id);
		if (!node) throw new Error(`No node ${id}`);
		return node;
	};

	const name = (node: GraphNode): string => {
		switch (node.kind) {
			case "process":
				return `card ${node.outputs
					.filter(({ invalid }) => !invalid)
					.map(({ item }) => item)
					.join(" + ")}`;
			case "stream":
				return `${node.wanted ? "target" : "pill"} ${node.item} ${node.stream}`;
			case "gather":
				return `gather ${node.item}`;
		}
	};
	const end = ({ node, port }: Port) => {
		const at = nodeAt(node);
		if (at.kind !== "process") return name(at);
		const row = [...at.ingredients, ...at.outputs].find(
			(row) => row.port === port,
		);
		if (!row) throw new Error(`No row for port ${port} of ${node}`);
		return `${name(at)}[${row.item}]`;
	};
	const rows = (rows: { item: string; amount: unknown; invalid: boolean }[]) =>
		rows
			.map(
				({ item, amount, invalid }) =>
					`${amount} ${item}${invalid ? " (invalid)" : ""}`,
			)
			.join(" + ");
	const shown = (node: GraphNode) => {
		switch (node.kind) {
			case "process":
				return `${name(node)}: ×${node.runs}, ${rows(node.ingredients)} → ${rows(node.outputs)}`;
			case "stream":
				return `${name(node)}: ${node.wanted ? `${node.wanted} wanted, ` : ""}${node.putIn} put in, ${node.leftover} left over`;
			case "gather":
				return `${name(node)}: ${node.amount}`;
		}
	};
	return {
		nodes: graph.nodes.map(shown).sort(),
		lines: graph.edges
			.map(
				({ from, to, invalid }) =>
					`${end(from)} → ${end(to)}${invalid ? " (invalid)" : ""}`,
			)
			.sort(),
	};
}

describe("the graph of a Flowsheet", () => {
	it("draws each Process as a card of what it draws and makes in all, each Stream as a pill, and each Target as a Stream the player wants", () => {
		const bundle = bundleOf(woodworking, finishedWoodenTools);

		expect(drawingOf(bundle)).toEqual({
			nodes: [
				`card ${pickaxe}: ×1, 3 ${planks} + 2 ${stick} → 1 ${pickaxe}`,
				`card ${sword}: ×1, 2 ${planks} + 1 ${stick} → 1 ${sword}`,
				`card ${stick}: ×1, 2 ${planks} → 4 ${stick}`,
				// 2 Runs, so 2 Oak Logs make 8 Planks.
				`card ${planks}: ×2, 2 ${log} → 8 ${planks}`,
				`gather ${log}: 2`,
				`pill ${planks} 1: 8 put in, 1 left over`,
				`pill ${stick} 1: 4 put in, 1 left over`,
				`target ${pickaxe} 1: 1 wanted, 1 put in, 0 left over`,
				`target ${sword} 1: 1 wanted, 1 put in, 0 left over`,
			].sort(),
			lines: [
				`gather ${log} → card ${planks}[${log}]`,
				`card ${planks}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planks}]`,
				`pill ${planks} 1 → card ${pickaxe}[${planks}]`,
				`pill ${planks} 1 → card ${sword}[${planks}]`,
				`card ${stick}[${stick}] → pill ${stick} 1`,
				`pill ${stick} 1 → card ${pickaxe}[${stick}]`,
				`pill ${stick} 1 → card ${sword}[${stick}]`,
				`card ${pickaxe}[${pickaxe}] → target ${pickaxe} 1`,
				`card ${sword}[${sword}] → target ${sword} 1`,
			].sort(),
		});
	});

	it("draws a Flowsheet with only Targets as their pills, each gathering what it wants", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
		});

		expect(drawingOf(bundle)).toEqual({
			nodes: [
				`gather ${pickaxe}: 1`,
				`gather ${sword}: 1`,
				`target ${pickaxe} 1: 1 wanted, 1 put in, 0 left over`,
				`target ${sword} 1: 1 wanted, 1 put in, 0 left over`,
			].sort(),
			lines: [
				`gather ${pickaxe} → target ${pickaxe} 1`,
				`gather ${sword} → target ${sword} 1`,
			].sort(),
		});
	});

	it("draws a Stream that two Targets want as one pill, wanting both amounts", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([stick, 1], 4), target([stick, 1], 2)],
		});

		expect(drawingOf(bundle).nodes).toEqual([
			`gather ${stick}: 6`,
			`target ${stick} 1: 6 wanted, 6 put in, 0 left over`,
		]);
	});

	it("gathers into a Stream that nothing puts into, beside its pill", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([stick, 1], 4)],
			processes: [fills(makeSticks, [stick, 1], [[planks, 1]])],
		});

		expect(drawingOf(bundle)).toEqual({
			nodes: [
				`card ${stick}: ×1, 2 ${planks} → 4 ${stick}`,
				`gather ${planks}: 2`,
				`pill ${planks} 1: 2 put in, 0 left over`,
				`target ${stick} 1: 4 wanted, 4 put in, 0 left over`,
			].sort(),
			lines: [
				`gather ${planks} → pill ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planks}]`,
				`card ${stick}[${stick}] → target ${stick} 1`,
			].sort(),
		});
	});

	it("gives an Item a Recipe lists twice one row, with both amounts", () => {
		const bundle = bundleOf(
			[
				crafting(
					[
						[planks, 1],
						[planks, 1],
					],
					[[stick, 4]],
				),
			],
			{
				targets: [target([stick, 1], 4)],
				processes: [fills(0, [stick, 1], [[planks, 1]])],
			},
		);

		expect(drawingOf(bundle)).toMatchObject({
			nodes: expect.arrayContaining([
				`card ${stick}: ×1, 2 ${planks} → 4 ${stick}`,
			]),
			lines: expect.arrayContaining([
				`pill ${planks} 1 → card ${stick}[${planks}]`,
			]),
		});
		expect(drawingOf(bundle).lines).toHaveLength(3);
	});

	it("joins each Output's row to the Stream it goes into, and keeps Streams of one Item apart", () => {
		const sawdust = "mekanism:sawdust";
		const bundle = bundleOf(
			[
				{
					machine: "Precision Sawmill",
					ingredients: [{ item: log, amount: 1 }],
					outputs: [
						{ item: planks, amount: 6 },
						{ item: sawdust, amount: 1 },
					],
				},
				crafting([[planks, 2]], [[stick, 4]]),
			],
			{
				targets: [target([planks, 1], 12), target([stick, 1], 4)],
				processes: [
					process(
						0,
						[],
						[
							[planks, 1],
							[sawdust, 1],
						],
					),
					fills(1, [stick, 1], [[planks, 2]]),
				],
			},
		);

		expect(drawingOf(bundle)).toEqual({
			nodes: [
				`card ${planks} + ${sawdust}: ×2, 2 ${log} → 12 ${planks} + 2 ${sawdust}`,
				`card ${stick}: ×1, 2 ${planks} → 4 ${stick}`,
				`gather ${log}: 2`,
				`gather ${planks}: 2`,
				`pill ${planks} 2: 2 put in, 0 left over`,
				`pill ${sawdust} 1: 2 put in, 2 left over`,
				`target ${planks} 1: 12 wanted, 12 put in, 0 left over`,
				`target ${stick} 1: 4 wanted, 4 put in, 0 left over`,
			].sort(),
			lines: [
				`gather ${log} → card ${planks} + ${sawdust}[${log}]`,
				`card ${planks} + ${sawdust}[${planks}] → target ${planks} 1`,
				`card ${planks} + ${sawdust}[${sawdust}] → pill ${sawdust} 1`,
				`gather ${planks} → pill ${planks} 2`,
				`pill ${planks} 2 → card ${stick}[${planks}]`,
				`card ${stick}[${stick}] → target ${stick} 1`,
			].sort(),
		});
	});
});

describe("what a Stream's pill breaks down", () => {
	it("says how much each Process that draws from it takes, naming it by what it makes", () => {
		const bundle = bundleOf(woodworking, finishedWoodenTools);
		const oakPlanks = graphFor(bundle).nodes.find(
			(node) => node.kind === "stream" && node.item === planks,
		);
		if (oakPlanks?.kind !== "stream") throw new Error("No Oak Planks pill");

		expect(
			oakPlanks.draws.map(({ makes, amount }) => `${amount} to ${makes}`),
		).toEqual([`3 to ${pickaxe}`, `2 to ${sword}`, `2 to ${stick}`]);
		expect(`${oakPlanks.made} made, ${oakPlanks.leftover} left over`).toBe(
			"8 made, 1 left over",
		);
	});
});

describe("a connection the Recipe no longer has", () => {
	it("joins a row of its Item, which carries nothing, to the Stream the Process put it into", () => {
		const ladder = "minecraft:ladder";
		const bundle = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);

		const drawing = drawingOf(bundle);
		expect(drawing.nodes).toContain(
			`card ${ladder}: ×0, 0 ${planks} → 0 ${ladder} + 0 ${stick} (invalid)`,
		);
		expect(drawing.lines).toContain(
			`card ${ladder}[${stick}] → pill ${stick} 1 (invalid)`,
		);
	});

	it("joins the Stream it drew from to a row of its Item, which carries nothing", () => {
		const bundle = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makePickaxe,
			crafting([[planks, 3]], [[pickaxe, 1]]),
		);

		const drawing = drawingOf(bundle);
		expect(drawing.nodes).toContain(
			`card ${pickaxe}: ×1, 3 ${planks} + 0 ${stick} (invalid) → 1 ${pickaxe}`,
		);
		expect(drawing.lines).toContain(
			`pill ${stick} 1 → card ${pickaxe}[${stick}] (invalid)`,
		);
		expect(
			drawing.lines.filter((line) => line.endsWith("(invalid)")),
		).toHaveLength(1);
	});
});
