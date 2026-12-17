import {
	addDraw,
	type Bundle,
	carries,
	connectThroughStream,
	type Draw as DrawConnection,
	type Flowsheet,
	type FlowsheetChange,
	type IngredientItem,
	type InputPlace,
	type ItemId,
	type ItemOrTag,
	ingredientsOf,
	isSame,
	itemOrTag,
	itemsOf,
	outputItems,
	type ProcessIngredient,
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
	/**
	 * The Items whose lines can be dragged from the row and dropped on it: its
	 * own, or every Item of its Tag. None when it is invalid.
	 */
	takes: ItemId[];
};

/** Whether lines can be dragged from `row` and dropped on it: it takes an Item's. */
export function takesLines(row: Row): boolean {
	return row.takes.length > 0;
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
					takes: itemsOf(bundle.tags, of),
				})),
				...lost.map((of) => ({
					...of,
					amount: Fraction.zero,
					port: rowPort(way, of),
					invalid: true,
					takes: [],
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
 * Output on a Process card, or a side of a Stream's pill. An Ingredient's
 * `takes` are the Items whose lines its row takes, as a `Row` has them.
 */
export type PortPlace =
	| { kind: "ingredient"; of: ProcessIngredient; takes: ItemId[] }
	| ({ kind: "output" } & ProcessOutput)
	| ({ kind: "stream"; side: "in" | "out" } & Stream);

/**
 * What the port `port` of `graph` is, or null when lines are neither dragged
 * from it nor dropped on it: a GATHER tag's, or a row that takes no Item's, as
 * the Recipe no longer has it or its Tag is empty.
 */
export function placeOf(graph: Graph, { node, port }: Port): PortPlace | null {
	const at = graph.nodes.find(({ id }) => id === node);
	switch (at?.kind) {
		case "process": {
			const row = (rows: Row[]) =>
				rows.find((row) => row.port === port && takesLines(row));
			const ingredient = row(at.ingredients);
			if (ingredient) {
				return {
					kind: "ingredient",
					of: { process: at.index, ...itemOrTag(ingredient) },
					takes: ingredient.takes,
				};
			}
			const output = row(at.outputs);
			return output && "item" in output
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
 * What a line dragged from the port `from` of `graph` does when dropped
 * anywhere on the node `to`, or null when `to` can't take it. A line joins a
 * Stream, a Target too, to a row that takes its Item, which the Recipe still
 * has and that isn't joined to that Stream yet. An Ingredient's row takes its
 * Item or, for a Tag, any of the Tag's:
 *
 * - From the left of a Stream's pill onto a card with an Output of its Item,
 *   or from an Output onto the pill: the Output goes into the Stream instead,
 *   as an Output goes into one Stream.
 * - From the right of a Stream's pill onto a card with an Ingredient that
 *   takes its Item, or from an Ingredient onto the pill: the Ingredient draws
 *   from the Stream too.
 *
 * A line also joins an Output straight to an Ingredient that takes its Item,
 * from either onto a card with the other, the same card too, which makes a
 * Loop: they connect through the Stream the Output goes into, or a new one
 * when it goes into none (`connectThroughStream`). The card doesn't take the
 * line when the Ingredient draws from the Output's Stream already.
 *
 * Where several rows of a card could take the line, it joins the row of the
 * Item itself before a Tag's, and otherwise the first one. Let go on the dot
 * of another, it joins that one instead (`dropAt`).
 *
 * Nothing else takes a line, such as a pill from a pill. Changing connections
 * can leave Processes leading to no Target, which `changeConnections` removes.
 */
export function dropOn(graph: Graph, from: Port, to: string): Drop | null {
	return dropsOn(graph, from, to)[0] ?? null;
}

/**
 * The ports of the node `to` that a line dragged from the port `from` of
 * `graph` can join, as `dropOn` tells them: first the one it joins when
 * dropped anywhere else on the node.
 */
export function portsTaking(graph: Graph, from: Port, to: string): string[] {
	return dropsOn(graph, from, to).map(({ port }) => port);
}

/**
 * Where a dragged line is let go: on the node `node`, at its port `port` when
 * it is let go on one, or else anywhere on it.
 */
export interface LetGo {
	node: string;
	port: string | null;
}

/**
 * What a line dragged from the port `from` of `graph` does when let go at
 * `at`, or null when nothing. At a port that takes the line, it joins that
 * one. Anywhere else on a node that takes it, a port that doesn't too, it
 * does what `dropOn` tells, except on the node the line starts from: there
 * only a port that takes it connects.
 */
export function dropAt(graph: Graph, from: Port, at: LetGo): Drop | null {
	const drops = dropsOn(graph, from, at.node);
	const atPort = drops.find(({ port }) => port === at.port);
	if (atPort) return atPort;
	return at.node === from.node ? null : (drops[0] ?? null);
}

/**
 * Each thing a line dragged from the port `from` of `graph` can do when
 * dropped on the node `to`, one for each port of it that takes the line, the
 * one `dropOn` tells first.
 */
function dropsOn(graph: Graph, from: Port, to: string): Drop[] {
	const place = placeOf(graph, from);
	const node = graph.nodes.find(({ id }) => id === to);
	if (!place || !node) return [];
	if (node.kind === "stream") {
		const { item, stream } = node;
		if (place.kind === "ingredient" && place.takes.includes(item)) {
			const draw = { ...place.of, item, stream };
			return connecting(graph, pillPorts.out, { way: "draws", ...draw });
		}
		if (place.kind === "output" && place.item === item) {
			const put = { process: place.process, item, stream };
			return connecting(graph, pillPorts.in, { way: "puts", ...put });
		}
		return [];
	}
	if (node.kind !== "process") return [];
	const process = node.index;
	switch (place.kind) {
		case "stream": {
			const { item, stream } = place;
			const [way, rows]: [Way, Row[]] =
				place.side === "out"
					? ["draws", node.ingredients]
					: ["puts", node.outputs];
			return rowsTaking(rows, item).flatMap((row) =>
				connecting(graph, row.port, {
					way,
					...ingredientFor(row, process, item),
					stream,
				}),
			);
		}
		case "output": {
			const output = { process: place.process, item: place.item };
			return rowsTaking(node.ingredients, place.item).flatMap((row) =>
				connectingThrough(
					graph,
					row.port,
					output,
					ingredientFor(row, process, place.item),
				),
			);
		}
		case "ingredient":
			// An Output's row takes only its own Item.
			return node.outputs.flatMap(({ port, takes: [item] }) =>
				item !== undefined && place.takes.includes(item)
					? connectingThrough(
							graph,
							port,
							{ process, item },
							{ ...place.of, item },
						)
					: [],
			);
	}
}

/** The rows among `rows` that take a line of `item`: first the Item's own, then those of the Tags that have it. */
function rowsTaking(rows: Row[], item: ItemId): Row[] {
	const taking = rows.filter(({ takes }) => takes.includes(item));
	return [
		...taking.filter((row) => "item" in row),
		...taking.filter((row) => "tag" in row),
	];
}

/**
 * The Ingredient of `row`, on the card of the Process at `process`, and
 * `item` for it, one the row takes.
 */
function ingredientFor(
	row: Row,
	process: number,
	item: ItemId,
): IngredientItem {
	return "tag" in row ? { process, item, tag: row.tag } : { process, item };
}

/** Making `connection`, for a line that joins `port`; nothing when `graph` has a line for it already. */
function connecting(
	graph: Graph,
	port: string,
	connection: RemovableConnection,
): Drop[] {
	if (hasLine(graph, connection)) return [];
	const { way, ...line } = connection;
	const { process, item, stream } = line;
	return [
		{
			port,
			change:
				way === "draws"
					? (flowsheet) => addDraw(flowsheet, line)
					: (flowsheet) =>
							setOutputStream(flowsheet, process, { item, stream }),
		},
	];
}

/**
 * Connecting `output` to `ingredient` through a Stream, for a line that joins
 * `port`; nothing when the Ingredient draws from the Output's Stream already.
 */
function connectingThrough(
	graph: Graph,
	port: string,
	output: ProcessOutput,
	ingredient: IngredientItem,
): Drop[] {
	const into = graph.edges.find(
		({ connection }) =>
			connection?.way === "puts" &&
			connection.process === output.process &&
			connection.item === output.item,
	)?.connection;
	if (
		into &&
		hasLine(graph, { way: "draws", ...ingredient, stream: into.stream })
	) {
		return [];
	}
	return [
		{
			port,
			change: (flowsheet) =>
				connectThroughStream(flowsheet, output, ingredient),
		},
	];
}

/** Whether `graph` draws a line for `connection`. */
function hasLine(graph: Graph, connection: RemovableConnection): boolean {
	return graph.edges.some(
		({ connection: drawn }) =>
			drawn?.way === connection.way && isSame(drawn, connection),
	);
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
