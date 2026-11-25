import {
	type Bundle,
	type Flowsheet,
	type ItemId,
	type Output,
	secondsPer,
	timePerRun,
} from "../bundle";
import { Fraction } from "../fraction";

/** An amount of an Item. */
export interface Amount {
	item: ItemId;
	amount: Fraction;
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
	 * What the player has to gather, by Item: what Byproducts don't cover in
	 * every Stream that no Process fills and that something draws from, even
	 * when that is nothing.
	 */
	inputs: Amount[];
	/** What the Flowsheet makes beyond what it uses, by Item. */
	leftovers: Amount[];
	/**
	 * Every Stream that something draws from, that Byproducts are sent into, or
	 * that a Process the results include fills.
	 */
	streams: StreamAmount[];
}

/** What a Stream carries. */
export interface StreamAmount {
	/** The Stream's Item. For now each Item has one Stream. */
	item: ItemId;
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
	 * The Process is in a Loop, and Loops aren't supported yet. `items` are the
	 * Items of the Loop's Streams, in the direction they flow, starting from the
	 * Stream that the Loop's first Process in the Flowsheet puts into along the
	 * Loop. The last one flows back into the first.
	 */
	| { kind: "loop"; items: ItemId[] }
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

	/** The Process that fills each Stream, of the Processes not left out. */
	const fillers = new Map<ItemId, number>();
	processes.forEach((process, index) => {
		if (problems.has(index)) return;
		if (fillers.has(process.item)) {
			throw new Error(`Two Processes fill the Stream of ${process.item}`);
		}
		fillers.set(process.item, index);
	});
	/** Leaves the Processes of `circle` out of the results with `problem`. */
	const leaveOut = (circle: Link[], problem: ProcessProblem) => {
		for (const { from } of circle) {
			problems.set(from, problem);
			fillers.delete(processAt(from).process.item);
		}
	};

	/** The Streams each Process sends Byproducts into. */
	const sentInto = (index: number) =>
		processAt(index).process.sentByproducts ?? [];
	/** The Streams each Process puts into: the one it fills, and those it sends Byproducts into. */
	const putInto = (index: number) => [
		processAt(index).process.item,
		...sentInto(index),
	];
	/** The Streams each Process draws from. */
	const drawsFrom = (index: number) =>
		processAt(index).recipe.ingredients.map(({ item }) => item);

	// A Loop is a path along which Items flow from Process to Process, through
	// the Streams between them, back to where it started. Each Loop found is
	// left out, and the search starts again without it.
	const drawers = new Map<ItemId, number[]>();
	for (const index of processes.keys()) {
		for (const item of drawsFrom(index)) {
			drawers.set(item, [...(drawers.get(item) ?? []), index]);
		}
	}
	const flow = (from: number) =>
		putInto(from).flatMap((item) =>
			(drawers.get(item) ?? [])
				.filter((to) => !problems.has(to))
				.map((to) => ({ from, to, item })),
		);
	let found = orderOrFindCircle([...fillers.values()], flow);
	while ("circle" in found) {
		// Named from the Loop's first Process in the Flowsheet.
		const { circle } = found;
		const firstProcess = Math.min(...circle.map(({ from }) => from));
		const first = circle.findIndex(({ from }) => from === firstProcess);
		const loop = [...circle.slice(first), ...circle.slice(0, first)];
		leaveOut(circle, { kind: "loop", items: loop.map(({ item }) => item) });
		found = orderOrFindCircle([...fillers.values()], flow);
	}

	// Each Process comes before the Process that fills a Stream it draws from
	// or sends Byproducts into, since that Process's Runs depend on both. When
	// Byproducts make Runs depend on each other, those Processes are left out
	// the same way.
	const dependents = (from: number) =>
		[...drawsFrom(from), ...sentInto(from)].flatMap((item) => {
			const to = fillers.get(item);
			return to === undefined ? [] : [{ from, to, item }];
		});
	let balance = orderOrFindCircle([...fillers.values()], dependents);
	while ("circle" in balance) {
		const { circle } = balance;
		const interdependent = circle.map(({ from }) => from).sort((a, b) => a - b);
		leaveOut(circle, { kind: "interdependent", processes: interdependent });
		balance = orderOrFindCircle([...fillers.values()], dependents);
	}
	const { order } = balance;

