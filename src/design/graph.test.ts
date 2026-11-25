import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { solve } from "../solver/solve";
import {
	bundleOf,
	crafting,
	log,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	stick,
	woodworking,
} from "../testing/woodworking";
import { flowsheetGraph, type GraphNode } from "./graph";

/** The graph of the Bundle's one Flowsheet. */
function graphFor(bundle: Bundle) {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	const solution = solve(bundle, flowsheet);
	if (!solution.ok) throw new Error("The Flowsheet has no solution");
	return flowsheetGraph(bundle, flowsheet, solution);
}

/** The graph of the Bundle's one Flowsheet, written out as the player reads it. */
function graphOf(bundle: Bundle) {
	const graph = graphFor(bundle);

	const name = (node: GraphNode) => `${node.kind} ${node.item}`;
	const byId = new Map(graph.nodes.map((node) => [node.id, node]));
	const named = (id: string) => {
		const node = byId.get(id);
		if (!node) throw new Error(`No node ${id}`);
		return name(node);
	};
	const amounts = (node: GraphNode) => {
		switch (node.kind) {
			case "input":
			case "target":
				return `${node.amount}`;
			case "stream":
				return `${node.putIn} put in, ${node.leftover} left over`;
			case "process":
				return `Recipe ${bundle.recipes.indexOf(node.recipe)}, ${node.runs} Runs`;
		}
	};
	return {
		nodes: graph.nodes.map((node) => `${name(node)}: ${amounts(node)}`).sort(),
		connections: graph.edges
			.map(({ from, to }) => `${named(from)} → ${named(to)}`)
			.sort(),
	};
}

describe("the graph of a Flowsheet", () => {
	it("draws every Process, Stream, Input, and Target, connected the way Items flow", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		const expected = {
			nodes: [
				`input ${log}: 2`,
				`stream ${log}: 2 put in, 0 left over`,
				`process ${planks}: Recipe 0, 2 Runs`,
				`stream ${planks}: 8 put in, 3 left over`,
				`process ${stick}: Recipe 1, 1 Runs`,
				`stream ${stick}: 4 put in, 2 left over`,
				`process ${pickaxe}: Recipe 2, 1 Runs`,
				`stream ${pickaxe}: 1 put in, 0 left over`,
				`target ${pickaxe}: 1`,
			].sort(),
			connections: [
				`input ${log} → stream ${log}`,
				`stream ${log} → process ${planks}`,
				`process ${planks} → stream ${planks}`,
				`stream ${planks} → process ${stick}`,
				`stream ${planks} → process ${pickaxe}`,
				`process ${stick} → stream ${stick}`,
				`stream ${stick} → process ${pickaxe}`,
				`process ${pickaxe} → stream ${pickaxe}`,
				`stream ${pickaxe} → target ${pickaxe}`,
			].sort(),
		};
		expect(graphOf(bundle)).toEqual(expected);
	});

	it("draws each Target, even two of the same Item drawing from its one Stream", () => {
		const bundle = bundleOf(woodworking, {
			targets: [
				{ item: stick, amount: 4 },
				{ item: stick, amount: 2 },
			],
			processes: [],
		});

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${stick}: 6`,
				`stream ${stick}: 6 put in, 0 left over`,
				`target ${stick}: 2`,
				`target ${stick}: 4`,
			],
			connections: [
				`input ${stick} → stream ${stick}`,
				`stream ${stick} → target ${stick}`,
				`stream ${stick} → target ${stick}`,
			],
		});
		const { nodes } = graphFor(bundle);
		expect(new Set(nodes.map(({ id }) => id)).size).toBe(nodes.length);
	});

	it("connects a Stream to a Process once, even when its Recipe lists that Ingredient twice", () => {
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
				targets: [{ item: stick, amount: 4 }],
				processes: [{ recipe: 0, item: stick }],
			},
		);

		expect(graphOf(bundle).connections).toEqual(
			[
				`input ${planks} → stream ${planks}`,
				`stream ${planks} → process ${stick}`,
				`process ${stick} → stream ${stick}`,
				`stream ${stick} → target ${stick}`,
			].sort(),
		);
	});
});
