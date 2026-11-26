import {
	type Bundle,
	carries,
	type Flowsheet,
	type ItemId,
	outputStreams,
	type Recipe,
	type Stream,
	streamKey,
} from "../bundle";
import { Fraction } from "../fraction";
import type { ProcessResult, Solution, StreamBalance } from "../solver/solve";

/**
 * A box in the drawing of a Flowsheet: a Stream, the Input into a Stream, a
 * Process, or a Target that takes from a Stream. Its `id` names it among the
 * graph's nodes, and stays the same when only amounts change.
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
			/** What the Processes put into the Stream. */
			made: Fraction;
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
			recipe: Recipe;
			/** The Streams its Outputs go into. */
			outputs: Stream[];
			result: ProcessResult;
	  }
	| {
			kind: "target";
			id: string;
			/** The Target's index in the Flowsheet. */
			index: number;
			item: ItemId;
			stream: number;
			amount: Fraction;
	  };

/**
 * A connection along which Items flow, from one node to another. An invalid
 * one connects a Process to an Item its Recipe no longer has, and carries
 * nothing.
 */
export interface GraphEdge {
	id: string;
	from: string;
	to: string;
	invalid: boolean;
}

/** A Flowsheet as a graph: what the Design screen draws. */
export interface Graph {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

/**
 * The graph of a solved Flowsheet: its Streams, Processes, and connections,
 * and the Inputs and Targets. Each Input puts its Item into a Stream; each
 * Process draws from the Streams its draws connect it to and puts into those
 * its puts connect it to; each Target takes from a Stream.
 */
export function flowsheetGraph(
	bundle: Bundle,
	flowsheet: Flowsheet,
	solution: Solution,
): Graph {
	const nodes: GraphNode[] = [];
	/** By ID. */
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
			streams.set(key, {
				item,
				stream: number,
				made: zero,
				putIn: zero,
				leftover: zero,
			});
		}
		return `stream:${key}`;
	};
	const connect = (from: string, to: string, invalid = false) => {
		const id = `${from}->${to}`;
		edges.set(id, { id, from, to, invalid });
	};

	for (const { item, stream, amount } of solution.inputs) {
		const id = `input:${streamKey({ item, stream })}`;
		nodes.push({ kind: "input", id, item, stream, amount });
		connect(id, streamId({ item, stream }));
	}
	flowsheet.processes.forEach((process, index) => {
		const recipe = bundle.recipes[process.recipe];
		if (!recipe) throw new Error(`The Bundle has no Recipe ${process.recipe}`);
		const result = solution.processes[index];
		if (!result) throw new Error(`No result for Process ${index}`);
		const id = `process:${index}`;
		const outputs = outputStreams(flowsheet, index);
		nodes.push({ kind: "process", id, index, recipe, outputs, result });
		for (const draw of flowsheet.draws) {
			if (draw.process !== index) continue;
			connect(streamId(draw), id, !carries(recipe, "draws", draw.item));
		}
		for (const into of outputs) {
			connect(id, streamId(into), !carries(recipe, "puts", into.item));
		}
	});
	flowsheet.targets.forEach(({ item, stream, amount }, index) => {
		const id = `target:${index}`;
		nodes.push({ kind: "target", id, index, item, stream, amount });
		connect(streamId({ item, stream }), id);
	});
	for (const { item, stream, made, putIn, leftover } of streams.values()) {
		const id = streamId({ item, stream });
		nodes.push({ kind: "stream", id, item, stream, made, putIn, leftover });
	}

	return { nodes, edges: [...edges.values()] };
}
