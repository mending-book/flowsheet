import {
	type Bundle,
	drawnStream,
	type Flowsheet,
	type ItemId,
	type Output,
	type Stream,
	secondsPer,
	sentStreams,
	streamKey,
	streamsOf,
	timePerRun,
} from "../bundle";
import { Fraction } from "../fraction";

/** An amount of an Item. */
export interface Amount {
	item: ItemId;
	amount: Fraction;
}

/** An amount of an Item in its Stream numbered `stream`. */
export interface StreamAmount extends Amount, Stream {}

/**
 * An amount of an Item left over: in its Stream numbered `stream`, or in no
 * Stream when it is a Byproduct the Process leaves over.
 */
export interface Leftover extends Amount {
	stream?: number;
}

export interface Solution {
	/**
	 * What came of each of the Flowsheet's Processes, in the same order: its
	 * Runs, in total or in rate mode per the Flowsheet's rate unit, and its
	 * Machines; or the problem that leaves it out of the results. A Process left
	 * out makes nothing and draws nothing, so the Stream it fills is an Input.
	 */
	processes: ProcessResult[];
	/**
	 * What the player has to gather, by Stream: what Byproducts don't cover in
	 * every Stream that no Process fills and that something draws from, even
	 * when that is nothing.
	 */
	inputs: StreamAmount[];
	/** What the Flowsheet makes beyond what it uses, by Stream. */
	leftovers: Leftover[];
	/**
	 * Every Stream that something draws from, that Byproducts are sent into, or
	 * that a Process the results include fills, with what it carries.
	 */
	streams: StreamBalance[];
}

/**
 * What a Stream carries. It balances: what is put in equals what is drawn
 * out plus `leftover`.
 */
export interface StreamBalance extends Stream {
	/**
	 * Everything put into the Stream: by the Process that fills it, by the
	 * Byproducts sent into it, and as an Input.
	 */
	putIn: Fraction;
	/** What is put in beyond what is drawn out. */
	leftover: Fraction;
}

export type ProcessResult =
	| {
			kind: "runs";
			runs: Fraction;
			/** How many Machines it needs: null in total mode, and with no time per Run. */
			machines: Fraction | null;
	  }
	| ProcessProblem;

/** Why a Process is left out of the results. */
export type ProcessProblem =
	/**
	 * The Process was added to fill the Stream of an Item its Recipe no longer
	 * makes, because the player edited the Recipe.
	 */
	| { kind: "noLongerMakes" }
	/**
	 * The Process is in a Loop, and Loops aren't supported yet. `streams` are
	 * the Loop's Streams, in the direction they flow, starting from the Stream
	 * that the Loop's first Process in the Flowsheet puts into along the Loop.
	 * The last one flows back into the first.
	 */
	| { kind: "loop"; streams: Stream[] }
	/**
	 * Byproducts make the Runs of the Processes at `processes`, this one among
	 * them, in the Flowsheet's order, depend on each other without a Loop: each
	 * fills a Stream that another draws from or sends Byproducts into, round to
	 * the first. Solving this needs the balance equations Loops (#16) bring, so
	 * it isn't supported yet.
	 */
	| { kind: "interdependent"; processes: number[] };

/**
 * Solves a Flowsheet of `bundle`: how many Runs each Process needs, the
 * Inputs, and the Leftovers, and in rate mode how many Machines each Process
 * needs. Each Stream balances: what goes in equals what is drawn out plus
 * Leftover.
 *
 * In total mode, Runs are whole numbers, rounded up as it goes: a Process's
 * rounded-up Runs decide how much it draws from the Streams that feed it
 * (ADR-0003). In rate mode, every amount is a rate per the Flowsheet's rate
 * unit, and Runs aren't rounded.
 *
 * In each Stream, Byproducts sent into it give all they make, and the Process
 * that fills it covers the rest. When no Process fills it, an Input covers
 * the rest. Anything beyond what is drawn is left over.
 *
 * A Process with a problem is left out, and the rest is solved without it.
 *
 * Loops aren't supported yet, so for now the solver walks from the Targets
 * towards the Inputs, reaching each Process only after every Process that
 * draws from its Stream or sends Byproducts into it. One such pass balances
 * every Stream. This is the walk ADR-0003 rejected as the whole design,
 * because it can't solve Loops; Loops (#16) need the balance equations
 * ADR-0003 describes. Those equations also solve Processes whose Runs
 * Byproducts make depend on each other, which are left out until then.
 */
