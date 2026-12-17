import { describe, expect, it } from "vitest";
import {
	type Bundle,
	changeConnections,
	changeFlowsheet,
	disconnect,
	expandItem,
	type Flowsheet,
	fixProcess,
	gatherIngredient,
	type ItemId,
	type ItemOrTag,
	isAtIngredient,
	type MakingPlace,
	remakeIngredient,
	removeItemFromTag,
	removeProcess,
	replaceRecipe,
	type Tag,
	type TagId,
} from "../bundle";
import { Fraction } from "../fraction";
import { solve } from "../solver/solve";
import {
	anyPlanks,
	bundleOf,
	crafting,
	type DrawTuple,
	fills,
	finishedWoodenTools,
	log,
	makePickaxe,
	makePlanks,
	makeSticks,
	makeSword,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	planksFromOak,
	planksTag,
	process,
	separateSticks,
	spruceLog,
	sprucePlanks,
	stick,
	sticksFromAny,
	sticksFromBoth,
	sword,
	target,
	woodworking,
} from "../testing/woodworking";
import {
	type Drop,
	dropAt,
	dropOn,
	flowsheetGraph,
	type Graph,
	type GraphNode,
	gatherPort,
	nodeAfterEdit,
	type Port,
	pillPorts,
	portsTaking,
	type Row,
	whatMakes,
} from "./graph";

/** The graph of the Bundle's one Flowsheet. */
function graphFor(bundle: Bundle) {
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	return flowsheetGraph(bundle, flowsheet, solve(bundle, flowsheet));
}

/** The ID of the Item or Tag `of` is of. */
function idOf(of: ItemOrTag): string {
	return "tag" in of ? of.tag : of.item;
}

/**
 * A node as the player reads it: a Process card named by the Items it makes,
 * a Stream pill by its Item and number, and a GATHER tag by its Item or Tag.
 */
function nameOf(node: GraphNode): string {
	switch (node.kind) {
		case "process":
			return `card ${node.outputs
				.filter(({ invalid }) => !invalid)
				.map(idOf)
				.join(" + ")}`;
		case "stream":
			return `${node.wanted ? "target" : "pill"} ${node.item} ${node.stream}`;
		case "gather":
			return `gather ${idOf(node)}`;
		case "leftover":
			return `leftover ${node.item}`;
	}
}

/** The node of `graph` with the ID `id`. */
function nodeAt(graph: Graph, id: string): GraphNode {
	const node = graph.nodes.find((node) => node.id === id);
	if (!node) throw new Error(`No node ${id}`);
	return node;
}

/** The node of `graph` that `name` names, as by `nameOf`. */
function nodeNamed(graph: Graph, name: string): GraphNode {
	const node = graph.nodes.find((node) => nameOf(node) === name);
	if (!node) throw new Error(`No node ${name}`);
	return node;
}

/** The end of a line at `port`, as the player reads it: a row of a card names its Item in brackets. */
function endAt(graph: Graph, { node, port }: Port): string {
	const at = nodeAt(graph, node);
	if (at.kind !== "process") return nameOf(at);
	const row = [...at.ingredients, ...at.outputs].find(
		(row) => row.port === port,
	);
	if (!row) throw new Error(`No row for port ${port} of ${node}`);
	return `${nameOf(at)}[${idOf(row)}]`;
}

/**
 * The graph of the Bundle's one Flowsheet, written out as the player reads
 * it, its nodes named as by `nameOf` and the ends of its lines as by `endAt`.
 */
