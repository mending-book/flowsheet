import { describe, expect, it } from "vitest";
import { type Bundle, replaceRecipe } from "../bundle";
import { solve } from "../solver/solve";
import {
	bundleOf,
	crafting,
	fills,
	log,
	makePickaxe,
	makeSticks,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	process,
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
 * Each node is named by its kind and the Stream it is of, an Item and its
 * number; a Process by the Streams its Outputs go into; an Input gathered at
 * an Ingredient by its Item and its Process.
 */
function graphOf(bundle: Bundle) {
	const graph = graphFor(bundle);

	const name = (node: GraphNode): string => {
		if (node.kind === "process") {
			return `process ${node.outputs.map(({ item, stream }) => `${item} ${stream}`).join(" + ")}`;
		}
		if ("process" in node) {
			return `input ${node.item} at ${named(`process:${node.process}`)}`;
		}
		return `${node.kind} ${node.item} ${node.stream}`;
	};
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
				return `Recipe ${bundle.recipes.indexOf(node.recipe)}, ${node.result.runs} Runs`;
		}
	};
	return {
		nodes: graph.nodes.map((node) => `${name(node)}: ${amounts(node)}`).sort(),
		connections: graph.edges
			.map(
				({ from, to, invalid }) =>
					`${named(from)} → ${named(to)}${invalid ? " (invalid)" : ""}`,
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

	it("draws what an Ingredient that draws from no Stream gathers as an Input into its Process", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([pickaxe, 1], 1)],
			processes: [fills(makePickaxe, [pickaxe, 1], [[planks, 1]])],
		});

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${planks} 1: 3`,
				`input ${stick} at process ${pickaxe} 1: 2`,
				`stream ${planks} 1: 3 put in, 0 left over`,
				`process ${pickaxe} 1: Recipe 2, 1 Runs`,
				`stream ${pickaxe} 1: 1 put in, 0 left over`,
				`target ${pickaxe} 1: 1`,
			].sort(),
			connections: [
				`input ${planks} 1 → stream ${planks} 1`,
				`input ${stick} at process ${pickaxe} 1 → process ${pickaxe} 1`,
				`stream ${planks} 1 → process ${pickaxe} 1`,
				`process ${pickaxe} 1 → stream ${pickaxe} 1`,
				`stream ${pickaxe} 1 → target ${pickaxe} 1`,
			].sort(),
		});
	});

	it("draws each Stream of an Item apart, connected to what puts into it and what draws from it", () => {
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

	it("connects a Process to each Stream it puts an Output into, and draws each Stream several Processes put into once", () => {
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
					process(
						0,
						[[log, 1]],
						[
							[planks, 1],
							[sawdust, 1],
						],
					),
					fills(1, [sawdust, 1], [[log, 1]]),
				],
			},
		);

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${log} 1: 3`,
				`stream ${log} 1: 3 put in, 0 left over`,
				`process ${planks} 1 + ${sawdust} 1: Recipe 0, 2 Runs`,
				`stream ${planks} 1: 12 put in, 0 left over`,
				`process ${sawdust} 1: Recipe 1, 1 Runs`,
				// 2 from sawing, and 4 from crushing.
				`stream ${sawdust} 1: 6 put in, 0 left over`,
				`target ${planks} 1: 12`,
				`target ${sawdust} 1: 6`,
			].sort(),
			connections: [
				`input ${log} 1 → stream ${log} 1`,
				`stream ${log} 1 → process ${planks} 1 + ${sawdust} 1`,
				`stream ${log} 1 → process ${sawdust} 1`,
				`process ${planks} 1 + ${sawdust} 1 → stream ${planks} 1`,
				`process ${planks} 1 + ${sawdust} 1 → stream ${sawdust} 1`,
				`process ${sawdust} 1 → stream ${sawdust} 1`,
				`stream ${planks} 1 → target ${planks} 1`,
				`stream ${sawdust} 1 → target ${sawdust} 1`,
			].sort(),
		});
	});

	it("draws a Loop, with the Input that its Stream farthest from the Target needs", () => {
		const ingot = "minecraft:iron_ingot";
		const block = "minecraft:iron_block";
		const bundle = bundleOf(
			[
				crafting([[block, 1]], [[ingot, 9]]),
				crafting([[ingot, 9]], [[block, 1]]),
			],
			{
				targets: [target([ingot, 1], 63)],
				processes: [
					fills(0, [ingot, 1], [[block, 1]]),
					fills(1, [block, 1], [[ingot, 1]]),
				],
			},
		);

		expect(graphOf(bundle)).toEqual({
			nodes: [
				`input ${block} 1: 7`,
				`stream ${ingot} 1: 63 put in, 0 left over`,
				`process ${ingot} 1: Recipe 0, 7 Runs`,
				`process ${block} 1: Recipe 1, 0 Runs`,
				`stream ${block} 1: 7 put in, 0 left over`,
				`target ${ingot} 1: 63`,
			].sort(),
			connections: [
				`input ${block} 1 → stream ${block} 1`,
				`stream ${ingot} 1 → target ${ingot} 1`,
				`stream ${ingot} 1 → process ${block} 1`,
				`process ${block} 1 → stream ${block} 1`,
				`stream ${block} 1 → process ${ingot} 1`,
				`process ${ingot} 1 → stream ${ingot} 1`,
			].sort(),
		});
	});
});

describe("a connection the Recipe no longer has", () => {
	/** The connections of the graph of the Bundle's one Flowsheet that are invalid. */
	const invalidConnections = (bundle: Bundle) =>
		graphOf(bundle).connections.filter((connection) =>
			connection.endsWith(" (invalid)"),
		);

	it("shows as invalid while the Recipe lacks the Output, and as it was once the Recipe has it again", () => {
		const ladder = "minecraft:ladder";
		const sticksAndLadder = crafting(
			[[planks, 2]],
			[
				[stick, 4],
				[ladder, 1],
			],
		);
		const withLadder = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makeSticks,
			sticksAndLadder,
		);
		const withoutSticks = replaceRecipe(
			withLadder,
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);
		const sticksBack = replaceRecipe(
			withoutSticks,
			makeSticks,
			sticksAndLadder,
		);

		expect(invalidConnections(withLadder)).toEqual([]);
		expect(invalidConnections(withoutSticks)).toEqual([
			`process ${stick} 1 + ${ladder} 1 → stream ${stick} 1 (invalid)`,
		]);
		expect(sticksBack).toEqual(withLadder);
		expect(invalidConnections(sticksBack)).toEqual([]);
	});

	it("shows as invalid while the Recipe lacks the Ingredient", () => {
		const withoutSticks = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makePickaxe,
			crafting([[planks, 3]], [[pickaxe, 1]]),
		);

		expect(invalidConnections(withoutSticks)).toEqual([
			`stream ${stick} 1 → process ${pickaxe} 1 (invalid)`,
		]);
	});
});
