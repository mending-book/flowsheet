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
 * A connection along which nothing flows is marked "(left out)".
 */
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
			targets: [target(stick, 4), target(stick, 2)],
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
				targets: [target(stick, 4)],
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
				targets: [target(planks, 12), target(sawdust, 6)],
				processes: [
					{ recipe: 0, item: planks, sentByproducts: [sawdust] },
					{ recipe: 1, item: sawdust },
				],
			},
		);

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${log}: 3`,
				`stream ${log}: 3 put in, 0 left over`,
				`process ${planks}: Recipe 0, 2 Runs`,
				`stream ${planks}: 12 put in, 0 left over`,
				`process ${sawdust}: Recipe 1, 1 Runs`,
				// 2 from sawing, and 4 from crushing.
				`stream ${sawdust}: 6 put in, 0 left over`,
				`target ${planks}: 12`,
				`target ${sawdust}: 6`,
			].sort(),
			connections: [
				`input ${log} → stream ${log}`,
				`stream ${log} → process ${planks}`,
				`stream ${log} → process ${sawdust}`,
				`process ${planks} → stream ${planks}`,
				`process ${planks} → stream ${sawdust}`,
				`process ${sawdust} → stream ${sawdust}`,
				`stream ${planks} → target ${planks}`,
				`stream ${sawdust} → target ${sawdust}`,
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
				targets: [target(ingot, 64)],
				processes: [
					{ recipe: 0, item: ingot },
					{ recipe: 1, item: block },
				],
			},
		);

		expect(graphOf(bundle)).toEqual({
			nodes: [
				// The Processes are left out, so an Input covers the Target.
				`input ${ingot}: 64`,
				`stream ${ingot}: 64 put in, 0 left over`,
				`process ${ingot}: Recipe 0, left out: loop`,
				`process ${block}: Recipe 1, left out: loop`,
				`stream ${block}: 0 put in, 0 left over`,
				`target ${ingot}: 64`,
			].sort(),
			connections: [
				`input ${ingot} → stream ${ingot}`,
				`stream ${ingot} → target ${ingot}`,
				`stream ${ingot} → process ${block} (left out)`,
				`process ${block} → stream ${block} (left out)`,
				`stream ${block} → process ${ingot} (left out)`,
				`process ${ingot} → stream ${ingot} (left out)`,
			].sort(),
		});
	});
});
