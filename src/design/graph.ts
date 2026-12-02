import {
	type Bundle,
	type Connection,
	carries,
	type Flowsheet,
	type ItemId,
	ingredientItems,
	outputItems,
	type Stream,
	streamKey,
	type Way,
} from "../bundle";
import { Fraction } from "../fraction";
import {
	madePerRun,
	type Solution,
	type StreamBalance,
	usedPerRun,
} from "../solver/solve";

/**
 * Where a line attaches: the port named `port` of the node with the ID
 * `node`. A card has a port for each of its rows; a pill one on each side.
 */
export interface Port {
	node: string;
	port: string;
}

/**
 * A row of a Process card: one of its Ingredients or Outputs, and how much of
 * it the Process draws or makes in all its Runs (in rate mode, per the rate
 * unit).
 */
export interface Row {
	item: ItemId;
	amount: Fraction;
	/** Its port's ID among the card's ports. */
	port: string;
	/**
	 * Whether the row is there only for a connection to an Item the Recipe no
	 * longer has. It carries nothing.
	 */
	invalid: boolean;
}

/** What a Process draws from a Stream. */
export interface Draw {
	/** The Process's index in the Flowsheet. */
	process: number;
	/** The Items its Recipe makes, which name it. */
	makes: ItemId[];
	amount: Fraction;
}

/**
 * A box in the drawing of a Flowsheet. Its `id` names it among the graph's
 * nodes, and stays the same when only amounts change.
 */
export type GraphNode =
	| {
			/** A Process, drawn as a card. */
			kind: "process";
			id: string;
			/** The Process's index in the Flowsheet. */
			index: number;
			machine: string;
			runs: Fraction;
			/** On the card's left, each with a port on its left edge. */
			ingredients: Row[];
			/** On the card's right, each with a port on its right edge. */
			outputs: Row[];
	  }
	| ({
			/** A Stream, drawn as a pill: green when it is a Target. */
			kind: "stream";
			id: string;
			/**
			 * How much of its Item the Targets want out of the Stream, or null when
			 * it isn't a Target.
			 */
			wanted: Fraction | null;
			/** Each Process that draws from the Stream, and how much. */
			draws: Draw[];
	  } & StreamBalance)
	| {
			/**
			 * What the player gathers, drawn as a GATHER tag beside the Ingredient or
			 * the Stream it goes into. It is no node of the Flowsheet (ADR-0010),
			 * but takes up room like one.
			 */
			kind: "gather";
			id: string;
			item: ItemId;
			amount: Fraction;
	  };

/**
 * A line along which an Item flows, from a port of one node to a port of
 * another. An invalid one connects a Process to an Item its Recipe no longer
 * has, and carries nothing.
 */
export interface GraphEdge {
	id: string;
	from: Port;
	to: Port;
	item: ItemId;
	invalid: boolean;
}

