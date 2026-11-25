import {
	type Bundle,
	drawnStream,
	type Flowsheet,
	type ItemId,
	type Output,
	type Stream,
	secondsPer,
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
	 * The Process is in a Loop that needs at least as much of an Item as it
	 * makes, so its Streams can't balance. `streams` are the Loop's Streams, in
	 * the direction they flow, starting from the Stream that the Loop's first
	 * Process in the Flowsheet fills. The last one flows back into the first.
	 * `processes` are the indexes of the Loop's Processes, this one among them,
	 * in the Flowsheet's order. Other Processes whose Runs depend on the Loop's
	 * are solved without it.
	 */
	| { kind: "loop"; streams: Stream[]; processes: number[] };

/**
 * Solves a Flowsheet of `bundle`: how many Runs each Process needs, the
 * Inputs, and the Leftovers, and in rate mode how many Machines each Process
 * needs. Each Stream balances: what goes in equals what is drawn out plus
 * Leftover.
 *
 * In each Stream, Byproducts sent into it give all they make, and the Process
 * that fills it covers the rest. When no Process fills it, an Input covers
 * the rest. Anything beyond what is drawn is left over.
 *
 * A Process's Runs depend on those of every Process that draws from the
 * Stream it fills or sends Byproducts into it. Processes whose Runs depend on
 * each other, as in a Loop, are solved together, from the balances of their
 * Streams at steady state (ADR-0003). In rate mode, every amount is a rate per
 * the Flowsheet's rate unit, and Runs are exact. In total mode, Runs are whole
 * numbers: each is rounded up, which raises what it draws from the Streams
 * that feed it, so those Processes run more until every Stream balances.
 *
 * A Process with a problem is left out, and the rest is solved without it.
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
		sum(
			processAt(index)
				.recipe.outputs.filter(({ item }) => item === process.item)
				.map(outputPerRun),
		),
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

	/** The Stream the Process at `index` fills. */
	const filledBy = (index: number): Stream => {
		const { item, stream } = processAt(index).process;
		return { item, stream };
	};
	const streams = streamsOf(flowsheet, bundle.recipes);
	/**
	 * What one Run of the Process at `index` draws from Streams and sends into
	 * them, and the Byproducts it leaves over, which are in no Stream.
	 */
	const perRun = (index: number) => {
		const { process, recipe } = processAt(index);
		const draws = recipe.ingredients.map(
			({ item, amount }): StreamAmount => ({
				item,
				stream: drawnStream(process, item, streams),
				amount: Fraction.of(amount),
			}),
		);
		const sends: StreamAmount[] = [];
		const leaves: Amount[] = [];
		for (const output of recipe.outputs) {
			const { item } = output;
			if (item === process.item) continue;
			const amount = outputPerRun(output);
			const stream = process.sentByproducts?.[item];
			if (stream === undefined) leaves.push({ item, amount });
			else sends.push({ item, stream, amount });
		}
		return { draws, sends, leaves };
	};
	/**
	 * How much more `stream` lacks for each Run of the Process at `index`: what
	 * it draws from the Stream, less the Byproducts it sends in.
	 */
	const lacksPerRun = (index: number, stream: Stream) => {
		const key = streamKey(stream);
		const { draws, sends } = perRun(index);
		const of = (amounts: StreamAmount[]) =>
			sum(
				amounts.flatMap((entry) =>
					streamKey(entry) === key ? [entry.amount] : [],
				),
			);
		return of(draws).minus(of(sends));
	};
	/** The Processes whose Runs depend on those of the Process at `index`: the ones that fill a Stream it draws from or sends Byproducts into. */
	const dependents = (index: number) => {
		const { draws, sends } = perRun(index);
		return [...draws, ...sends].flatMap((stream) => {
			const to = fillers.get(streamKey(stream));
			return to === undefined ? [] : [to];
		});
	};
	/** The balances of the Streams that the Processes of `group` fill, each lacking `short` beyond the group. */
	const balancesOf = (group: number[], short: Fraction[]): Balances => ({
		made: group.map((index) => at(made, index)),
		short,
		lacksPerRun: group.map((index) =>
			group.map((other) => lacksPerRun(other, filledBy(index))),
		),
	});

	/** Adds `entry` to the entry at `key` in `map`. */
	const add = <T extends Amount>(
		map: Map<string, T>,
		key: string,
		entry: T,
	) => {
		const old = map.get(key);
		map.set(
			key,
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

	// Each group of Processes whose Runs depend on each other is solved once
	// every Process that draws from its Streams or sends Byproducts into them
	// has its Runs, so what the group's Streams lack beyond the group is known.
	const groups = groupsInOrder([...fillers.values()], dependents);
	const rateMode = flowsheet.mode === "rate";
	const runs = new Map<number, Fraction>();
	for (let group = groups.shift(); group; group = groups.shift()) {
		const shortHere = group.map((index) => short(streamKey(filledBy(index))));
		const groupRuns = runsOf(balancesOf(group, shortHere), !rateMode);
		if (!groupRuns) {
			// Only the Loop that can't balance is left out. The group's other
			// Processes are solved again without it.
			const loop = loopThatCantBalance(
				group,
				(from) =>
					group.filter((to) => lacksPerRun(to, filledBy(from)).isPositive()),
				// A Loop can't balance on its own when it can't make one more Run's
				// worth of each of its Items than it uses, whatever draws on it.
				(loop) =>
					!exactRuns(
						balancesOf(
							loop,
							loop.map((i) => at(made, i)),
						),
					),
			);
			const problem: ProcessProblem = {
				kind: "loop",
				streams: loop.map(filledBy),
				processes: loop.toSorted((a, b) => a - b),
			};
			for (const index of loop) {
				problems.set(index, problem);
				fillers.delete(streamKey(filledBy(index)));
			}
			const rest = group.filter((index) => !loop.includes(index));
			groups.unshift(
				...groupsInOrder(rest, (from) =>
					dependents(from).filter((to) => rest.includes(to)),
				),
			);
			continue;
		}
		group.forEach((index, i) => {
			const processRuns = at(groupRuns, i);
			runs.set(index, processRuns);
			const own = filledBy(index);
			const putIn = processRuns.times(at(made, index));
			filled.set(streamKey(own), { ...own, amount: putIn });
			// Keeps the place of its Stream's Leftover, worked out below.
			add(leftovers, streamKey(own), { ...own, amount: Fraction.zero });
			const { draws, sends, leaves } = perRun(index);
			for (const sent of sends) {
				const amount = processRuns.times(sent.amount);
				add(supplied, streamKey(sent), { ...sent, amount });
			}
			for (const { item, amount } of leaves) {
				add(leftovers, item, { item, amount: processRuns.times(amount) });
			}
			for (const draw of draws) {
				const amount = processRuns.times(draw.amount);
				add(drawn, streamKey(draw), { ...draw, amount });
			}
		});
	}

	// In each Stream a Process fills, what it puts in beyond what the Stream
	// lacks is left over.
	for (const [key, { item, stream, amount }] of filled) {
		add(leftovers, key, { item, stream, amount: amount.minus(short(key)) });
	}

	// In each Stream no Process fills, an Input covers what Byproducts don't,
	// and what they put in beyond what is drawn is left over.
	const inputs: StreamAmount[] = [];
	for (const key of new Set([...drawn.keys(), ...supplied.keys()])) {
		if (fillers.has(key)) continue;
		const entry = drawn.get(key) ?? supplied.get(key);
		if (!entry) continue;
		const { item, stream } = entry;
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

	const unitSeconds = Fraction.of(secondsPer[flowsheet.rateUnit]);
	/** How many Machines the Process at `index` needs to run `processRuns` times per the rate unit. */
	const machinesFor = (index: number, processRuns: Fraction) => {
		const { process, recipe } = processAt(index);
		const time = timePerRun(process, recipe);
		if (!rateMode || !time) return null;
		return processRuns.dividedBy(unitSeconds).times(time).ceil();
	};
	return {
		processes: processes.map((_, index): ProcessResult => {
			const problem = problems.get(index);
			if (problem) return problem;
			const processRuns = runs.get(index);
			if (!processRuns) throw new Error(`No Runs for Process ${index}`);
			return {
				kind: "runs",
				runs: processRuns,
				machines: machinesFor(index, processRuns),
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

/**
 * The balances of a group of Processes whose Runs depend on each other, each
 * filling its own Stream. When the group's Processes run `runs` times, the
 * Stream of the one at `i` lacks `short[i] + Σj lacksPerRun[i][j] × runs[j]`,
 * and that Process makes `made[i]` of it per Run.
 */
interface Balances {
	made: Fraction[];
	/** What each Stream lacks beyond what Processes outside the group put in; below 0 when they put in more. */
	short: Fraction[];
	lacksPerRun: Fraction[][];
}

/**
 * How many times each Process of a group runs so that every Stream of the
 * group balances; or null when they can't, because the group needs at least
 * as much of an Item as it makes. With `wholeRuns`, each is a whole number.
 */
function runsOf(balances: Balances, wholeRuns: boolean): Fraction[] | null {
	const exact = exactRuns(balances);
	if (!exact || !wholeRuns) return exact;
	return roundedUpRuns(balances, exact);
}

/** What the Stream of the Process at `i` lacks when the group runs `runs` times. */
function lacksAt(
	{ short, lacksPerRun }: Balances,
	i: number,
	runs: Fraction[],
): Fraction {
	return at(lacksPerRun, i).reduce(
		(total, perRun, j) => total.plus(perRun.times(at(runs, j))),
		at(short, i),
	);
}

/**
 * The Runs at which each Process makes exactly what its Stream lacks, or runs
 * 0 times when its Stream lacks nothing; or null when there are none. When no
 * Stream of the group lacks anything while the group doesn't run, as when
 * nothing draws from it, it doesn't run, even if it couldn't balance.
 */
function exactRuns(balances: Balances): Fraction[] | null {
	const { made, short, lacksPerRun } = balances;
	const idle = made.map(() => Fraction.zero);
	const isShort = (i: number, runs: Fraction[]) =>
		lacksAt(balances, i, runs).isPositive();
	if (!made.some((_, i) => isShort(i, idle))) return idle;

	// Only a Stream that Byproducts go into can lack nothing while the others
	// run. Leaving the fewest of those Processes idle comes first.
	const coverable = [...made.keys()].filter(
		(i) =>
			at(short, i).isNegative() ||
			at(lacksPerRun, i).some((perRun) => perRun.isNegative()),
	);
	for (const idling of subsetsBySize(coverable)) {
		const running = [...made.keys()].filter((i) => !idling.includes(i));
		const solved = solveLinear(
			running.map((i) =>
				running.map((j) =>
					(i === j ? at(made, i) : Fraction.zero).minus(
						at(at(lacksPerRun, i), j),
					),
				),
			),
			running.map((i) => at(short, i)),
		);
		if (!solved) continue;
		const runs = [...idle];
		running.forEach((i, k) => {
			runs[i] = at(solved, k);
		});
		if (runs.some((processRuns) => processRuns.isNegative())) continue;
		if (idling.some((i) => isShort(i, runs))) continue;
		return runs;
	}
	return null;
}

/**
 * `exact` rounded up to whole Runs. Rounding up raises what the group draws
 * from its own Streams, so Processes then run more, as often as it takes
 * until every Stream balances (ADR-0003); or null when no whole Runs are
 * known to balance.
 *
 * Raising never needs to go beyond `enough`: the exact Runs when each Stream
 * also covers one more Run of every Process that draws from it, rounded up.
 * Those balance: rounding up adds less than one Run to each Process, so it
 * makes each Stream lack less than that extra. When Byproducts the group
 * sends to itself would take raising beyond them, they are the Runs instead,
 * so raising always stops.
 */
function roundedUpRuns(
	balances: Balances,
	exact: Fraction[],
): Fraction[] | null {
	const { made, short, lacksPerRun } = balances;
	const runs = exact.map((processRuns) => processRuns.ceil());
	/** The whole Runs the Process at `i` needs for what its Stream lacks. */
	const needed = (i: number) => {
		const lacks = lacksAt(balances, i, runs);
		return lacks.isPositive()
			? lacks.dividedBy(at(made, i)).ceil()
			: Fraction.zero;
	};
	const isRaised = (i: number) => needed(i).minus(at(runs, i)).isPositive();
	if (!runs.some((_, i) => isRaised(i))) return runs;

	const enoughExact = exactRuns({
		made,
		short: short.map((lacks, i) =>
			at(lacksPerRun, i).reduce(
				(total, perRun) => (perRun.isPositive() ? total.plus(perRun) : total),
				lacks,
			),
		),
		lacksPerRun,
	});
	if (!enoughExact) return null;
	const enough = enoughExact.map((processRuns) => processRuns.ceil());
	for (let raised = true; raised; ) {
		raised = false;
		for (const i of runs.keys()) {
			if (!isRaised(i)) continue;
			const raisedRuns = needed(i);
			if (raisedRuns.minus(at(enough, i)).isPositive()) return enough;
			runs[i] = raisedRuns;
			raised = true;
		}
	}
	return runs;
}

/**
 * A Loop of the Processes in `group` that can't balance, as its Processes in
 * the direction Items flow, from its first Process in the Flowsheet. `links`
 * lead from each Process to those that draw from its Stream. Each Process's
 * shortest Loop is tried in the Flowsheet's order, and the first one that
 * `cantBalance` on its own is it. When only the group's Loops together can't
 * balance, it is the first of them; when the group has none, the group.
 */
function loopThatCantBalance(
	group: number[],
	links: (from: number) => number[],
	cantBalance: (loop: number[]) => boolean,
): number[] {
	const loops = group.flatMap((start) => {
		const loop = shortestLoop(start, links);
		return loop ? [loop] : [];
	});
	const loop = loops.find(cantBalance) ?? loops[0] ?? group;
	const first = loop.indexOf(Math.min(...loop));
	return [...loop.slice(first), ...loop.slice(0, first)];
}

/**
 * The Processes along the shortest path of `links` from `start` back to it,
 * from `start`; or null when there's none.
 */
function shortestLoop(
	start: number,
	links: (from: number) => number[],
): number[] | null {
	/** The Process each Process reached was first reached from. */
	const reachedFrom = new Map<number, number>();
	const queue = [start];
	for (const from of queue) {
		for (const to of links(from)) {
			if (to === start) {
				const loop = [from];
				for (let step = from; step !== start; ) {
					step = reachedFrom.get(step) ?? start;
					loop.unshift(step);
				}
				return loop;
			}
			if (reachedFrom.has(to)) continue;
			reachedFrom.set(to, from);
			queue.push(to);
		}
	}
	return null;
}

/**
 * The Processes at `starts`, and those their `links` reach, in groups of the
 * Processes whose links lead round to each other: a Process alone when none
 * do. Each group comes before every group its links lead to, and lists its
 * Processes in the Flowsheet's order.
 */
function groupsInOrder(
	starts: number[],
	links: (from: number) => number[],
): number[][] {
	const groups: number[][] = [];
	/** The order in which the search reached each Process. */
	const reached = new Map<number, number>();
	/** The earliest-reached Process each Process leads round to, of those in no group yet. */
	const earliest = new Map<number, number>();
	/** The Processes reached that are in no group yet, latest last. */
	const open: number[] = [];
	const visit = (from: number) => {
		const order = reached.size;
		reached.set(from, order);
		earliest.set(from, order);
		open.push(from);
		for (const to of links(from)) {
			if (!reached.has(to)) visit(to);
			if (!open.includes(to)) continue;
			const lowest = Math.min(
				earliest.get(from) ?? order,
				earliest.get(to) ?? order,
			);
			earliest.set(from, lowest);
		}
		if (earliest.get(from) !== order) return;
		const group = open.splice(open.indexOf(from));
		groups.unshift(group.sort((a, b) => a - b));
	};
	for (const from of starts) if (!reached.has(from)) visit(from);
	return groups;
}

/**
 * The subsets of `members`, fewest first, and those of the same size in the
 * order of `members`.
 */
function* subsetsBySize<T>(members: T[]): Generator<T[]> {
	for (let size = 0; size <= members.length; size++) {
		yield* subsetsOf(members, size);
	}
}

/** The subsets of `members` of `size`, in the order of `members`. */
function* subsetsOf<T>(members: T[], size: number): Generator<T[]> {
	if (size === 0) {
		yield [];
		return;
	}
	for (const [index, member] of members.entries()) {
		for (const rest of subsetsOf(members.slice(index + 1), size - 1)) {
			yield [member, ...rest];
		}
	}
}

/**
 * The `x` with `matrix` × `x` = `values`, by Gaussian elimination; or null
 * when `matrix` is singular, so there isn't exactly one.
 */
function solveLinear(
	matrix: Fraction[][],
	values: Fraction[],
): Fraction[] | null {
	const size = values.length;
	const rows = matrix.map((row, r) => [...row, at(values, r)]);
	for (let column = 0; column < size; column++) {
		const pivotAt = rows.findIndex(
			(row, r) => r >= column && !at(row, column).isZero(),
		);
		if (pivotAt === -1) return null;
		const pivot = at(rows, pivotAt);
		rows[pivotAt] = at(rows, column);
		rows[column] = pivot;
		rows.forEach((row, r) => {
			if (r === column || at(row, column).isZero()) return;
			const factor = at(row, column).dividedBy(at(pivot, column));
			rows[r] = row.map((value, c) => value.minus(factor.times(at(pivot, c))));
		});
	}
	return rows.map((row, r) => at(row, size).dividedBy(at(row, r)));
}

/** All of `amounts` added up. */
function sum(amounts: Fraction[]): Fraction {
	return amounts.reduce((total, amount) => total.plus(amount), Fraction.zero);
}

/** The entry at `index` of `list`, which must have one. */
function at<T>(list: readonly T[], index: number): T {
	const entry = list[index];
	if (entry === undefined) throw new Error(`Nothing at ${index}`);
	return entry;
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