	/** What is drawn from each Stream, in the order the Streams are first drawn from. */
	const drawn = new Map<ItemId, Fraction>();
	const leftovers = new Map<ItemId, Fraction>();
	const add = (map: Map<ItemId, Fraction>, item: ItemId, amount: Fraction) =>
		map.set(item, (map.get(item) ?? Fraction.zero).plus(amount));

	for (const { item, amount } of flowsheet.targets) add(drawn, item, amount);

	/** What Byproducts put into each Stream. */
	const supplied = new Map<ItemId, Fraction>();
	/** What is drawn from the Stream of `item` beyond what Byproducts put into it; below 0 when they put in more. */
	const short = (item: ItemId) =>
		(drawn.get(item) ?? Fraction.zero).minus(
			supplied.get(item) ?? Fraction.zero,
		);

	const rateMode = flowsheet.mode === "rate";
	const unitSeconds = Fraction.of(secondsPer[flowsheet.rateUnit]);
	const runs = new Map<number, Fraction>();
	const machines = new Map<number, Fraction>();
	/** What the Process that fills each Stream puts into it. */
	const filled = new Map<ItemId, Fraction>();
	for (const index of order) {
		const { process, recipe } = processAt(index);
		const perRun = made[index] ?? Fraction.zero;
		const needed = short(process.item);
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
		filled.set(process.item, processRuns.times(perRun));
		add(leftovers, process.item, processRuns.times(perRun).minus(needed));
		for (const output of recipe.outputs) {
			if (output.item !== process.item) {
				const sent = process.sentByproducts?.includes(output.item);
				add(
					sent ? supplied : leftovers,
					output.item,
					processRuns.times(outputPerRun(output)),
				);
			}
		}
		for (const { item, amount } of recipe.ingredients) {
			add(drawn, item, processRuns.times(Fraction.of(amount)));
		}
	}

	// In each Stream no Process fills, an Input covers what Byproducts don't,
	// and what they put in beyond what is drawn is left over.
	const inputs = new Map<ItemId, Fraction>();
	for (const item of new Set([...drawn.keys(), ...supplied.keys()])) {
		if (fillers.has(item)) continue;
		const lacking = short(item);
		if (drawn.has(item)) {
			inputs.set(item, lacking.isPositive() ? lacking : Fraction.zero);
		}
		if (!lacking.isPositive()) {
			add(leftovers, item, Fraction.zero.minus(lacking));
		}
	}

	const streams = [
		...new Set([...drawn.keys(), ...supplied.keys(), ...filled.keys()]),
	].map((item): StreamAmount => {
		const putIn = [filled, supplied, inputs].reduce(
			(sum, into) => sum.plus(into.get(item) ?? Fraction.zero),
			Fraction.zero,
		);
		return {
			item,
			putIn,
			leftover: putIn.minus(drawn.get(item) ?? Fraction.zero),
		};
	});

	const list = (entries: Iterable<[ItemId, Fraction]>) =>
		[...entries].map(([item, amount]) => ({ item, amount }));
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
		inputs: list(inputs),
		leftovers: list([...leftovers].filter(([, amount]) => !amount.isZero())),
		streams,
	};
}

/** How much an Output makes per Run. A Chance Output counts at its expected amount. */
function outputPerRun({ amount, chance }: Output): Fraction {
	const always = Fraction.of(amount);
	if (chance === undefined) return always;
	return always.times(Fraction.ofDecimal(chance)).dividedBy(Fraction.of(100));
}

/** A link from the Process at index `from` to the one at `to`, through the Stream of `item`. */
interface Link {
	from: number;
	to: number;
	item: ItemId;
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
