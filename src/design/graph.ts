import type { Bundle, Flowsheet, ItemId, Recipe } from "../bundle";
import { Fraction } from "../fraction";
import type { ProcessResult, Solution } from "../solver/solve";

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
			/** Everything put into the Stream. */
			putIn: Fraction;
			/** What is put in beyond what is drawn out. */
			leftover: Fraction;
	  }
	| {
			kind: "process";
			id: string;
			/** The Process's index in the Flowsheet. */
			index: number;
			/** The Item whose Stream the Process fills. */
			item: ItemId;
			recipe: Recipe;
			/** Its Runs, or the problem that leaves it out of the results. */
			result: ProcessResult;
	  }
	| { kind: "target"; id: string; item: ItemId; amount: Fraction };

/** A connection along which Items flow, from one node to another. */
export interface GraphEdge {
	id: string;
	from: string;
	to: string;
	/**
	 * Nothing flows along it, because the Process at one end is left out of the
	 * results.
	 */
	leftOut: boolean;
}

/** A Flowsheet as a graph: what the Design screen draws. */
export interface Graph {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

/**
 * The graph of a solved Flowsheet. Streams and Processes are nodes, and so
 * are Inputs and Targets. Each Input puts its Item into a Stream; each
 * Process draws from the Streams of its Ingredients, and puts into the Stream
 * it fills and those it sends Byproducts into; each Target draws from a
 * Stream.
 *
 * A Process left out of the results is drawn too, with its connections, so a
 * Loop shows as one. Nothing flows along them, and a Stream only they reach
 * carries nothing.
 */
export function flowsheetGraph(
	bundle: Bundle,
	flowsheet: Flowsheet,
	solution: Solution,
): Graph {
	const nodes: GraphNode[] = [];
	/** By ID: a Recipe can list an Ingredient twice, but it is connected once. */
	const edges = new Map<string, GraphEdge>();
	/** The Streams to draw, by Item. */
	const streams = new Map(
		solution.streams.map((stream) => [stream.item, stream]),
	);
	/** The ID of the Stream of `item`, which is then drawn, carrying nothing if the solution has no amounts for it. */
	const streamId = (item: ItemId) => {
		if (!streams.has(item)) {
			streams.set(item, {
				item,
				putIn: Fraction.zero,
				leftover: Fraction.zero,
			});
		}
		return `stream:${item}`;
	};
	const connect = (from: string, to: string, leftOut = false) => {
		const id = `${from}->${to}`;
		edges.set(id, { id, from, to, leftOut });
	};

	for (const { item, amount } of solution.inputs) {
		const id = `input:${item}`;
		nodes.push({ kind: "input", id, item, amount });
		connect(id, streamId(item));
	}
	flowsheet.processes.forEach((process, index) => {
		const recipe = bundle.recipes[process.recipe];
		if (!recipe) throw new Error(`The Bundle has no Recipe ${process.recipe}`);
		const result = solution.processes[index];
		if (!result) throw new Error(`No result for Process ${index}`);
		const id = `process:${index}`;
		nodes.push({
			kind: "process",
			id,
			index,
			item: process.item,
			recipe,
			result,
		});
		const leftOut = result.kind !== "runs";
		for (const { item } of recipe.ingredients) {
			connect(streamId(item), id, leftOut);
		}
		for (const item of [process.item, ...(process.sentByproducts ?? [])]) {
			connect(id, streamId(item), leftOut);
		}
	});
	flowsheet.targets.forEach(({ item, amount }, index) => {
		const id = `target:${index}`;
		nodes.push({ kind: "target", id, item, amount });
		connect(streamId(item), id);
	});
	for (const { item, putIn, leftover } of streams.values()) {
		nodes.push({ kind: "stream", id: streamId(item), item, putIn, leftover });
	}

	return { nodes, edges: [...edges.values()] };
}
