import type { Bundle, Flowsheet, ItemId, Output } from "../bundle";
import { Fraction } from "./fraction";

/** An amount of an Item. */
export interface Amount {
	item: ItemId;
	amount: Fraction;
}

export interface Solution {
	/**
	 * What came of each of the Flowsheet's Processes, in the same order: its
	 * Runs, or the problem that leaves it out of the results. A Process left
	 * out makes nothing and draws nothing, so the Stream it fills is an Input.
	 */
	processes: ProcessResult[];
	/**
	 * What the player has to gather, by Item: every Stream no Process fills,
	 * even when none of it is drawn.
	 */
	inputs: Amount[];
	/** What the Flowsheet makes beyond what it uses, by Item. */
	leftovers: Amount[];
}

export type ProcessResult = { kind: "runs"; runs: Fraction } | ProcessProblem;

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
	 * Item of the Loop's first Process in the Flowsheet. The last one flows
	 * back into the first.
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
 * A Process with a problem is left out, and the rest is solved without it.
 *
 * Loops aren't supported yet, so for now the solver walks from the Targets
 * towards the Inputs, reaching each Process only after every Process that
 * draws from its Stream. One such pass balances every Stream. This is the walk
 * ADR-0003 rejected as the whole design, because it can't solve Loops; Loops
 * (#16) need the balance equations ADR-0003 describes.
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

	/**
	 * The Processes not left out, each before the Processes that fill the
	 * Streams it draws from, found by a depth-first search. Or, when they have
	 * a Loop, the Processes of the first Loop the search meets, each drawing
	 * from the Stream the next one fills and the last from the first one's.
	 */
	const orderOrLoop = (): { order: number[] } | { loop: number[] } => {
		const order: number[] = [];
		const done = new Set<number>();
		/** The Processes being visited, each filling a Stream its predecessor draws from. */
		const path: number[] = [];
		const visit = (index: number): number[] | null => {
			if (done.has(index)) return null;
			const start = path.indexOf(index);
			if (start !== -1) return path.slice(start);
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
		for (const index of fillers.values()) {
			const loop = visit(index);
			if (loop) return { loop };
		}
		return { order };
	};
	/** The Items of the Streams `loop`'s Processes fill, in the direction they flow. */
	const loopItems = (loop: number[]): ItemId[] => {
		const first = loop.indexOf(Math.min(...loop));
		const flowing = [...loop.slice(first + 1), ...loop.slice(0, first + 1)];
		return flowing.reverse().map((index) => processAt(index).process.item);
	};
	// Each Loop found is left out, and the search starts again without it.
	let found = orderOrLoop();
	while ("loop" in found) {
		const items = loopItems(found.loop);
		for (const index of found.loop) {
			problems.set(index, { kind: "loop", items });
			fillers.delete(processAt(index).process.item);
		}
		found = orderOrLoop();
	}
	const { order } = found;

	/** What is drawn from each Stream, in the order the Streams are first drawn from. */
	const drawn = new Map<ItemId, Fraction>();
	const leftovers = new Map<ItemId, Fraction>();
	const add = (map: Map<ItemId, Fraction>, item: ItemId, amount: Fraction) =>
		map.set(item, (map.get(item) ?? Fraction.zero).plus(amount));

	for (const { item, amount } of flowsheet.targets) {
		add(drawn, item, Fraction.of(amount));
	}

	const runs = new Map<number, Fraction>();
	for (const index of order) {
		const { process, recipe } = processAt(index);
		const perRun = made[index] ?? Fraction.zero;
		const needed = drawn.get(process.item) ?? Fraction.zero;
		const processRuns = needed.dividedBy(perRun).ceil();
		runs.set(index, processRuns);
		add(leftovers, process.item, processRuns.times(perRun).minus(needed));
		for (const output of recipe.outputs) {
			if (output.item !== process.item) {
				add(leftovers, output.item, processRuns.times(outputPerRun(output)));
			}
		}
		for (const { item, amount } of recipe.ingredients) {
			add(drawn, item, processRuns.times(Fraction.of(amount)));
		}
	}

	const list = (entries: Iterable<[ItemId, Fraction]>) =>
		[...entries].map(([item, amount]) => ({ item, amount }));
	return {
		processes: processes.map((_, index): ProcessResult => {
			const problem = problems.get(index);
			if (problem) return problem;
			const processRuns = runs.get(index);
			if (!processRuns) throw new Error(`No Runs for Process ${index}`);
			return { kind: "runs", runs: processRuns };
		}),
		inputs: list([...drawn].filter(([item]) => !fillers.has(item))),
		leftovers: list([...leftovers].filter(([, amount]) => !amount.isZero())),
	};
}

/** How much an Output makes per Run. A Chance Output counts at its expected amount. */
function outputPerRun({ amount, chance }: Output): Fraction {
	const always = Fraction.of(amount);
	if (chance === undefined) return always;
	return always.times(Fraction.ofDecimal(chance)).dividedBy(Fraction.of(100));
}