function drawingOf(bundle: Bundle) {
	const graph = graphFor(bundle);
	const name = nameOf;
	const end = (port: Port) => endAt(graph, port);
	const rows = (rows: Row[]) =>
		rows
			.map(
				(row) => `${row.amount} ${idOf(row)}${row.invalid ? " (invalid)" : ""}`,
			)
			.join(" + ");
	const shown = (node: GraphNode) => {
		switch (node.kind) {
			case "process":
				return `${name(node)}: ×${node.runs}, ${rows(node.ingredients)} → ${rows(node.outputs)}`;
			case "stream":
				return `${name(node)}: ${node.wanted ? `${node.wanted} wanted, ` : ""}${node.putIn} put in, ${node.leftover} left over`;
			case "gather":
			case "leftover":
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

const sawdust = "mekanism:sawdust";
/** Precision Sawmill: 1 Oak Log → 6 Oak Planks, 1 Sawdust. */
const sawmill = {
	machine: "Precision Sawmill",
	ingredients: [{ item: log, amount: 1 }],
	outputs: [
		{ item: planks, amount: 6 },
		{ item: sawdust, amount: 1 },
	],
};

const sapling = "minecraft:oak_sapling";
/** A tree farm, which grows a Sapling into 4 Logs and 2 Saplings. */
const treeFarm = crafting(
	[[sapling, 1]],
	[
		[log, 4],
		[sapling, 2],
	],
);
/** 4 Oak Logs from a tree farm whose Saplings are gathered and left over. */
const farm = bundleOf([treeFarm], {
	targets: [target([log, 1], 4)],
	processes: [fills(0, [log, 1], [])],
});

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
		const bundle = bundleOf([sawmill, crafting([[planks, 2]], [[stick, 4]])], {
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
		});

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

const [wheat, flour, seeds] = [
	"minecraft:wheat",
	"create:wheat_flour",
	"minecraft:wheat_seeds",
];
/** Millstone: 1 Wheat → 1 Wheat Flour, 1 Wheat Seeds (25%). */
const millstone = {
	machine: "Millstone",
	ingredients: [{ item: wheat, amount: 1 }],
	outputs: [
		{ item: flour, amount: 1 },
		{ item: seeds, amount: 1, chance: 25 },
	],
};

describe("a Leftover tag", () => {
	it("hangs beside each Output that goes into no Stream, with all it makes", () => {
		// The Target's GATHER clicked, and the Millstone picked.
		const milled = expandItem(
			bundleOf([millstone], { targets: [target([flour, 1], 4)] }),
			0,
			{ item: flour, stream: 1 },
			0,
			{},
		);

		expect(drawingOf(milled)).toEqual({
			nodes: [
				`card ${flour} + ${seeds}: ×4, 4 ${wheat} → 4 ${flour} + 1 ${seeds}`,
				`gather ${wheat}: 4`,
				`leftover ${seeds}: 1`,
				`target ${flour} 1: 4 wanted, 4 put in, 0 left over`,
			].sort(),
			lines: [
				`gather ${wheat} → card ${flour} + ${seeds}[${wheat}]`,
				`card ${flour} + ${seeds}[${flour}] → target ${flour} 1`,
				`card ${flour} + ${seeds}[${seeds}] → leftover ${seeds}`,
			].sort(),
		});
	});

	it("shows even when nothing is left over, as a Process that leads to no Target runs 0 times", () => {
		const idle = bundleOf([millstone], {
			targets: [target([flour, 1], 4)],
			processes: [fills(0, [flour, 1], []), process(0, [], [])],
		});

		expect(drawingOf(idle).nodes).toEqual(
			expect.arrayContaining([
				`card ${flour} + ${seeds}: ×0, 0 ${wheat} → 0 ${flour} + 0 ${seeds}`,
				`leftover ${flour}: 0`,
				`leftover ${seeds}: 0`,
			]),
		);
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

describe("a GATHER tag", () => {
	it("knows where its Input enters: into a Stream, or at an Ingredient that draws from none", () => {
		const bundle = bundleOf(woodworking, {
			targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
			processes: [fills(makePickaxe, [pickaxe, 1], [])],
		});

		const places = graphFor(bundle).nodes.flatMap((node) =>
			node.kind === "gather" ? [node.at] : [],
		);

		expect(places).toHaveLength(3);
		expect(places).toEqual(
			expect.arrayContaining([
				{ item: sword, stream: 1 },
				{ process: 0, item: planks },
				{ process: 0, item: stick },
			]),
		);
	});
});

describe("a line the player can remove", () => {
	/** The lines of `graph` the player can remove, each with the connection it removes. */
	const removable = (graph: Graph) =>
		graph.edges
			.flatMap(({ from, to, connection }) =>
				connection
					? [
							`${endAt(graph, from)} → ${endAt(graph, to)}: ${connection.way} ${connection.process} ${connection.item} ${connection.stream}`,
						]
					: [],
			)
			.sort();

	it("is any line between a card and a Stream, one an Ingredient draws along or an Output goes along, as a GATHER tag's line is no connection", () => {
		const graph = graphFor(bundleOf(woodworking, finishedWoodenTools));

		expect(removable(graph)).toEqual(
			[
				`pill ${planks} 1 → card ${pickaxe}[${planks}]: draws 0 ${planks} 1`,
				`pill ${planks} 1 → card ${sword}[${planks}]: draws 1 ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planks}]: draws 2 ${planks} 1`,
				`pill ${stick} 1 → card ${pickaxe}[${stick}]: draws 0 ${stick} 1`,
				`pill ${stick} 1 → card ${sword}[${stick}]: draws 1 ${stick} 1`,
				`card ${pickaxe}[${pickaxe}] → target ${pickaxe} 1: puts 0 ${pickaxe} 1`,
				`card ${sword}[${sword}] → target ${sword} 1: puts 1 ${sword} 1`,
				`card ${stick}[${stick}] → pill ${stick} 1: puts 2 ${stick} 1`,
				`card ${planks}[${planks}] → pill ${planks} 1: puts 3 ${planks} 1`,
			].sort(),
		);
	});

	it("isn't one to a Leftover tag, which is no connection", () => {
		const graph = graphFor(
			bundleOf([millstone], {
				targets: [target([flour, 1], 4)],
				processes: [fills(0, [flour, 1], [])],
			}),
		);

		expect(removable(graph)).toEqual([
			`card ${flour} + ${seeds}[${flour}] → target ${flour} 1: puts 0 ${flour} 1`,
		]);
	});

	it("is also one into a Stream that carries nothing, as the Recipe no longer has its Output", () => {
		const ladder = "minecraft:ladder";
		const bundle = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);

		expect(removable(graphFor(bundle))).toContain(
			`card ${ladder}[${stick}] → pill ${stick} 1: puts 1 ${stick} 1`,
		);
	});
});

/** The port of the row of the Item or Tag with the ID `id` on the card of the Process at `index`: its Ingredient's or its Output's. */
function rowOf(
	graph: Graph,
	index: number,
	side: "ingredients" | "outputs",
	id: ItemId | TagId,
): Port {
	const card = graph.nodes.find(
		(node) => node.kind === "process" && node.index === index,
	);
	if (card?.kind !== "process") throw new Error(`No card ${index}`);
	const row = card[side].find((row) => idOf(row) === id);
	if (!row) throw new Error(`No row ${id} on card ${index}`);
	return { node: card.id, port: row.port };
}

/** The ID of the pill of the Stream of `item` numbered `stream`. */
function pillOf(graph: Graph, item: ItemId, stream: number): string {
	const pill = graph.nodes.find(
		(node) =>
			node.kind === "stream" && node.item === item && node.stream === stream,
	);
	if (!pill) throw new Error(`No pill ${item} ${stream}`);
	return pill.id;
}

/**
 * Where a line dragged from `from` can be dropped in `graph`, which lights
 * up: each end that takes it, as `endAt` reads it, with the side of a pill it
 * would join.
 */
function takers(graph: Graph, from: Port): string[] {
	return graph.nodes
		.flatMap((node) =>
			portsTaking(graph, from, node.id).map((port) => {
				const end = endAt(graph, { node: node.id, port });
				return node.kind === "stream" ? `${end} (${port})` : end;
			}),
		)
		.sort();
}

describe("dragging a line", () => {
	/** The walk-through after making the pickaxe's Sticks: the sword still gathers its Stick. */
	const sticksMade = bundleOf(woodworking, {
		targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
		processes: [
			fills(makePickaxe, [pickaxe, 1], [[stick, 1]]),
			fills(makeSword, [sword, 1], []),
			fills(makeSticks, [stick, 1], []),
		],
	});

	it("from a Stream's right dot lights up only the Ingredients of its Item that don't draw from it yet, which then draw from it too", () => {
		const graph = graphFor(sticksMade);
		const from = { node: pillOf(graph, stick, 1), port: pillPorts.out };

		expect(takers(graph, from)).toEqual([`card ${sword}[${stick}]`]);

		const drop = dropOn(
			graph,
			from,
			rowOf(graph, 1, "ingredients", stick).node,
		);
		if (!drop) throw new Error("The sword doesn't take the line");
		const drawing = drawingOf(changeFlowsheet(sticksMade, 0, drop.change));
		expect(drawing.lines).toContain(
			`pill ${stick} 1 → card ${sword}[${stick}]`,
		);
		expect(drawing.nodes).toContain(`pill ${stick} 1: 4 put in, 1 left over`);
		expect(drawing.lines).not.toContain(
			`gather ${stick} → card ${sword}[${stick}]`,
		);
	});

	it("from a Stream's left dot lights up only the cards with an Output of its Item that doesn't go into it, which then goes into it instead", () => {
		const bundle = bundleOf(woodworking, separateSticks);
		const graph = graphFor(bundle);
		const from = { node: pillOf(graph, stick, 1), port: pillPorts.in };

		expect(takers(graph, from)).toEqual([`card ${stick}[${stick}]`]);

		const drop = dropOn(graph, from, rowOf(graph, 3, "outputs", stick).node);
		if (!drop) throw new Error("The second Stick card doesn't take the line");
		expect(drop.port).toBe(rowOf(graph, 3, "outputs", stick).port);
		const [flowsheet] = changeFlowsheet(bundle, 0, drop.change).flowsheets;
		expect(flowsheet?.puts).toContainEqual({
			process: 3,
			item: stick,
			stream: 1,
		});
		expect(flowsheet?.puts).not.toContainEqual({
			process: 3,
			item: stick,
			stream: 2,
		});
	});

	it("from an Output lights up the other Streams and Targets of its Item, as well as cards, and the Output then goes into the pill it is dropped on", () => {
		const bundle = bundleOf(woodworking, {
			...separateSticks,
			targets: [...(separateSticks.targets ?? []), target([stick, 3], 2)],
		});
		const graph = graphFor(bundle);
		const from = rowOf(graph, 3, "outputs", stick);

		expect(takers(graph, from)).toEqual([
			`card ${pickaxe}[${stick}]`,
			`pill ${stick} 1 (in)`,
			`target ${stick} 3 (in)`,
		]);

		const drop = dropOn(graph, from, pillOf(graph, stick, 3));
		if (!drop) throw new Error("Stick 3 doesn't take the line");
		const [flowsheet] = changeFlowsheet(bundle, 0, drop.change).flowsheets;
		expect(flowsheet?.puts).toContainEqual({
			process: 3,
			item: stick,
			stream: 3,
		});
		expect(flowsheet?.puts).not.toContainEqual({
			process: 3,
			item: stick,
			stream: 2,
		});
	});

	it("from an Ingredient lights up the Streams of its Item it doesn't draw from, as well as cards, and then draws from the pill it is dropped on too", () => {
		const bundle = bundleOf(woodworking, separateSticks);
		const graph = graphFor(bundle);
		const from = rowOf(graph, 1, "ingredients", stick);

		expect(takers(graph, from)).toEqual([
			`card ${stick}[${stick}]`,
			`pill ${stick} 1 (out)`,
		]);

		const drop = dropOn(graph, from, pillOf(graph, stick, 1));
		if (!drop) throw new Error("Stick 1 doesn't take the line");
		const drawing = drawingOf(changeFlowsheet(bundle, 0, drop.change));
		expect(drawing.lines).toEqual(
			expect.arrayContaining([
				`pill ${stick} 1 → card ${sword}[${stick}]`,
				`pill ${stick} 2 → card ${sword}[${stick}]`,
			]),
		);
	});

	it("from an Output lights up the cards with an Ingredient of its Item that doesn't draw from the Output's Stream, which then draws from it too", () => {
		const graph = graphFor(sticksMade);
		const from = rowOf(graph, 2, "outputs", stick);
		const swordSticks = rowOf(graph, 1, "ingredients", stick);

		expect(takers(graph, from)).toEqual([`card ${sword}[${stick}]`]);

		const drop = dropOn(graph, from, swordSticks.node);
		if (!drop) throw new Error("The sword doesn't take the line");
		expect(drop.port).toBe(swordSticks.port);
		const drawing = drawingOf(changeFlowsheet(sticksMade, 0, drop.change));
		expect(drawing.lines).toContain(
			`pill ${stick} 1 → card ${sword}[${stick}]`,
		);
		expect(drawing.lines).not.toContain(
			`gather ${stick} → card ${sword}[${stick}]`,
		);
		expect(
			drawing.nodes.filter(
				(node) => /^(pill|gather) /.test(node) && node.includes(stick),
			),
		).toEqual([`pill ${stick} 1: 4 put in, 1 left over`]);
	});

	it("from an Ingredient onto a card whose Output of its Item is left over adds a new Stream between them, which the Output goes into and the Ingredient draws from", () => {
		// The sword gathers its Stick, and a Stick card fixed at 1 Run leaves all 4 over.
		const leftOver = changeFlowsheet(
			bundleOf(woodworking, {
				targets: [target([sword, 1], 1)],
				processes: [
					fills(makeSword, [sword, 1], []),
					process(makeSticks, [], []),
				],
			}),
			0,
			(flowsheet) =>
				fixProcess(flowsheet, 1, { runs: Fraction.of(1) }, woodworking),
		);
		expect(drawingOf(leftOver).nodes).toEqual(
			expect.arrayContaining([`leftover ${stick}: 4`, `gather ${stick}: 1`]),
		);
		const graph = graphFor(leftOver);
		const from = rowOf(graph, 0, "ingredients", stick);
		const stickOutput = rowOf(graph, 1, "outputs", stick);

		expect(takers(graph, from)).toEqual([`card ${stick}[${stick}]`]);

		const drop = dropOn(graph, from, stickOutput.node);
		if (!drop) throw new Error("The Stick card doesn't take the line");
		expect(drop.port).toBe(stickOutput.port);
		const drawing = drawingOf(changeFlowsheet(leftOver, 0, drop.change));
		expect(drawing.lines).toEqual(
			expect.arrayContaining([
				`card ${stick}[${stick}] → pill ${stick} 1`,
				`pill ${stick} 1 → card ${sword}[${stick}]`,
			]),
		);
		expect(
			drawing.nodes.filter(
				(node) => /^(pill|gather|leftover) /.test(node) && node.includes(stick),
			),
		).toEqual([`pill ${stick} 1: 4 put in, 3 left over`]);
	});

	it("from an Output onto its own card's Ingredient of its Item, or the other way round, makes a Loop", () => {
		const card = `card ${log} + ${sapling}`;
		const graph = graphFor(farm);
		const from = rowOf(graph, 0, "outputs", sapling);

		expect(takers(graph, from)).toEqual([`${card}[${sapling}]`]);

		const drop = dropOn(graph, from, from.node);
		if (!drop) throw new Error("The farm's card doesn't take the line");
		const drawing = drawingOf(changeFlowsheet(farm, 0, drop.change));
		expect(drawing.lines).toEqual(
			expect.arrayContaining([
				`${card}[${sapling}] → pill ${sapling} 1`,
				`pill ${sapling} 1 → ${card}[${sapling}]`,
			]),
		);
		expect(drawing.nodes).toContain(`pill ${sapling} 1: 2 put in, 1 left over`);

		const back = rowOf(graph, 0, "ingredients", sapling);
		expect(takers(graph, back)).toEqual([`${card}[${sapling}]`]);
		const backDrop = dropOn(graph, back, back.node);
		if (!backDrop)
			throw new Error("The farm's card doesn't take the line back");
		expect(drawingOf(changeFlowsheet(farm, 0, backDrop.change))).toEqual(
			drawing,
		);
	});

	it("let go on the card it starts from connects only at the port it would join there, and anywhere else on that card does nothing", () => {
		const graph = graphFor(farm);
		const from = rowOf(graph, 0, "outputs", sapling);
		const ingredient = rowOf(graph, 0, "ingredients", sapling);

		expect(dropAt(graph, from, { node: from.node, port: null })).toBeNull();
		expect(
			dropAt(graph, from, { node: from.node, port: ingredient.port })?.port,
		).toBe(ingredient.port);
	});

	it("let go anywhere on another card that takes the line connects", () => {
		const graph = graphFor(sticksMade);
		const from = rowOf(graph, 2, "outputs", stick);
		const swordSticks = rowOf(graph, 1, "ingredients", stick);

		expect(
			dropAt(graph, from, { node: swordSticks.node, port: null })?.port,
		).toBe(swordSticks.port);
	});

	it("from an Output lights up no card whose row of its Item the Recipe no longer has", () => {
		const bundle = replaceRecipe(
			bundleOf(woodworking, separateSticks),
			makeSword,
			crafting([[planks, 2]], [[sword, 1]]),
		);
		const graph = graphFor(bundle);

		expect(drawingOf(bundle).lines).toContain(
			`pill ${stick} 2 → card ${sword}[${stick}] (invalid)`,
		);
		// Only Stick 2's pill, which the Output could go into instead.
		expect(takers(graph, rowOf(graph, 2, "outputs", stick))).toEqual([
			`pill ${stick} 2 (in)`,
		]);
	});

	it("from either dot of a Stream's pill lights up no row the Recipe no longer has", () => {
		const ladder = "minecraft:ladder";
		const bundle = replaceRecipe(
			replaceRecipe(
				bundleOf(woodworking, {
					...pickaxeFlowsheet,
					targets: [target([pickaxe, 1], 1), target([stick, 2], 1)],
				}),
				makeSticks,
				crafting([[planks, 2]], [[ladder, 1]]),
			),
			makePickaxe,
			crafting([[planks, 3]], [[pickaxe, 1]]),
		);
		const graph = graphFor(bundle);
		const pill = pillOf(graph, stick, 2);

		expect(drawingOf(bundle).lines).toEqual(
			expect.arrayContaining([
				`card ${ladder}[${stick}] → pill ${stick} 1 (invalid)`,
				`pill ${stick} 1 → card ${pickaxe}[${stick}] (invalid)`,
			]),
		);
		expect(takers(graph, { node: pill, port: pillPorts.in })).toEqual([]);
		expect(takers(graph, { node: pill, port: pillPorts.out })).toEqual([]);
	});

	it("from a GATHER tag lights up nothing", () => {
		const graph = graphFor(sticksMade);
		const tag = graph.nodes.find((node) => node.kind === "gather");
		if (!tag) throw new Error("No GATHER tag");

		expect(takers(graph, { node: tag.id, port: gatherPort })).toEqual([]);
	});

	it("from an Output whose line was removed puts it back into the Stream it is dropped on, which its Leftover tag left", () => {
		const sawn = bundleOf([sawmill], {
			targets: [target([planks, 1], 6), target([sawdust, 1], 1)],
			processes: [
				process(
					0,
					[],
					[
						[planks, 1],
						[sawdust, 1],
					],
				),
			],
		});
		const card = `card ${planks} + ${sawdust}`;
		const graph = graphFor(sawn);
		const row = rowOf(graph, 0, "outputs", sawdust);
		const line = graph.edges.find(
			({ from }) => from.node === row.node && from.port === row.port,
		);
		if (!line?.connection) throw new Error("The line can't be removed");
		const { way, ...connection } = line.connection;

		const removed = changeFlowsheet(
			sawn,
			0,
			(flowsheet) =>
				changeConnections(flowsheet, (flowsheet) =>
					disconnect(flowsheet, way, connection),
				).flowsheet,
		);

		const drawing = drawingOf(removed);
		expect(drawing.nodes).toEqual(
			expect.arrayContaining([
				`leftover ${sawdust}: 1`,
				`gather ${sawdust}: 1`,
				`target ${sawdust} 1: 1 wanted, 1 put in, 0 left over`,
			]),
		);
		expect(drawing.lines).toContain(
			`${card}[${sawdust}] → leftover ${sawdust}`,
		);

		const removedGraph = graphFor(removed);
		const from = rowOf(removedGraph, 0, "outputs", sawdust);
		expect(takers(removedGraph, from)).toEqual([`target ${sawdust} 1 (in)`]);
		const drop = dropOn(removedGraph, from, pillOf(removedGraph, sawdust, 1));
		if (!drop) throw new Error("Sawdust 1 doesn't take the line");
		expect(drawingOf(changeFlowsheet(removed, 0, drop.change))).toEqual(
			drawingOf(sawn),
		);
	});
});

describe("dragging a line to or from an Ingredient that is a Tag", () => {
	/** `bundle` after `drop`, as the player reads its lines between cards and pills. */
	const linesAfter = (bundle: Bundle, drop: Drop | null) => {
		if (!drop) throw new Error("Nothing there takes the line");
		return drawingOf(changeFlowsheet(bundle, 0, drop.change)).lines.filter(
			(line) => !line.startsWith("gather "),
		);
	};

	/** 8 Sticks from any Planks, gathered, beside wanted Oak Planks, Spruce Planks, and Oak Logs. */
	const sticksGathered = bundleOf(
		anyPlanks,
		{
			targets: [
				target([stick, 1], 8),
				target([planks, 1], 1),
				target([sprucePlanks, 1], 1),
				target([log, 1], 1),
			],
			processes: [fills(sticksFromAny, [stick, 1], [])],
		},
		[planksTag],
	);

	it("from the right dot of a pill of any of the Tag's Items makes the Tag draw from it too", () => {
		const graph = graphFor(sticksGathered);
		const spruce = {
			node: pillOf(graph, sprucePlanks, 1),
			port: pillPorts.out,
		};

		expect(takers(graph, spruce)).toEqual([`card ${stick}[${planksTag.id}]`]);
		expect(
			takers(graph, { node: pillOf(graph, log, 1), port: pillPorts.out }),
		).toEqual([]);

		const card = rowOf(graph, 0, "ingredients", planksTag.id).node;
		expect(linesAfter(sticksGathered, dropOn(graph, spruce, card))).toEqual([
			`card ${stick}[${stick}] → target ${stick} 1`,
			`target ${sprucePlanks} 1 → card ${stick}[${planksTag.id}]`,
		]);
	});

	it("from the Tag's row onto a pill of any of its Items makes it draw from that one too", () => {
		const graph = graphFor(sticksGathered);
		const row = rowOf(graph, 0, "ingredients", planksTag.id);

		expect(takers(graph, row)).toEqual([
			`target ${planks} 1 (out)`,
			`target ${sprucePlanks} 1 (out)`,
		]);

		const oak = dropOn(graph, row, pillOf(graph, planks, 1));
		expect(linesAfter(sticksGathered, oak)).toContain(
			`target ${planks} 1 → card ${stick}[${planksTag.id}]`,
		);
	});

	const sawmill = "create:sawmill";
	/**
	 * 8 Sticks from any Planks, gathered, beside a Process whose Recipe has an
	 * Output of each Planks, Spruce first, and one of no Planks, all left over.
	 */
	const bothSawn = bundleOf(
		[
			...anyPlanks,
			{
				machine: sawmill,
				ingredients: [{ item: log, amount: 1 }],
				outputs: [
					{ item: log, amount: 1 },
					{ item: sprucePlanks, amount: 4 },
					{ item: planks, amount: 4 },
				],
			},
		],
		{
			targets: [target([stick, 1], 8)],
			processes: [
				fills(sticksFromAny, [stick, 1], []),
				process(anyPlanks.length, [], []),
			],
		},
		[planksTag],
	);
	const sawn = `card ${log} + ${sprucePlanks} + ${planks}`;

	it("from the Tag's row onto a card with several of its Items as Outputs joins the first, or the one whose dot it is dropped on", () => {
		const graph = graphFor(bothSawn);
		const row = rowOf(graph, 0, "ingredients", planksTag.id);
		const oak = rowOf(graph, 1, "outputs", planks);

		expect(takers(graph, row)).toEqual([
			`${sawn}[${planks}]`,
			`${sawn}[${sprucePlanks}]`,
		]);
		expect(linesAfter(bothSawn, dropOn(graph, row, oak.node))).toEqual([
			`${sawn}[${log}] → leftover ${log}`,
			`${sawn}[${planks}] → leftover ${planks}`,
			`${sawn}[${sprucePlanks}] → pill ${sprucePlanks} 1`,
			`card ${stick}[${stick}] → target ${stick} 1`,
			`pill ${sprucePlanks} 1 → card ${stick}[${planksTag.id}]`,
		]);
		expect(dropAt(graph, row, { node: oak.node, port: null })?.port).toBe(
			rowOf(graph, 1, "outputs", sprucePlanks).port,
		);

		const onDot = dropAt(graph, row, oak);
		expect(linesAfter(bothSawn, onDot)).toEqual(
			expect.arrayContaining([
				`${sawn}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planksTag.id}]`,
			]),
		);
		// A dot that can't take the line is anywhere else on the card.
		expect(dropAt(graph, row, rowOf(graph, 1, "outputs", log))?.port).toBe(
			rowOf(graph, 1, "outputs", sprucePlanks).port,
		);
	});

	it("from an Output of any of the Tag's Items makes the Tag draw from the Stream it goes into, or from a new one", () => {
		const graph = graphFor(bothSawn);
		const row = rowOf(graph, 0, "ingredients", planksTag.id);
		const spruce = rowOf(graph, 1, "outputs", sprucePlanks);

		expect(takers(graph, spruce)).toEqual([`card ${stick}[${planksTag.id}]`]);
		expect(takers(graph, rowOf(graph, 1, "outputs", log))).toEqual([
			`${sawn}[${log}]`,
		]);

		const joined = changeFlowsheet(
			bothSawn,
			0,
			dropOn(graph, spruce, row.node)?.change ?? ((same) => same),
		);
		expect(drawingOf(joined).lines).toEqual(
			expect.arrayContaining([
				`${sawn}[${sprucePlanks}] → pill ${sprucePlanks} 1`,
				`pill ${sprucePlanks} 1 → card ${stick}[${planksTag.id}]`,
			]),
		);
		expect(dropOn(graphFor(joined), spruce, row.node)).toBeNull();
	});

	it("takes none of an Item that has left the Tag, and none at all once the Tag is empty", () => {
		const without = removeItemFromTag(
			sticksGathered,
			planksTag.id,
			sprucePlanks,
		);
		const empty = removeItemFromTag(without, planksTag.id, planks);
		/** What takes a line from the Tag's row, and from the right dot of each Planks' pill. */
		const taking = (bundle: Bundle) => {
			const graph = graphFor(bundle);
			const dotOf = (item: ItemId) => ({
				node: pillOf(graph, item, 1),
				port: pillPorts.out,
			});
			return [
				rowOf(graph, 0, "ingredients", planksTag.id),
				dotOf(planks),
				dotOf(sprucePlanks),
			].map((from) => takers(graph, from));
		};

		expect(taking(without)).toEqual([
			[`target ${planks} 1 (out)`],
			[`card ${stick}[${planksTag.id}]`],
			[],
		]);
		expect(taking(empty)).toEqual([[], [], []]);
	});

	const burnable: Tag = { ...planksTag, id: "#burnable", items: [log, planks] };
	const crate = "quark:crate";
	/** A Crate from any Planks, Oak Planks, and anything burnable, with those Planks made from Logs. */
	const crates = (draws: DrawTuple[]) =>
		bundleOf(
			[
				{
					machine: "Crafting Table",
					ingredients: [
						{ tag: planksTag.id, amount: 2 },
						{ item: planks, amount: 1 },
						{ tag: burnable.id, amount: 1 },
					],
					outputs: [{ item: crate, amount: 1 }],
				},
				crafting([[log, 1]], [[planks, 4]]),
			],
			{
				targets: [target([crate, 1], 1)],
				processes: [fills(0, [crate, 1], draws), process(1, [], [[planks, 1]])],
			},
			[planksTag, burnable],
		);
	const own: DrawTuple = [planks, 1];
	const anyPlank: DrawTuple = [planks, 1, planksTag.id];
	const anyBurnable: DrawTuple = [planks, 1, burnable.id];
	/** Where a line of Oak Planks starts: the right dot of their pill, or the Output that goes into it. */
	const oakPlanksFrom: [string, (graph: Graph) => Port][] = [
		[
			"a pill",
			(graph) => ({ node: pillOf(graph, planks, 1), port: pillPorts.out }),
		],
		["an Output", (graph) => rowOf(graph, 1, "outputs", planks)],
	];

	it.each(oakPlanksFrom)(
		"from %s onto a card with several rows that take it joins the Item's own row first, then the first Tag's that doesn't draw from its Stream yet",
		(_, from) => {
			/** The row a line let go on the Crate's card joins, while the card draws `draws`. */
			const joins = (draws: DrawTuple[]) => {
				const graph = graphFor(crates(draws));
				const { node } = rowOf(graph, 0, "ingredients", planks);
				const drop = dropAt(graph, from(graph), { node, port: null });
				return drop && endAt(graph, { node, port: drop.port });
			};

			expect(joins([])).toBe(`card ${crate}[${planks}]`);
			expect(joins([own])).toBe(`card ${crate}[${planksTag.id}]`);
			expect(joins([anyPlank])).toBe(`card ${crate}[${planks}]`);
			expect(joins([own, anyPlank])).toBe(`card ${crate}[${burnable.id}]`);
			expect(joins([own, anyPlank, anyBurnable])).toBeNull();
		},
	);

	it.each(oakPlanksFrom)(
		"from %s onto the dot of one of several rows that take it joins that row, and onto the dot of one joined already, the row it would join anywhere else on the card",
		(_, from) => {
			const bundle = crates([anyPlank]);
			const graph = graphFor(bundle);
			const row = rowOf(graph, 0, "ingredients", burnable.id);

			expect(portsTaking(graph, from(graph), row.node)).toEqual([
				rowOf(graph, 0, "ingredients", planks).port,
				row.port,
			]);

			const drop = dropAt(graph, from(graph), row);
			expect(
				linesAfter(bundle, drop).filter((line) => line.startsWith("pill ")),
			).toEqual([
				`pill ${planks} 1 → card ${crate}[${burnable.id}]`,
				`pill ${planks} 1 → card ${crate}[${planksTag.id}]`,
			]);
			const joined = rowOf(graph, 0, "ingredients", planksTag.id);
			expect(dropAt(graph, from(graph), joined)?.port).toBe(
				rowOf(graph, 0, "ingredients", planks).port,
			);
		},
	);
});

describe("editing the wooden tools in the graph", () => {
	/** `bundle` with the Input at the GATHER tag `at` made with the Recipe at `recipe`, as picking it from the tag's popover does. */
	const make = (bundle: Bundle, at: MakingPlace, recipe: number) =>
		isAtIngredient(at)
			? remakeIngredient(bundle, 0, at, recipe)
			: expandItem(bundle, 0, at, recipe, {});
	/** `bundle` after a line dragged from the port `from` is dropped on the node `to`. */
	const drag = (
		bundle: Bundle,
		from: (graph: Graph) => Port,
		to: (graph: Graph) => string,
	) => {
		const graph = graphFor(bundle);
		const drop = dropOn(graph, from(graph), to(graph));
		if (!drop) throw new Error("The line can't be dropped there");
		return changeFlowsheet(
			bundle,
			0,
			(flowsheet) => changeConnections(flowsheet, drop.change).flowsheet,
		);
	};
	/** The right dot of the pill of `item`'s first Stream, where lines to Ingredients start. */
	const rightDotOf = (item: ItemId) => (graph: Graph) => ({
		node: pillOf(graph, item, 1),
		port: pillPorts.out,
	});
	/** The card of the Process at `index`. */
	const cardOf = (index: number) => (graph: Graph) =>
		rowOf(graph, index, "ingredients", planks).node;
	/** The dot of the Ingredient of `item` on the card of the Process at `index`. */
	const ingredientDotOf = (index: number, item: ItemId) => (graph: Graph) =>
		rowOf(graph, index, "ingredients", item);
	/** The pill of `item`'s first Stream. */
	const firstPillOf = (item: ItemId) => (graph: Graph) =>
		pillOf(graph, item, 1);
	const finished = bundleOf(woodworking, finishedWoodenTools);

	it("builds the finished Flowsheet from Targets only, with clicks on GATHER, Recipe picks, and drags from either end", () => {
		const targets = bundleOf(woodworking, {
			targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
		});
		const tools = make(
			make(targets, { item: pickaxe, stream: 1 }, makePickaxe),
			{ item: sword, stream: 1 },
			makeSword,
		);
		const pickaxeSticks = make(tools, { process: 0, item: stick }, makeSticks);
		const swordSticks = drag(
			pickaxeSticks,
			ingredientDotOf(1, stick),
			firstPillOf(stick),
		);
		const planksMade = make(
			swordSticks,
			{ process: 0, item: planks },
			makePlanks,
		);
		const done = drag(
			drag(planksMade, rightDotOf(planks), cardOf(1)),
			rightDotOf(planks),
			cardOf(2),
		);

		expect(drawingOf(tools).nodes).toEqual(
			[
				`card ${pickaxe}: ×1, 3 ${planks} + 2 ${stick} → 1 ${pickaxe}`,
				`card ${sword}: ×1, 2 ${planks} + 1 ${stick} → 1 ${sword}`,
				`gather ${planks}: 3`,
				`gather ${stick}: 2`,
				`gather ${planks}: 2`,
				`gather ${stick}: 1`,
				`target ${pickaxe} 1: 1 wanted, 1 put in, 0 left over`,
				`target ${sword} 1: 1 wanted, 1 put in, 0 left over`,
			].sort(),
		);
		expect(drawingOf(pickaxeSticks).nodes).toEqual(
			expect.arrayContaining([
				`pill ${stick} 1: 4 put in, 2 left over`,
				`gather ${stick}: 1`,
			]),
		);
		expect(drawingOf(swordSticks).nodes).toContain(
			`pill ${stick} 1: 4 put in, 1 left over`,
		);
		expect(drawingOf(done)).toEqual(drawingOf(finished));
	});

	it("makes 8 Sticks from any Planks: its gathered Planks from Oak Planks, and then from a pill of Spruce Planks dragged onto its card too", () => {
		const sticks = make(
			bundleOf(
				anyPlanks,
				{ targets: [target([stick, 1], 8), target([sprucePlanks, 1], 1)] },
				[planksTag],
			),
			{ item: stick, stream: 1 },
			sticksFromAny,
		);
		// Its Planks draw from the Spruce Planks as it is added, so they are gathered first.
		const gathered = changeFlowsheet(sticks, 0, (flowsheet) =>
			gatherIngredient(sticks.tags, flowsheet, {
				process: 0,
				tag: planksTag.id,
			}),
		);
		const fromOak = make(
			gathered,
			{ process: 0, item: planks, tag: planksTag.id },
			planksFromOak,
		);
		const fromBoth = drag(
			fromOak,
			rightDotOf(sprucePlanks),
			(graph) => rowOf(graph, 0, "ingredients", planksTag.id).node,
		);

		const card = `card ${stick}[${planksTag.id}]`;
		expect(drawingOf(gathered).nodes).toContain(`gather ${planksTag.id}: 4`);
		expect(drawingOf(fromOak)).toMatchObject({
			nodes: expect.arrayContaining([
				`pill ${planks} 1: 4 put in, 0 left over`,
			]),
			lines: expect.arrayContaining([
				`card ${planks}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → ${card}`,
			]),
		});
		expect(drawingOf(fromBoth).lines).toEqual(
			expect.arrayContaining([
				`pill ${planks} 1 → ${card}`,
				`target ${sprucePlanks} 1 → ${card}`,
			]),
		);
	});

	it("gathers the sword's 2 Oak Planks at its row once their line is removed, and connects it again when the Oak Planks pill's right dot is dragged back", () => {
		const graph = graphFor(finished);
		const line = graph.edges.find(
			({ from, to }) =>
				from.node === pillOf(graph, planks, 1) &&
				to.node === rowOf(graph, 1, "ingredients", planks).node,
		);
		if (!line?.connection) throw new Error("The line can't be removed");
		const { way, ...connection } = line.connection;
		const removed = changeFlowsheet(
			finished,
			0,
			(flowsheet) =>
				changeConnections(flowsheet, (flowsheet) =>
					disconnect(flowsheet, way, connection),
				).flowsheet,
		);

		const drawing = drawingOf(removed);
		expect(drawing.nodes).toEqual(
			expect.arrayContaining([
				`gather ${planks}: 2`,
				`pill ${planks} 1: 8 put in, 3 left over`,
			]),
		);
		expect(drawing.lines).toContain(
			`gather ${planks} → card ${sword}[${planks}]`,
		);
		expect(drawingOf(drag(removed, rightDotOf(planks), cardOf(1)))).toEqual(
			drawingOf(finished),
		);
	});

	it("keeps the Oak Planks pill gathering all 7 once its Process is removed", () => {
		const removed = changeFlowsheet(finished, 0, (flowsheet) =>
			removeProcess(flowsheet, 3),
		);

		expect(drawingOf(removed)).toMatchObject({
			nodes: expect.arrayContaining([
				`gather ${planks}: 7`,
				`pill ${planks} 1: 7 put in, 0 left over`,
			]),
			lines: expect.arrayContaining([`gather ${planks} → pill ${planks} 1`]),
		});
	});

	it("gathers the missing 3 into the Oak Planks pill once its Process is fixed at 1 Run", () => {
		const fixed = changeFlowsheet(finished, 0, (flowsheet) =>
			fixProcess(flowsheet, 3, { runs: Fraction.of(1) }, finished.recipes),
		);

		expect(drawingOf(fixed)).toMatchObject({
			nodes: expect.arrayContaining([
				`card ${planks}: ×1, 1 ${log} → 4 ${planks}`,
				`gather ${planks}: 3`,
				`pill ${planks} 1: 7 put in, 0 left over`,
			]),
			lines: expect.arrayContaining([`gather ${planks} → pill ${planks} 1`]),
		});
	});
});

/**
 * What lights up with the node of the Bundle's one Flowsheet that `node`
 * names, as by `nameOf`: its nodes named as by `nameOf`, and its lines as in
 * `drawingOf`.
 */
function litWith(bundle: Bundle, node: string) {
	const graph = graphFor(bundle);
	const { nodes, edges } = whatMakes(graph, nodeNamed(graph, node).id);
	return {
		nodes: graph.nodes
			.filter(({ id }) => nodes.has(id))
			.map(nameOf)
			.sort(),
		lines: graph.edges
			.filter(({ id }) => edges.has(id))
			.map(({ from, to }) => `${endAt(graph, from)} → ${endAt(graph, to)}`)
			.sort(),
	};
}

describe("what makes a node, which lights up with it", () => {
	const finished = bundleOf(woodworking, finishedWoodenTools);

	it("is, for the Stick pill, the Processes that put into it, the Streams they draw from, and so on back to what is gathered", () => {
		expect(litWith(finished, `pill ${stick} 1`)).toEqual({
			nodes: [
				`card ${planks}`,
				`card ${stick}`,
				`gather ${log}`,
				`pill ${planks} 1`,
				`pill ${stick} 1`,
			].sort(),
			lines: [
				`gather ${log} → card ${planks}[${log}]`,
				`card ${planks}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planks}]`,
				`card ${stick}[${stick}] → pill ${stick} 1`,
			].sort(),
		});
	});

	it("is, for the Wooden Pickaxe card, what its Ingredients draw from and what makes that, but not its own Target or the Sword side", () => {
		expect(litWith(finished, `card ${pickaxe}`)).toEqual({
			nodes: [
				`card ${pickaxe}`,
				`card ${planks}`,
				`card ${stick}`,
				`gather ${log}`,
				`pill ${planks} 1`,
				`pill ${stick} 1`,
			].sort(),
			lines: [
				`gather ${log} → card ${planks}[${log}]`,
				`card ${planks}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planks}]`,
				`card ${stick}[${stick}] → pill ${stick} 1`,
				`pill ${planks} 1 → card ${pickaxe}[${planks}]`,
				`pill ${stick} 1 → card ${pickaxe}[${stick}]`,
			].sort(),
		});
	});

	it("is, for the Wooden Pickaxe Target, all that makes the Wooden Pickaxe card and the card itself, leaving only the Sword side out", () => {
		expect(litWith(finished, `target ${pickaxe} 1`)).toEqual({
			nodes: [
				`card ${pickaxe}`,
				`card ${planks}`,
				`card ${stick}`,
				`gather ${log}`,
				`pill ${planks} 1`,
				`pill ${stick} 1`,
				`target ${pickaxe} 1`,
			].sort(),
			lines: [
				`gather ${log} → card ${planks}[${log}]`,
				`card ${planks}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → card ${stick}[${planks}]`,
				`card ${stick}[${stick}] → pill ${stick} 1`,
				`pill ${planks} 1 → card ${pickaxe}[${planks}]`,
				`pill ${stick} 1 → card ${pickaxe}[${stick}]`,
				`card ${pickaxe}[${pickaxe}] → target ${pickaxe} 1`,
			].sort(),
		});
	});

	it("takes in the Leftover tags of the Outputs of the Processes it reaches, with their lines", () => {
		// The Target's GATHER clicked, and the Millstone picked.
		const milled = expandItem(
			bundleOf([millstone], { targets: [target([flour, 1], 4)] }),
			0,
			{ item: flour, stream: 1 },
			0,
			{},
		);

		expect(litWith(milled, `target ${flour} 1`)).toEqual({
			nodes: [
				`card ${flour} + ${seeds}`,
				`gather ${wheat}`,
				`leftover ${seeds}`,
				`target ${flour} 1`,
			].sort(),
			lines: [
				`gather ${wheat} → card ${flour} + ${seeds}[${wheat}]`,
				`card ${flour} + ${seeds}[${flour}] → target ${flour} 1`,
				`card ${flour} + ${seeds}[${seeds}] → leftover ${seeds}`,
			].sort(),
		});
	});

	it("leaves out a line the Recipe no longer has, which carries nothing into the card", () => {
		// The Wooden Pickaxe no longer takes Sticks.
		const bundle = replaceRecipe(
			bundleOf(woodworking, pickaxeFlowsheet),
			makePickaxe,
			crafting([[planks, 3]], [[pickaxe, 1]]),
		);

		expect(litWith(bundle, `card ${pickaxe}`)).toEqual({
			nodes: [
				`card ${pickaxe}`,
				`card ${planks}`,
				`gather ${log}`,
				`pill ${log} 1`,
				`pill ${planks} 1`,
			].sort(),
			lines: [
				`gather ${log} → pill ${log} 1`,
				`pill ${log} 1 → card ${planks}[${log}]`,
				`card ${planks}[${planks}] → pill ${planks} 1`,
				`pill ${planks} 1 → card ${pickaxe}[${planks}]`,
			].sort(),
		});
	});

	it("stops at the nodes already reached when it goes round a Loop", () => {
		const [ingot, block] = ["minecraft:iron_ingot", "minecraft:iron_block"];
		// Iron Ingots made from Iron Blocks made from those Iron Ingots.
		const bundle = bundleOf(
			[
				crafting([[ingot, 9]], [[block, 1]]),
				crafting([[block, 1]], [[ingot, 9]]),
			],
			{
				targets: [target([ingot, 1], 9)],
				processes: [
					fills(1, [ingot, 1], [[block, 1]]),
					fills(0, [block, 1], [[ingot, 1]]),
				],
			},
		);

		expect(litWith(bundle, `card ${block}`)).toEqual({
			nodes: [
				`card ${block}`,
				`card ${ingot}`,
				`gather ${block}`,
				`pill ${block} 1`,
				`target ${ingot} 1`,
			].sort(),
			lines: [
				`target ${ingot} 1 → card ${block}[${ingot}]`,
				`card ${ingot}[${ingot}] → target ${ingot} 1`,
				`pill ${block} 1 → card ${ingot}[${block}]`,
				`card ${block}[${block}] → pill ${block} 1`,
				`gather ${block} → pill ${block} 1`,
			].sort(),
		});
	});
});

/**
 * What the node of the one Flowsheet of `before` that `node` names, as by
 * `nameOf`, is in the graph of that Flowsheet once `edit` changes it: named
 * as by `nameOf`, or null when it is gone.
 */
function nodeAfter(
	before: Bundle,
	node: string,
	edit: (flowsheet: Flowsheet) => Flowsheet,
): string | null {
	const [flowsheet] = before.flowsheets;
	if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
	const start = nodeNamed(graphFor(before), node);
	const edited = edit(flowsheet);
	const id = nodeAfterEdit(start.id, flowsheet, edited);
	const after = graphFor({ ...before, flowsheets: [edited] });
	const found = after.nodes.find((at) => at.id === id);
	return found ? nameOf(found) : null;
}

describe("a node once its Flowsheet is edited", () => {
	const finished = bundleOf(woodworking, finishedWoodenTools);

	it("is still the Oak Planks card when a Process before it is removed", () => {
		expect(
			// The Wooden Sword's Process, the second.
			nodeAfter(finished, `card ${planks}`, (flowsheet) =>
				removeProcess(flowsheet, 1),
			),
		).toBe(`card ${planks}`);
	});

	it("is still the Oak Planks card when its Process is fixed", () => {
		expect(
			nodeAfter(finished, `card ${planks}`, (flowsheet) =>
				fixProcess(flowsheet, 3, { runs: Fraction.of(1) }, finished.recipes),
			),
		).toBe(`card ${planks}`);
	});

	it("is gone once its Process is removed", () => {
		expect(
			nodeAfter(finished, `card ${sword}`, (flowsheet) =>
				removeProcess(flowsheet, 1),
			),
		).toBeNull();
	});

	it("is still the Stick pill when the Processes around it change", () => {
		expect(
			nodeAfter(finished, `pill ${stick} 1`, (flowsheet) =>
				removeProcess(flowsheet, 1),
			),
		).toBe(`pill ${stick} 1`);
	});
});

describe("a card with an Ingredient that is a Tag", () => {
	it("has one row for the Tag, gathered as the Tag", () => {
		const bundle = bundleOf(
			anyPlanks,
			{
				targets: [target([stick, 1], 8)],
				processes: [fills(sticksFromAny, [stick, 1], [])],
			},
			[planksTag],
		);

		expect(drawingOf(bundle)).toEqual({
			nodes: [
				`card ${stick}: ×2, 4 ${planksTag.id} → 8 ${stick}`,
				`gather ${planksTag.id}: 4`,
				`target ${stick} 1: 8 wanted, 8 put in, 0 left over`,
			],
			lines: [
				`card ${stick}[${stick}] → target ${stick} 1`,
				`gather ${planksTag.id} → card ${stick}[${planksTag.id}]`,
			],
		});
	});

	it("is joined at that row by the lines of every Item it draws, and a line whose Item has left the Tag is invalid", () => {
		const bundle = removeItemFromTag(
			bundleOf(anyPlanks, sticksFromBoth, [planksTag]),
			planksTag.id,
			sprucePlanks,
		);

		const { nodes, lines } = drawingOf(bundle);

		expect(nodes).toContain(
			`card ${stick}: ×4, 8 ${planksTag.id} → 16 ${stick}`,
		);
		expect(lines).toEqual([
			`card ${planks}[${planks}] → pill ${planks} 1`,
			`card ${sprucePlanks}[${sprucePlanks}] → pill ${sprucePlanks} 1`,
			`card ${stick}[${stick}] → target ${stick} 1`,
			`gather ${log} → card ${planks}[${log}]`,
			`gather ${spruceLog} → card ${sprucePlanks}[${spruceLog}]`,
			`pill ${planks} 1 → card ${stick}[${planksTag.id}]`,
			`pill ${sprucePlanks} 1 → card ${stick}[${planksTag.id}] (invalid)`,
		]);
	});

	it("keeps a row of the Tag, carrying nothing, for the lines left once the Recipe uses an Item instead", () => {
		const bundle = replaceRecipe(
			bundleOf(anyPlanks, sticksFromBoth, [planksTag]),
			sticksFromAny,
			crafting([[planks, 2]], [[stick, 4]]),
		);

		const { nodes, lines } = drawingOf(bundle);

		expect(nodes).toContain(
			`card ${stick}: ×4, 8 ${planks} + 0 ${planksTag.id} (invalid) → 16 ${stick}`,
		);
		expect(lines.filter((line) => line.startsWith("pill "))).toEqual([
			`pill ${planks} 1 → card ${stick}[${planksTag.id}] (invalid)`,
			`pill ${planks} 1 → card ${stick}[${planks}]`,
			`pill ${sprucePlanks} 1 → card ${stick}[${planksTag.id}] (invalid)`,
		]);
	});
});