export function solve(bundle: Bundle, flowsheet: Flowsheet): Solution {
	const { processes } = flowsheet;
	const processAt = (index: number) => {
		const process = processes[index];
		const recipe = process && bundle.recipes[process.recipe];
		if (!process || !recipe) throw new Error(`No Recipe for Process ${index}`);
		return { process, recipe };
	};

	/** How much of its Item each Process puts into its Stream per Run. */
	const made = processes.map((process, index) =>
		processAt(index)
			.recipe.outputs.filter(({ item }) => item === process.item)
			.reduce((sum, output) => sum.plus(outputPerRun(output)), Fraction.zero),
	);
	/** The problem of each Process left out of the results. */
	const problems = new Map<number, ProcessProblem>();
	made.forEach((amount, index) => {
		if (amount.isZero()) problems.set(index, { kind: "noLongerMakes" });
	});

	/** The Process that fills each Stream, by `streamKey`, of the Processes not left out. */
	const fillers = new Map<string, number>();
	processes.forEach((process, index) => {
		if (problems.has(index)) return;
		const key = streamKey(process);
		if (fillers.has(key)) throw new Error(`Two Processes fill ${key}`);
		fillers.set(key, index);
	});
	/** Leaves the Processes of `circle` out of the results with `problem`. */
	const leaveOut = (circle: Link[], problem: ProcessProblem) => {
		for (const { from } of circle) {
			problems.set(from, problem);
			fillers.delete(streamKey(processAt(from).process));
		}
	};

	const streams = streamsOf(flowsheet, bundle.recipes);
	/** Each Ingredient of the Process at `index`, with the Stream it draws from. */
	const ingredientsOf = (index: number) => {
		const { process, recipe } = processAt(index);
		return recipe.ingredients.map(({ item, amount }) => ({
			item,
			amount,
			stream: drawnStream(process, item, streams),
		}));
	};
	/** The Streams each Process sends Byproducts into. */
	const sentInto = (index: number) => sentStreams(processAt(index).process);
	/** The Streams each Process puts into: the one it fills, and those it sends Byproducts into. */
	const putInto = (index: number): Stream[] => {
		const { item, stream } = processAt(index).process;
		return [{ item, stream }, ...sentInto(index)];
	};
	/** The Streams each Process draws from. */
	const drawsFrom = (index: number): Stream[] =>
		ingredientsOf(index).map(({ item, stream }) => ({ item, stream }));

	// A Loop is a path along which Items flow from Process to Process, through
	// the Streams between them, back to where it started. Each Loop found is
	// left out, and the search starts again without it.
	/** The Processes that draw from each Stream, by `streamKey`. */
	const drawers = new Map<string, number[]>();
	for (const index of processes.keys()) {
		for (const stream of drawsFrom(index)) {
			const key = streamKey(stream);
			drawers.set(key, [...(drawers.get(key) ?? []), index]);
		}
	}
	const flow = (from: number) =>
		putInto(from).flatMap((stream) =>
			(drawers.get(streamKey(stream)) ?? [])
				.filter((to) => !problems.has(to))
				.map((to) => ({ from, to, stream })),
		);
	let found = orderOrFindCircle([...fillers.values()], flow);
	while ("circle" in found) {
		// Named from the Loop's first Process in the Flowsheet.
		const { circle } = found;
		const firstProcess = Math.min(...circle.map(({ from }) => from));
		const first = circle.findIndex(({ from }) => from === firstProcess);
		const loop = [...circle.slice(first), ...circle.slice(0, first)];
		leaveOut(circle, {
			kind: "loop",
			streams: loop.map(({ stream }) => stream),
		});
		found = orderOrFindCircle([...fillers.values()], flow);
	}

	// Each Process comes before the Process that fills a Stream it draws from
	// or sends Byproducts into, since that Process's Runs depend on both. When
	// Byproducts make Runs depend on each other, those Processes are left out
	// the same way.
	const dependents = (from: number) =>
		[...drawsFrom(from), ...sentInto(from)].flatMap((stream) => {
			const to = fillers.get(streamKey(stream));
			return to === undefined ? [] : [{ from, to, stream }];
		});
	let balance = orderOrFindCircle([...fillers.values()], dependents);
	while ("circle" in balance) {
		const { circle } = balance;
		const interdependent = circle.map(({ from }) => from).sort((a, b) => a - b);
		leaveOut(circle, { kind: "interdependent", processes: interdependent });
		balance = orderOrFindCircle([...fillers.values()], dependents);
	}
	const { order } = balance;

	/** Adds `entry` to the entry at `at` in `map`. */
	const add = <T extends Amount>(map: Map<string, T>, at: string, entry: T) => {
		const old = map.get(at);
		map.set(
			at,
			old ? { ...old, amount: old.amount.plus(entry.amount) } : entry,
		);
	};
	/** What is drawn from each Stream, by `streamKey`, in the order the Streams are first drawn from. */
	const drawn = new Map<string, StreamAmount>();
	/** What Byproducts put into each Stream, by `streamKey`. */
	const supplied = new Map<string, StreamAmount>();
	/** What the Process that fills each Stream puts into it, by `streamKey`. */
	const filled = new Map<string, StreamAmount>();
	/**
	 * What is left over in each Stream, by `streamKey`, and from each Byproduct
	 * left over, by Item ID, which has no `#` to be mistaken for a `streamKey`.
	 */
	const leftovers = new Map<string, Leftover>();
	/** What is drawn from the Stream at `key` beyond what Byproducts put into it; below 0 when they put in more. */
	const short = (key: string) =>
		(drawn.get(key)?.amount ?? Fraction.zero).minus(
			supplied.get(key)?.amount ?? Fraction.zero,
		);

	for (const { item, stream, amount } of flowsheet.targets) {
		add(drawn, streamKey({ item, stream }), { item, stream, amount });
	}

	const rateMode = flowsheet.mode === "rate";
	const unitSeconds = Fraction.of(secondsPer[flowsheet.rateUnit]);
	const runs = new Map<number, Fraction>();
	const machines = new Map<number, Fraction>();
	for (const index of order) {
		const { process, recipe } = processAt(index);
		const perRun = made[index] ?? Fraction.zero;
		const { item, stream } = process;
		const needed = short(streamKey(process));
		const exactRuns = needed.isPositive()
			? needed.dividedBy(perRun)
			: Fraction.zero;
		const processRuns = rateMode ? exactRuns : exactRuns.ceil();
		runs.set(index, processRuns);
		const time = timePerRun(process, recipe);
		if (rateMode && time) {
			machines.set(
				index,
				processRuns.dividedBy(unitSeconds).times(time).ceil(),
			);
		}
		const putIn = processRuns.times(perRun);
		filled.set(streamKey(process), { item, stream, amount: putIn });
		const leftover = putIn.minus(needed);
		add(leftovers, streamKey(process), { item, stream, amount: leftover });
		for (const output of recipe.outputs) {
			const { item } = output;
			if (item === process.item) continue;
			const byproduct = processRuns.times(outputPerRun(output));
			const sent = process.sentByproducts?.[item];
			if (sent === undefined) {
				add(leftovers, item, { item, amount: byproduct });
			} else {
				const into = { item, stream: sent, amount: byproduct };
				add(supplied, streamKey(into), into);
			}
		}
		for (const ingredient of ingredientsOf(index)) {
			const { item, stream, amount } = ingredient;
			const total = processRuns.times(Fraction.of(amount));
			add(drawn, streamKey(ingredient), { item, stream, amount: total });
		}
	}

	// In each Stream no Process fills, an Input covers what Byproducts don't,
	// and what they put in beyond what is drawn is left over.
	const inputs: StreamAmount[] = [];
	for (const key of new Set([...drawn.keys(), ...supplied.keys()])) {
		if (fillers.has(key)) continue;
		const at = drawn.get(key) ?? supplied.get(key);
		if (!at) continue;
		const { item, stream } = at;
		const lacking = short(key);
		if (drawn.has(key)) {
			const amount = lacking.isPositive() ? lacking : Fraction.zero;
			inputs.push({ item, stream, amount });
		}
		if (!lacking.isPositive()) {
			const amount = Fraction.zero.minus(lacking);
			add(leftovers, key, { item, stream, amount });
		}
	}

	const inputAt = new Map(inputs.map((input) => [streamKey(input), input]));
	const balances = new Map<string, StreamBalance>();
	for (const into of [filled, supplied, inputAt]) {
		for (const [key, { item, stream, amount }] of into) {
			const putIn = (balances.get(key)?.putIn ?? Fraction.zero).plus(amount);
			balances.set(key, { item, stream, putIn, leftover: Fraction.zero });
		}
	}
	for (const [key, { item, stream }] of drawn) {
		if (!balances.has(key)) {
			balances.set(key, {
				item,
				stream,
				putIn: Fraction.zero,
				leftover: Fraction.zero,
			});
		}
	}
	const streamBalances = [...balances].map(
		([key, balance]): StreamBalance => ({
			...balance,
			leftover: balance.putIn.minus(drawn.get(key)?.amount ?? Fraction.zero),
		}),
	);

	return {
		processes: processes.map((_, index): ProcessResult => {
			const problem = problems.get(index);
			if (problem) return problem;
			const processRuns = runs.get(index);
			if (!processRuns) throw new Error(`No Runs for Process ${index}`);
			return {
				kind: "runs",
				runs: processRuns,
				machines: machines.get(index) ?? null,
			};
		}),
		inputs: byItem(inputs),
		leftovers: byItem(
			[...leftovers.values()].filter(({ amount }) => !amount.isZero()),
		),
		streams: byItem(streamBalances),
	};
}

