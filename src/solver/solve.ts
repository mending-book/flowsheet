import type { Bundle, Flowsheet, ItemId } from "../bundle";
import { Fraction } from "./fraction";

/** An amount of an Item. */
export interface Amount {
	item: ItemId;
	amount: Fraction;
}

/** What a Stream carries. */
export interface StreamAmount {
	/** The Stream's Item. For now each Item has one Stream. */
	item: ItemId;
	/** Everything put into the Stream: by the Process that fills it, or as an Input. */
	putIn: Fraction;
	/** What is put in beyond what is drawn out. */
	leftover: Fraction;
}

/** A Flowsheet that could be solved, and its amounts. */
export interface Solved {
	ok: true;
	/** The Runs of each of the Flowsheet's Processes, in the same order. */
	runs: Fraction[];
	/**
	 * What the player has to gather, by Item: every Stream no Process
	 * fills, even when none of it is drawn.
	 */
	inputs: Amount[];
	/** What the Flowsheet makes beyond what it uses, by Item. */
	leftovers: Amount[];
	/** Every Stream of the Flowsheet: each one drawn from, then each one only filled. */
	streams: StreamAmount[];
}

export type Solution = Solved | { ok: false; error: SolveError };

export type SolveError =
	/**
	 * The Process at index `process` was added to fill the Stream of an Item
	 * its Recipe no longer makes, because the player edited the Recipe.
	 */
	| { kind: "noLongerMakes"; process: number }
	/**
	 * Loops aren't supported yet. `items` are the Items of the Loop's Streams,
	 * in the direction they flow, starting from the Item of the Loop's first
	 * Process in the Flowsheet. The last one flows back into the first.
	 */
	| { kind: "loop"; items: ItemId[] };

/**
 * Solves a Flowsheet of `bundle` in total mode: how many Runs each Process
 * needs, the Inputs, and the Leftovers. Each Stream balances: what goes in
 * equals what is drawn out plus Leftover.
 *
 * Runs are whole numbers, rounded up as it goes: a Process's rounded-up Runs
 * decide how much it draws from the Streams that feed it (ADR-0003).
 *
 * Loops aren't supported yet and give an error, so for now the solver walks
 * from the Targets towards the Inputs, reaching each Process only after every
 * Process that draws from its Stream. One such pass balances every Stream.
 * This is the walk ADR-0003 rejected as the whole design, because it can't
 * solve Loops; Loops (#16) need the balance equations ADR-0003 describes.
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
			.reduce(
				(sum, { amount }) => sum.plus(Fraction.of(amount)),
				Fraction.zero,
			),
	);
	const broken = made.findIndex((amount) => amount.isZero());
	if (broken !== -1) {
		return { ok: false, error: { kind: "noLongerMakes", process: broken } };
	}

	/** The Process that fills each Stream. */
	const fillers = new Map<ItemId, number>();
	processes.forEach((process, index) => {
		if (fillers.has(process.item)) {
			throw new Error(`Two Processes fill the Stream of ${process.item}`);
		}
		fillers.set(process.item, index);
	});

	// Each Process comes before the Processes that fill the Streams it draws
	// from. A depth-first search finds that order, or a Loop.
	const order: number[] = [];
	const done = new Set<number>();
	/** The Processes being visited, each filling a Stream its predecessor draws from. */
	const path: number[] = [];
	const visit = (index: number): ItemId[] | null => {
		if (done.has(index)) return null;
		const start = path.indexOf(index);
		if (start !== -1) return loopItems(path.slice(start));
		path.push(index);
		for (const { item } of processAt(index).recipe.ingredients) {
			const filler = fillers.get(item);
			const loop = filler === undefined ? null : visit(filler);
			if (loop) return loop;
		}
		path.pop();
		done.add(index);
		order.unshift(index);
		return null;
	};
	/**
	 * The Items of a Loop of `loop` Processes, where each Process draws from the
	 * Stream the next one fills and the last draws from the first one's Stream.
	 */
	const loopItems = (loop: number[]): ItemId[] => {
		const first = loop.indexOf(Math.min(...loop));
		const flowing = [...loop.slice(first + 1), ...loop.slice(0, first + 1)];
		return flowing.reverse().map((index) => processAt(index).process.item);
	};
	for (const index of processes.keys()) {
		const loop = visit(index);
		if (loop) return { ok: false, error: { kind: "loop", items: loop } };
	}

	/** What is drawn from each Stream, in the order the Streams are first drawn from. */
	const drawn = new Map<ItemId, Fraction>();
	const leftovers = new Map<ItemId, Fraction>();
	const add = (map: Map<ItemId, Fraction>, item: ItemId, amount: Fraction) =>
		map.set(item, (map.get(item) ?? Fraction.zero).plus(amount));

	for (const { item, amount } of flowsheet.targets) {
		add(drawn, item, Fraction.of(amount));
	}

	const runs: Fraction[] = processes.map(() => Fraction.zero);
	/** What each Process puts into the Stream it fills, and how much of that is left over. */
	const filled = new Map<ItemId, Omit<StreamAmount, "item">>();
	for (const index of order) {
		const { process, recipe } = processAt(index);
		const perRun = made[index] ?? Fraction.zero;
		const needed = drawn.get(process.item) ?? Fraction.zero;
		const processRuns = needed.dividedBy(perRun).ceil();
		runs[index] = processRuns;
		const putIn = processRuns.times(perRun);
		const leftover = putIn.minus(needed);
		filled.set(process.item, { putIn, leftover });
		add(leftovers, process.item, leftover);
		for (const { item, amount } of recipe.outputs) {
			if (item !== process.item) {
				add(leftovers, item, processRuns.times(Fraction.of(amount)));
			}
		}
		for (const { item, amount } of recipe.ingredients) {
			add(drawn, item, processRuns.times(Fraction.of(amount)));
		}
	}

	const streams = [...new Set([...drawn.keys(), ...fillers.keys()])].map(
		(item): StreamAmount => ({
			item,
			// An Input covers exactly what is drawn.
			...(filled.get(item) ?? {
				putIn: drawn.get(item) ?? Fraction.zero,
				leftover: Fraction.zero,
			}),
		}),
	);

	const list = (entries: Iterable<[ItemId, Fraction]>) =>
		[...entries].map(([item, amount]) => ({ item, amount }));
	return {
		ok: true,
		runs,
		inputs: list([...drawn].filter(([item]) => !fillers.has(item))),
		leftovers: list([...leftovers].filter(([, amount]) => !amount.isZero())),
		streams,
	};
}
