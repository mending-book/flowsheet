import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { solve } from "../solver/solve";
import {
	bundleOf,
	crafting,
	fills,
	log,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	separateSticks,
	stick,
	sword,
	target,
	woodworking,
} from "../testing/woodworking";
import { flowsheetGraph, type GraphNode } from "./graph";

/** The graph of the Bundle's one Flowsheet. */
function graphFor(bundle: Bundle) {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return flowsheetGraph(bundle, flowsheet, solve(bundle, flowsheet));
}

/**
 * The graph of the Bundle's one Flowsheet, written out as the player reads it.
 * Each node is named by its kind and the Stream it is of: an Item and its
 * number. A connection along which nothing flows is marked "(left out)".
 */
function graphOf(bundle: Bundle) {
	const graph = graphFor(bundle);

	const name = (node: GraphNode) => `${node.kind} ${node.item} ${node.stream}`;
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
			case "process": {
				const recipe = `Recipe ${bundle.recipes.indexOf(node.recipe)}`;
				const { result } = node;
				return result.kind === "runs"
					? `${recipe}, ${result.runs} Runs`
					: `${recipe}, left out: ${result.kind}`;
			}
		}
	};
	return {
		nodes: graph.nodes.map((node) => `${name(node)}: ${amounts(node)}`).sort(),
		connections: graph.edges
			.map(
				({ from, to, leftOut }) =>
					`${named(from)} → ${named(to)}${leftOut ? " (left out)" : ""}`,
			)
			.sort(),
	};
}