/** How much an Output makes per Run. A Chance Output counts at its expected amount. */
function outputPerRun({ amount, chance }: Output): Fraction {
	const always = Fraction.of(amount);
	if (chance === undefined) return always;
	return always.times(Fraction.ofDecimal(chance)).dividedBy(Fraction.of(100));
}

/** A link from the Process at index `from` to the one at `to`, through `stream`. */
interface Link {
	from: number;
	to: number;
	stream: Stream;
}

/**
 * Orders the Processes at `starts`, and those their `links` reach, so that
 * each comes before every Process its links lead to. Or finds a circle of
 * links that leads back to where it started, in order, each leading to the
 * Process the next one leaves from.
 */
function orderOrFindCircle(
	starts: number[],
	links: (from: number) => Link[],
): { order: number[] } | { circle: Link[] } {
	const order: number[] = [];
	const done = new Set<number>();
	/** The links a depth-first search is following, from the Process it started at. */
	const path: Link[] = [];
	const visit = (from: number): Link[] | null => {
		if (done.has(from)) return null;
		const start = path.findIndex((link) => link.from === from);
		if (start !== -1) return path.slice(start);
		for (const link of links(from)) {
			path.push(link);
			const circle = visit(link.to);
			if (circle) return circle;
			path.pop();
		}
		done.add(from);
		order.unshift(from);
		return null;
	};
	for (const from of starts) {
		const circle = visit(from);
		if (circle) return { circle };
	}
	return { order };
}

/**
 * `list` with each Item's entries together, in the order the Items first
 * appear: the Item's Streams by number, then any Leftover in no Stream.
 */
function byItem<T extends { item: ItemId; stream?: number }>(list: T[]): T[] {
	const items = [...new Set(list.map(({ item }) => item))];
	const place = ({ item }: T) => items.indexOf(item);
	const number = ({ stream }: T) => stream ?? Number.POSITIVE_INFINITY;
	return list.toSorted((a, b) => place(a) - place(b) || number(a) - number(b));
}
