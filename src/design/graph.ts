import {
	addDraw,
	type Bundle,
	carries,
	connectThroughStream,
	type Draw as DrawConnection,
	type Flowsheet,
	type FlowsheetChange,
	type InputPlace,
	type ItemId,
	type ItemOrTag,
	ingredientsOf,
	isSame,
	itemOrTag,
	outputItems,
	type ProcessOutput,
	type Stream,
	setOutputStream,
	streamKey,
	uniqueItemsOrTags,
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
 * A row of a Process card: one of its Ingredients, of an Item or a Tag, or
 * Outputs, and how much of it the Process draws or makes in all its Runs (in
 * rate mode, per the rate unit).
 */
export type Row = ItemOrTag & {
	amount: Fraction;
	/** Its port's ID among the card's ports. */
	port: string;
	/**
	 * Whether the row is there only for a connection to an Ingredient or Output
	 * the Recipe no longer has. It carries nothing.
	 */
	invalid: boolean;
};

/**
 * Whether lines can be dragged from `row` and dropped on it: it is of an Item,
 * not a Tag, and carries something.
 */
export function takesLines(row: Row): row is Extract<Row, { item: ItemId }> {
	return "item" in row && !row.invalid;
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
	| ({
			/**
			 * What the player gathers, of an Item or a Tag, drawn as a GATHER tag
			 * beside the Ingredient or the Stream it goes into. It is no node of the
			 * Flowsheet (ADR-0010), but takes up room like one.
			 */
			kind: "gather";
			id: string;
			amount: Fraction;
			/** Where the Input enters: into a Stream, or at an Ingredient. */
			at: InputPlace;
	  } & ItemOrTag)
	| {
			/**
			 * What an Output that goes into no Stream leaves over, all it makes,
			 * drawn as a Leftover tag beside the Output (ADR-0012). Like a GATHER
			 * tag, it is no node of the Flowsheet, but takes up room like one.
			 */
			kind: "leftover";
			id: string;
			item: ItemId;
			amount: Fraction;
			at: ProcessOutput;
	  };

/**
 * A line along which an Item flows, or from the GATHER tag of a Tag, any of
 * the Tag's, from a port of one node to a port of another. An invalid one
 * carries nothing: its Process's Recipe no longer has the Ingredient or Output
 * it joins, or its Item has left the Tag that Ingredient is of.
 */
export type GraphEdge = ItemOrTag & {
	id: string;
	from: Port;
	to: Port;
	invalid: boolean;
	/**
	 * The connection the line draws between a card and a Stream, which the
	 * player can remove. Null for the line of a GATHER or a Leftover tag, which
	 * is no connection.
	 */
	connection: RemovableConnection | null;
};

/** A connection of a Flowsheet, and which of its connections it is. */
export interface RemovableConnection extends DrawConnection {
	way: Way;
}

/** A Flowsheet as a graph: what the workspace draws. */
export interface Graph {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

/**
 * The ports of every pill: on its left, where what goes into the Stream
 * attaches, and on its right, where what is drawn out of it does. A line can
 * start at either.
 */
export const pillPorts = { in: "in", out: "out" } as const;

/** A port of a pill: its left or its right. */
export type PillPort = (typeof pillPorts)[keyof typeof pillPorts];

/** The port of a GATHER tag. */
export const gatherPort = "out";

/** The port of a Leftover tag. */
export const leftoverPort = "in";

/** The ID of the card of the Process at index `process`. */
function cardId(process: number): string {
	return `process:${process}`;
}

/** The ID of the port of the row of `of` on the side `way` of a Process card. */
function rowPort(way: Way, of: ItemOrTag): string {
	if ("tag" in of) return `in-tag:${of.tag}`;
	return `${way === "draws" ? "in" : "out"}:${of.item}`;
}

/**
 * The graph of a solved Flowsheet: a card for each Process, with a row for
 * each Ingredient and Output; a pill for each Stream, green for a Target; a
 * GATHER tag for each Input, beside the Ingredient or the Stream it goes
 * into; and a Leftover tag beside each Output that goes into no Stream. Lines
 * join each Output's row to the Stream it goes into, or else to its Leftover
 * tag, and each Stream to the rows of the Ingredients that draw from it.
 * Amounts are the Flowsheet's: totals, or rates in rate mode.
 */
export function flowsheetGraph(
	bundle: Bundle,
	flowsheet: Flowsheet,
	solution: Solution,
): Graph {
	/** By ID. */
	const edges = new Map<string, GraphEdge>();
	const connect = (
		from: Port,
		to: Port,
		of: ItemOrTag,
		invalid = false,
		connection: RemovableConnection | null = null,
	) => {
		const id = `${from.node}/${from.port}->${to.node}/${to.port}`;
		edges.set(id, { id, from, to, ...of, invalid, connection });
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
		const id = cardId(index);
		const rows = <Of extends ItemOrTag>(
			way: Way,
			has: Of[],
			perRun: (of: Of) => Fraction,
		) => {
			const ports = new Set(has.map((of) => rowPort(way, of)));
			/** What is connected that the Recipe no longer has. */
			const lost = uniqueItemsOrTags(
				flowsheet[way].filter(({ process }) => process === index),
			).filter((of) => !ports.has(rowPort(way, of)));
			return [
				...has.map((of) => ({
					...of,
					amount: runs.times(perRun(of)),
					port: rowPort(way, of),
					invalid: false,
				})),
				...lost.map((of) => ({
					...of,
					amount: Fraction.zero,
					port: rowPort(way, of),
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
			ingredients: rows("draws", ingredientsOf(recipe), (of) =>
				usedPerRun(recipe, of),
			),
			outputs: rows(
				"puts",
				outputItems(recipe).map((item) => ({ item })),
				({ item }) => madePerRun(recipe, item),
			),
		};
	});

	const card = (process: number, way: Way, of: ItemOrTag): Port => ({
		node: cardId(process),
		port: rowPort(way, of),
	});
	const pill = (stream: Stream, port: string): Port => ({
		node: streamId(stream),
		port,
	});
	const isInvalid = (connection: DrawConnection, way: Way) =>
		!carries(bundle.tags, recipeOf(connection.process), way, connection);
	for (const put of flowsheet.puts) {
		connect(
			card(put.process, "puts", put),
			pill(put, pillPorts.in),
			{ item: put.item },
			isInvalid(put, "puts"),
			{ way: "puts", ...put },
		);
	}
	for (const draw of flowsheet.draws) {
		connect(
			pill(draw, pillPorts.out),
			card(draw.process, "draws", draw),
			{ item: draw.item },
			isInvalid(draw, "draws"),
			{ way: "draws", ...draw },
		);
	}

	const tags: GraphNode[] = [];
	const gather = (at: InputPlace, amount: Fraction, into: Port) => {
		const id = `gather:${into.node}/${into.port}`;
		tags.push({ kind: "gather", id, ...itemOrTag(at), amount, at });
		connect({ node: id, port: gatherPort }, into, itemOrTag(at));
	};
	for (const { item, stream, amount } of solution.inputs) {
		gather({ item, stream }, amount, pill({ item, stream }, pillPorts.in));
	}
	for (const { amount, ...at } of solution.gathered) {
		gather(at, amount, card(at.process, "draws", at));
	}
	for (const { process, item, amount } of solution.outputLeftovers) {
		const from = card(process, "puts", { item });
		const id = `leftover:${from.node}/${from.port}`;
		tags.push({ kind: "leftover", id, item, amount, at: { process, item } });
		connect(from, { node: id, port: leftoverPort }, { item });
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

/**
 * What a port of the graph is in the Flowsheet: the row of an Ingredient or an
 * Output on a Process card, of an Item, or a side of a Stream's pill.
 */
export type PortPlace =
	| { kind: "ingredient" | "output"; process: number; item: ItemId }
	| ({ kind: "stream"; side: "in" | "out" } & Stream);

/**
 * What the port `port` of `graph` is, or null when lines are neither dragged
 * from it nor dropped on it: a GATHER tag's, a Tag's row, or a row that
 * carries nothing.
 */
export function placeOf(graph: Graph, { node, port }: Port): PortPlace | null {
	const at = graph.nodes.find(({ id }) => id === node);
	switch (at?.kind) {
		case "process": {
			const row = (rows: Row[]) =>
				rows.filter(takesLines).find((row) => row.port === port);
			const ingredient = row(at.ingredients);
			if (ingredient) {
				return { kind: "ingredient", process: at.index, item: ingredient.item };
			}
			const output = row(at.outputs);
			return output
				? { kind: "output", process: at.index, item: output.item }
				: null;
		}
		case "stream":
			return {
				kind: "stream",
				item: at.item,
				stream: at.stream,
				side: port === pillPorts.in ? "in" : "out",
			};
		default:
			return null;
	}
}

/** A line dropped on a node: the port of the node it joins, and how it changes the Flowsheet's connections. */
export interface Drop {
	port: string;
	change: FlowsheetChange;
}

/**
 * What a line dragged from the port `from` of `graph` does when dropped on the
 * node `to`, or null when `to` can't take it. A line joins a Stream, a Target
 * too, to a row of its Item that the Recipe still has and that isn't joined to
 * that Stream yet:
 *
 * - From the left of a Stream's pill onto a card with an Output of its Item,
 *   or from an Output onto the pill: the Output goes into the Stream instead,
 *   as an Output goes into one Stream.
 * - From the right of a Stream's pill onto a card with an Ingredient of its
 *   Item, or from an Ingredient onto the pill: the Ingredient draws from the
 *   Stream too.
 *
 * A line also joins an Output straight to an Ingredient of its Item, from
 * either onto a card with the other, the same card too, which makes a Loop:
 * they connect through the Stream the Output goes into, or a new one when it
 * goes into none (`connectThroughStream`). The card doesn't take the line
 * when the Ingredient draws from the Output's Stream already.
 *
 * Nothing else takes a line, such as a pill from a pill. Changing connections
 * can leave Processes leading to no Target, which `changeConnections` removes.
 */
export function dropOn(graph: Graph, from: Port, to: string): Drop | null {
	const place = placeOf(graph, from);
	const node = graph.nodes.find(({ id }) => id === to);
	if (!place || !node) return null;
	if (place.kind !== "stream" && node.kind === "process") {
		return rowOntoCard(graph, place, node);
	}
	const line = lineOnto(place, node);
	if (!line || hasLine(graph, line.connection)) return null;
	const { way, process, ...stream } = line.connection;
	return {
		port: line.port,
		change:
			way === "draws"
				? (flowsheet) => addDraw(flowsheet, { process, ...stream })
				: (flowsheet) => setOutputStream(flowsheet, process, stream),
	};
}

/**
 * Where a dragged line is let go: on the node `node`, at its port `port` when
 * the line snapped to one, or else anywhere on it.
 */
export interface LetGo {
	node: string;
	port: string | null;
}

/**
 * What a line dragged from the port `from` of `graph` does when let go at
 * `at`, as `dropOn` tells it, or null when nothing. Anywhere on a node that
 * takes the line connects, except on the node the line starts from: there
 * only the port the line would join connects, so letting go anywhere else on
 * it does nothing.
 */
export function dropAt(graph: Graph, from: Port, at: LetGo): Drop | null {
	const drop = dropOn(graph, from, at.node);
	if (!drop) return null;
	if (at.port !== null) return at.port === drop.port ? drop : null;
	return at.node === from.node ? null : drop;
}

/** Whether `graph` draws a line for `connection`. */
function hasLine(graph: Graph, connection: RemovableConnection): boolean {
	return graph.edges.some(
		({ connection: drawn }) =>
			drawn?.way === connection.way && isSame(drawn, connection),
	);
}

/**
 * What a line from the row of an Ingredient or an Output does when dropped on
 * `card`, as `dropOn` tells it: it joins the card's row of the other side and
 * the same Item, connecting the Output to the Ingredient through a Stream.
 */
function rowOntoCard(
	graph: Graph,
	place: Exclude<PortPlace, { kind: "stream" }>,
	card: Extract<GraphNode, { kind: "process" }>,
): Drop | null {
	const { item } = place;
	/** The card's side the line joins. */
	const way: Way = place.kind === "output" ? "draws" : "puts";
	const row = cardRow(card, way, item);
	if (!row) return null;
	const [output, ingredient] =
		way === "draws" ? [place.process, card.index] : [card.index, place.process];
	const into = graph.edges.find(
		({ connection }) =>
			connection?.way === "puts" &&
			connection.process === output &&
			connection.item === item,
	)?.connection;
	if (into && hasLine(graph, { ...into, way: "draws", process: ingredient })) {
		return null;
	}
	return {
		port: row.port,
		change: (flowsheet) =>
			connectThroughStream(
				flowsheet,
				{ process: output, item },
				{ process: ingredient, item },
			),
	};
}

/**
 * The connection a line from `place` would make if dropped on `node`, and the
 * port of `node` it would join, as `dropOn` tells them; null when it would
 * make none.
 */
function lineOnto(
	place: PortPlace,
	node: GraphNode,
): { connection: RemovableConnection; port: string } | null {
	if (place.kind === "stream") {
		if (node.kind !== "process") return null;
		const way: Way = place.side === "out" ? "draws" : "puts";
		const row = cardRow(node, way, place.item);
		if (!row) return null;
		const { item, stream } = place;
		return {
			connection: { way, process: node.index, item, stream },
			port: row.port,
		};
	}
	if (node.kind !== "stream" || node.item !== place.item) return null;
	const way: Way = place.kind === "ingredient" ? "draws" : "puts";
	const { item, stream } = node;
	return {
		connection: { way, process: place.process, item, stream },
		port: way === "draws" ? pillPorts.out : pillPorts.in,
	};
}

/**
 * The row of `item` itself on `card`'s side `way`, its Ingredients' or its
 * Outputs', unless the Recipe no longer has it.
 */
function cardRow(
	card: Extract<GraphNode, { kind: "process" }>,
	way: Way,
	item: ItemId,
): Row | undefined {
	return (way === "draws" ? card.ingredients : card.outputs)
		.filter(takesLines)
		.find((row) => row.item === item);
}

/** What lights up in a graph: the IDs of its nodes and of its lines. */
export interface Highlight {
	nodes: Set<string>;
	edges: Set<string>;
}

/**
 * What makes the node `id` of `graph`, which lights up with it: the node,
 * and every node and line reached by walking the lines backwards from it.
 * From a pill that is the Processes that put into it, and from a card the
 * Streams its Ingredients draw from, then what makes those in turn; a Loop
 * stops at the nodes already reached. An invalid line carries nothing, so it
 * isn't walked. The GATHER tags of what is reached light up with it, as do
 * the Leftover tags of the reached Processes' Outputs, while what the node
 * itself goes into doesn't.
 */
export function whatMakes(graph: Graph, id: string): Highlight {
	const leftoverTags = new Set(
		graph.nodes.filter(({ kind }) => kind === "leftover").map(({ id }) => id),
	);
	const nodes = new Set([id]);
	const edges = new Set<string>();
	/** The nodes reached that are still to be walked back from. */
	const toWalk = [id];
	for (let node = toWalk.pop(); node !== undefined; node = toWalk.pop()) {
		for (const edge of graph.edges) {
			if (edge.from.node === node && leftoverTags.has(edge.to.node)) {
				edges.add(edge.id);
				nodes.add(edge.to.node);
			}
			if (edge.to.node !== node || edge.invalid) continue;
			edges.add(edge.id);
			if (nodes.has(edge.from.node)) continue;
			nodes.add(edge.from.node);
			toWalk.push(edge.from.node);
		}
	}
	return { nodes, edges };
}

/**
 * The ID that the card or pill `id` of the graph of `before` has in the
 * graph of `after`, the same Flowsheet once edited, or null when its Process
 * is gone. A card follows its Process, which moves up when Processes before
 * it are removed. A Process changed in place, as when fixed, keeps its card
 * while the Flowsheet keeps as many Processes and it keeps its Recipe. A pill
 * keeps its ID, as a Stream keeps its number; `after` may no longer have it.
 */
export function nodeAfterEdit(
	id: string,
	before: Flowsheet,
	after: Flowsheet,
): string | null {
	const index = [...before.processes.keys()].find((i) => cardId(i) === id);
	const process = index === undefined ? undefined : before.processes[index];
	if (index === undefined || !process) return id;
	const moved = after.processes.indexOf(process);
	if (moved >= 0) return cardId(moved);
	const changedInPlace =
		after.processes.length === before.processes.length &&
		after.processes[index]?.recipe === process.recipe;
	return changedInPlace ? id : null;
}