describe("the graph of a Flowsheet", () => {
	it("draws every Process, Stream, Input, and Target, connected the way Items flow", () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		const expected = {
			nodes: [
				`input ${log} 1: 2`,
				`stream ${log} 1: 2 put in, 0 left over`,
				`process ${planks} 1: Recipe 0, 2 Runs`,
				`stream ${planks} 1: 8 put in, 3 left over`,
				`process ${stick} 1: Recipe 1, 1 Runs`,
				`stream ${stick} 1: 4 put in, 2 left over`,
				`process ${pickaxe} 1: Recipe 2, 1 Runs`,
				`stream ${pickaxe} 1: 1 put in, 0 left over`,
				`target ${pickaxe} 1: 1`,
			].sort(),
			connections: [
				`input ${log} 1 → stream ${log} 1`,
				`stream ${log} 1 → process ${planks} 1`,
				`process ${planks} 1 → stream ${planks} 1`,
				`stream ${planks} 1 → process ${stick} 1`,
				`stream ${planks} 1 → process ${pickaxe} 1`,
				`process ${stick} 1 → stream ${stick} 1`,
				`stream ${stick} 1 → process ${pickaxe} 1`,
				`process ${pickaxe} 1 → stream ${pickaxe} 1`,
				`stream ${pickaxe} 1 → target ${pickaxe} 1`,
			].sort(),
		};
		expect(graphOf(bundle)).toEqual(expected);
	});

	it("draws each Stream of an Item apart, connected to what fills it and what draws from it", () => {
		const bundle = bundleOf(woodworking, separateSticks);

		const { nodes, connections } = graphOf(bundle);
		expect(nodes).toEqual(
			expect.arrayContaining([
				`process ${stick} 1: Recipe 1, 1 Runs`,
				`process ${stick} 2: Recipe 1, 1 Runs`,
				// The pickaxe draws 2 Sticks, and the sword 1.
				`stream ${stick} 1: 4 put in, 2 left over`,
				`stream ${stick} 2: 4 put in, 3 left over`,
			]),
		);
		expect(connections).toEqual(
			expect.arrayContaining([
				`process ${stick} 1 → stream ${stick} 1`,
				`process ${stick} 2 → stream ${stick} 2`,
				`stream ${stick} 1 → process ${pickaxe} 1`,
				`stream ${stick} 2 → process ${sword} 1`,
				// Both Stick Processes draw from the one Oak Planks Stream.
				`stream ${planks} 1 → process ${stick} 1`,
				`stream ${planks} 1 → process ${stick} 2`,
			]),
		);
		expect(connections).not.toContain(`stream ${stick} 1 → process ${sword} 1`);
	});

	it("draws each Target, even two drawing from one Stream", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([stick, 1], 4), target([stick, 1], 2)],
		});

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${stick} 1: 6`,
				`stream ${stick} 1: 6 put in, 0 left over`,
				`target ${stick} 1: 2`,
				`target ${stick} 1: 4`,
			],
			connections: [
				`input ${stick} 1 → stream ${stick} 1`,
				`stream ${stick} 1 → target ${stick} 1`,
				`stream ${stick} 1 → target ${stick} 1`,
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
				targets: [target([stick, 1], 4)],
				processes: [fills(0, [stick, 1], [[planks, 1]])],
			},
		);

		expect(graphOf(bundle).connections).toEqual(
			[
				`input ${planks} 1 → stream ${planks} 1`,
				`stream ${planks} 1 → process ${stick} 1`,
				`process ${stick} 1 → stream ${stick} 1`,
				`stream ${stick} 1 → target ${stick} 1`,
			].sort(),
		);
	});

	it("connects a Process to each Stream it sends Byproducts into", () => {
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
				{
					machine: "Crusher",
					ingredients: [{ item: log, amount: 1 }],
					outputs: [{ item: sawdust, amount: 4 }],
				},
			],
			{
				targets: [target([planks, 1], 12), target([sawdust, 1], 6)],
				processes: [
					{
						...fills(0, [planks, 1], [[log, 1]]),
						sentByproducts: { [sawdust]: 1 },
					},
					fills(1, [sawdust, 1], [[log, 1]]),
				],
			},
		);

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${log} 1: 3`,
				`stream ${log} 1: 3 put in, 0 left over`,
				`process ${planks} 1: Recipe 0, 2 Runs`,
				`stream ${planks} 1: 12 put in, 0 left over`,
				`process ${sawdust} 1: Recipe 1, 1 Runs`,
				// 2 from sawing, and 4 from crushing.
				`stream ${sawdust} 1: 6 put in, 0 left over`,
				`target ${planks} 1: 12`,
				`target ${sawdust} 1: 6`,
			].sort(),
			connections: [
				`input ${log} 1 → stream ${log} 1`,
				`stream ${log} 1 → process ${planks} 1`,
				`stream ${log} 1 → process ${sawdust} 1`,
				`process ${planks} 1 → stream ${planks} 1`,
				`process ${planks} 1 → stream ${sawdust} 1`,
				`process ${sawdust} 1 → stream ${sawdust} 1`,
				`stream ${planks} 1 → target ${planks} 1`,
				`stream ${sawdust} 1 → target ${sawdust} 1`,
			].sort(),
		});
	});

	it("draws the Processes left out of the results, such as a Loop's, with nothing flowing along their connections", () => {
		const ingot = "minecraft:iron_ingot";
		const block = "minecraft:iron_block";
		const bundle = bundleOf(
			[
				crafting([[block, 1]], [[ingot, 9]]),
				crafting([[ingot, 9]], [[block, 1]]),
			],
			{
				targets: [target([ingot, 1], 64)],
				processes: [
					fills(0, [ingot, 1], [[block, 1]]),
					fills(1, [block, 1], [[ingot, 1]]),
				],
			},
		);

		expect(graphOf(bundle)).toEqual({
			nodes: [
				// The Processes are left out, so an Input covers the Target.
				`input ${ingot} 1: 64`,
				`stream ${ingot} 1: 64 put in, 0 left over`,
				`process ${ingot} 1: Recipe 0, left out: loop`,
				`process ${block} 1: Recipe 1, left out: loop`,
				`stream ${block} 1: 0 put in, 0 left over`,
				`target ${ingot} 1: 64`,
			].sort(),
			connections: [
				`input ${ingot} 1 → stream ${ingot} 1`,
				`stream ${ingot} 1 → target ${ingot} 1`,
				`stream ${ingot} 1 → process ${block} 1 (left out)`,
				`process ${block} 1 → stream ${block} 1 (left out)`,
				`stream ${block} 1 → process ${ingot} 1 (left out)`,
				`process ${ingot} 1 → stream ${ingot} 1 (left out)`,
			].sort(),
		});
	});
});
