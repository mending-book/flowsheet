import {
	type Bundle,
	drawnStream,
	type Flowsheet,
	type ItemId,
	type Recipe,
	type Stream,
	sentStreams,
	streamKey,
	streamsOf,
} from "../bundle";
import { Fraction } from "../fraction";
import type { ProcessResult, Solution, StreamBalance } from "../solver/solve";

/**
 * A box in the drawing of a Flowsheet, each of a Stream: the Stream itself,
 * the Input that covers it, the Process that fills it, or a Target that
 * draws from it. Its `id` names it among the graph's nodes, and stays the
 * same when only amounts change.
 */
export type GraphNode =
	| {
			kind: "input";
			id: string;
			item: ItemId;
			stream: number;
			amount: Fraction;
	  }
	| {
			kind: "stream";
			id: string;
			item: ItemId;
			stream: number;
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
			/** The Stream the Process fills. */
			item: ItemId;
			stream: number;
			recipe: Recipe;
			/** Its Runs, or the problem that leaves it out of the results. */
			result: ProcessResult;
	  }
	| {
			kind: "target";
			id: string;
			item: ItemId;
			stream: number;
			amount: Fraction;
	  };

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
 * Process draws from the Streams its Ingredients draw from, and puts into the
 * Stream it fills and those it sends Byproducts into; each Target draws from
 * a Stream.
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
	/** The Streams to draw, by `streamKey`. */
	const streams = new Map<string, StreamBalance>(
		solution.streams.map((balance) => [streamKey(balance), balance]),
	);
	/** The ID of `stream`'s node, which is then drawn, carrying nothing if the solution has no amounts for it. */
	const streamId = (stream: Stream) => {
		const key = streamKey(stream);
		if (!streams.has(key)) {
			const { item, stream: number } = stream;
			const zero = Fraction.zero;
			streams.set(key, { item, stream: number, putIn: zero, leftover: zero });
		}
		return `stream:${key}`;
	};
	const connect = (from: string, to: string, leftOut = false) => {
		const id = `${from}->${to}`;
		edges.set(id, { id, from, to, leftOut });
	};

	for (const { item, stream, amount } of solution.inputs) {
		const id = `input:${streamKey({ item, stream })}`;
		nodes.push({ kind: "input", id, item, stream, amount });
		connect(id, streamId({ item, stream }));
	}
	const allStreams = streamsOf(flowsheet, bundle.recipes);
	flowsheet.processes.forEach((process, index) => {
		const recipe = bundle.recipes[process.recipe];
		if (!recipe) throw new Error(`The Bundle has no Recipe ${process.recipe}`);
		const result = solution.processes[index];
		if (!result) throw new Error(`No result for Process ${index}`);
		const id = `process:${index}`;
		const { item, stream } = process;
		nodes.push({ kind: "process", id, index, item, stream, recipe, result });
		const leftOut = result.kind !== "runs";
		for (const { item } of recipe.ingredients) {
			const drawn = drawnStream(process, item, allStreams);
			connect(streamId({ item, stream: drawn }), id, leftOut);
		}
		for (const into of [process, ...sentStreams(process)]) {
			connect(id, streamId(into), leftOut);
		}
	});
	flowsheet.targets.forEach(({ item, stream, amount }, index) => {
		const id = `target:${index}`;
		nodes.push({ kind: "target", id, item, stream, amount });
		connect(streamId({ item, stream }), id);
	});
	for (const { item, stream, putIn, leftover } of streams.values()) {
		const id = streamId({ item, stream });
		nodes.push({ kind: "stream", id, item, stream, putIn, leftover });
	}

	return { nodes, edges: [...edges.values()] };
}
