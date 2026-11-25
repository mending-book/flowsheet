import type { Bundle, Flowsheet, ItemId, Recipe } from "../bundle";
import { Fraction } from "../solver/fraction";
import type { Solved } from "../solver/solve";

/**
 * A box in the drawing of a Flowsheet. Its `id` names it among the graph's
 * nodes, and stays the same when only amounts change.
 */
export type GraphNode =
	| { kind: "input"; id: string; item: ItemId; amount: Fraction }
	| {
			kind: "stream";
			id: string;
			item: ItemId;
			putIn: Fraction;
			leftover: Fraction;
	  }
	| {
			kind: "process";
			id: string;
			/** The Item whose Stream the Process fills. */
			item: ItemId;
			recipe: Recipe;
			runs: Fraction;
	  }
	| { kind: "target"; id: string; item: ItemId; amount: Fraction };

/** A connection along which Items flow, from one node to another. */
export interface GraphEdge {
	id: string;
	from: string;
	to: string;
}

/** A Flowsheet as a graph: what the Design screen draws. */
export interface Graph {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

/**
 * The graph of a solved Flowsheet. Streams and Processes are nodes, and so
 * are Inputs and Targets. Each Input puts its Item into a Stream, each
 * Process puts its Item into the Stream it fills and draws from the Streams
 * of its Ingredients, and each Target draws from a Stream.
 */
export function flowsheetGraph(
	bundle: Bundle,
	flowsheet: Flowsheet,
	solved: Solved,
): Graph {
	const nodes: GraphNode[] = [];
	/** By ID: a Recipe can list an Ingredient twice, but it is connected once. */
	const edges = new Map<string, GraphEdge>();
	const streamId = (item: ItemId) => `stream:${item}`;
	const connect = (from: string, to: string) => {
		const id = `${from}->${to}`;
		edges.set(id, { id, from, to });
	};

	for (const { item, amount } of solved.inputs) {
		const id = `input:${item}`;
		nodes.push({ kind: "input", id, item, amount });
		connect(id, streamId(item));
	}
	for (const { item, putIn, leftover } of solved.streams) {
		nodes.push({ kind: "stream", id: streamId(item), item, putIn, leftover });
	}
	flowsheet.processes.forEach((process, index) => {
		const recipe = bundle.recipes[process.recipe];
		if (!recipe) throw new Error(`The Bundle has no Recipe ${process.recipe}`);
		const id = `process:${index}`;
		nodes.push({
			kind: "process",
			id,
			item: process.item,
			recipe,
			runs: solved.runs[index] ?? Fraction.zero,
		});
		for (const { item } of recipe.ingredients) connect(streamId(item), id);
		connect(id, streamId(process.item));
	});
	flowsheet.targets.forEach(({ item, amount }, index) => {
		const id = `target:${index}`;
		nodes.push({ kind: "target", id, item, amount: Fraction.of(amount) });
		connect(streamId(item), id);
	});

	return { nodes, edges: [...edges.values()] };
}