/** A Flowsheet as a graph: what the workspace draws. */
export interface Graph {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

/** The ports of every pill: where what goes into the Stream attaches, and what is drawn out of it. */
export const pillPorts = { in: "in", out: "out" } as const;

/** The port of a GATHER tag. */
export const gatherPort = "out";

/** The ID of the port of the row of `item` on the side `way` of a Process card. */
function rowPort(way: Way, item: ItemId): string {
	return `${way === "draws" ? "in" : "out"}:${item}`;
}

/**
 * The graph of a solved Flowsheet: a card for each Process, with a row for
 * each Ingredient and Output; a pill for each Stream, green for a Target; and
 * a GATHER tag for each Input, beside the Ingredient or the Stream it goes
 * into. Lines join each Output's row to the Stream it goes into, and each
 * Stream to the rows of the Ingredients that draw from it. Amounts are the
 * Flowsheet's: totals, or rates in rate mode.
 */
export function flowsheetGraph(
	bundle: Bundle,
	flowsheet: Flowsheet,
	solution: Solution,
): Graph {
	/** By ID. */
	const edges = new Map<string, GraphEdge>();
	const connect = (from: Port, to: Port, item: ItemId, invalid = false) => {
		const id = `${from.node}/${from.port}->${to.node}/${to.port}`;
		edges.set(id, { id, from, to, item, invalid });
	};
	/** The Streams to draw, by `streamKey`. */
	const streams = new Map<string, StreamBalance>(
		solution.streams.map((balance) => [streamKey(balance), balance]),
	);
	/** The ID of `stream`'s pill, which is then drawn, carrying nothing if the solution has no amounts for it. */
	const streamId = (stream: Stream) => {
		const key = streamKey(stream);
		if (!streams.has(key)) {
			const zero = Fraction.zero;
			streams.set(key, {
				item: stream.item,
				stream: stream.stream,
				made: zero,
				putIn: zero,
				leftover: zero,
			});
		}
		return `stream:${key}`;
	};

	const recipes = flowsheet.processes.map(({ recipe }) => {
		const used = bundle.recipes[recipe];
		if (!used) throw new Error(`The Bundle has no Recipe ${recipe}`);
		return used;
	});
	const recipeOf = (process: number) => {
		const recipe = recipes[process];
		if (!recipe) throw new Error(`No Process ${process}`);
		return recipe;
	};

	const cards = flowsheet.processes.map((_, index): GraphNode => {
		const recipe = recipeOf(index);
		const result = solution.processes[index];
		if (!result) throw new Error(`No result for Process ${index}`);
		const { runs } = result;
		const id = `process:${index}`;
		const rows = (
			way: Way,
			items: ItemId[],
			perRun: (item: ItemId) => Fraction,
		) => {
			const connected = flowsheet[way]
				.filter((connection) => connection.process === index)
				.map(({ item }) => item);
			/** Items connected that the Recipe no longer has. */
			const lost = [...new Set(connected)].filter(
				(item) => !carries(recipe, way, item),
			);
			return [
				...items.map((item) => ({
					item,
					amount: runs.times(perRun(item)),
					port: rowPort(way, item),
					invalid: false,
				})),
				...lost.map((item) => ({
					item,
					amount: Fraction.zero,
					port: rowPort(way, item),
					invalid: true,
				})),
			];
		};
		return {
			kind: "process",
			id,
			index,
			machine: recipe.machine,
			runs,
			ingredients: rows("draws", ingredientItems(recipe), (item) =>
				usedPerRun(recipe, item),
			),
			outputs: rows("puts", outputItems(recipe), (item) =>
				madePerRun(recipe, item),
			),
		};
	});

	const card = (process: number, way: Way, item: ItemId): Port => ({
		node: `process:${process}`,
		port: rowPort(way, item),
	});
	const pill = (stream: Stream, port: string): Port => ({
		node: streamId(stream),
		port,
	});
	const isInvalid = ({ process, item }: Connection, way: Way) =>
		!carries(recipeOf(process), way, item);
	for (const put of flowsheet.puts) {
		connect(
			card(put.process, "puts", put.item),
			pill(put, pillPorts.in),
			put.item,
			isInvalid(put, "puts"),
		);
	}
	for (const draw of flowsheet.draws) {
		connect(
			pill(draw, pillPorts.out),
			card(draw.process, "draws", draw.item),
			draw.item,
			isInvalid(draw, "draws"),
		);
	}

	const tags: GraphNode[] = [];
	const gather = (item: ItemId, amount: Fraction, into: Port) => {
		const id = `gather:${into.node}/${into.port}`;
		tags.push({ kind: "gather", id, item, amount });
		connect({ node: id, port: gatherPort }, into, item);
	};
	for (const { item, stream, amount } of solution.inputs) {
		gather(item, amount, pill({ item, stream }, pillPorts.in));
	}
	for (const { process, item, amount } of solution.gathered) {
		gather(item, amount, card(process, "draws", item));
	}

	/** What the Targets want out of each Stream, by `streamKey`. */
	const wanted = new Map<string, Fraction>();
	for (const target of flowsheet.targets) {
		const key = streamKey(target);
		wanted.set(key, (wanted.get(key) ?? Fraction.zero).plus(target.amount));
		// Its pill is drawn even if the solution has no amounts for its Stream.
		streamId(target);
	}
	const pills = [...streams.values()].map((balance): GraphNode => {
		const key = streamKey(balance);
		return {
			kind: "stream",
			id: streamId(balance),
			...balance,
			wanted: wanted.get(key) ?? null,
			draws: solution.draws
				.filter((draw) => streamKey(draw) === key)
				.map(({ process, amount }) => ({
					process,
					makes: outputItems(recipeOf(process)),
					amount,
				})),
		};
	});

	return { nodes: [...cards, ...pills, ...tags], edges: [...edges.values()] };
}
