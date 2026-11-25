import {
	type Bundle,
	drawnStream,
	type Flowsheet,
	type ItemId,
	type Stream,
	streamKey,
	streamsOf,
} from "../bundle";
import { Fraction } from "./fraction";

/** An amount of an Item. */
export interface Amount {
	item: ItemId;
	amount: Fraction;
}

/** An amount of an Item in its Stream numbered `stream`. */
export interface StreamAmount extends Amount, Stream {}

/**
 * An amount of an Item left over: in its Stream numbered `stream`, or in no
 * Stream when it is a Byproduct.
 */
export interface Leftover extends Amount {
	stream?: number;
}

export interface Solution {
	/**
	 * What came of each of the Flowsheet's Processes, in the same order: its
	 * Runs, or the problem that leaves it out of the results. A Process left
	 * out makes nothing and draws nothing, so the Stream it fills is an Input.
	 */
	processes: ProcessResult[];
	/**
	 * What the player has to gather, by Stream: every Stream no Process fills,
	 * even when none of it is drawn.
	 */
	inputs: StreamAmount[];
	/** What the Flowsheet makes beyond what it uses, by Stream. */
	leftovers: Leftover[];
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
	 * The Process is in a Loop, and Loops aren't supported yet. `streams` are
	 * the Loop's Streams, in the direction they flow, starting from the Stream
	 * of the Loop's first Process in the Flowsheet. The last one flows back
	 * into the first.
	 */
	| { kind: "loop"; streams: Stream[] };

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
			.reduce(
				(sum, { amount }) => sum.plus(Fraction.of(amount)),
				Fraction.zero,
			),
	);
	/** The problem of each Process left out of the results. */
	const problems = new Map<number, ProcessProblem>();
	made.forEach((amount, index) => {
		if (amount.isZero()) problems.set(index, { kind: "noLongerMakes" });
	});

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

	/** The Process that fills each Stream, by `streamKey`, of the Processes not left out. */
	const fillers = new Map<string, number>();
	processes.forEach((process, index) => {
		if (problems.has(index)) return;
		const key = streamKey(process);
		if (fillers.has(key)) throw new Error(`Two Processes fill ${key}`);
		fillers.set(key, index);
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
			for (const ingredient of ingredientsOf(index)) {
				const filler = fillers.get(streamKey(ingredient));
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
	/** The Streams `loop`'s Processes fill, in the direction they flow. */
	const loopStreams = (loop: number[]): Stream[] => {
		const first = loop.indexOf(Math.min(...loop));
		const flowing = [...loop.slice(first + 1), ...loop.slice(0, first + 1)];
		return flowing.reverse().map((index) => {
			const { item, stream } = processAt(index).process;
			return { item, stream };
		});
	};
	// Each Loop found is left out, and the search starts again without it.
	let found = orderOrLoop();
	while ("loop" in found) {
		const inLoop = loopStreams(found.loop);
		for (const index of found.loop) {
			problems.set(index, { kind: "loop", streams: inLoop });
			fillers.delete(streamKey(processAt(index).process));
		}
		found = orderOrLoop();
	}
	const { order } = found;

	/** What is drawn from each Stream, by `streamKey`, in the order the Streams are first drawn from. */
	const drawn = new Map<string, StreamAmount>();
	/**
	 * What is left over in each Stream, by `streamKey`, and from each Byproduct,
	 * by Item ID, which has no `#` to be mistaken for a `streamKey`.
	 */
	const leftovers = new Map<string, Leftover>();
	/** Adds `entry` to the entry at `at` in `map`. */
	const add = <T extends Amount>(map: Map<string, T>, at: string, entry: T) => {
		const old = map.get(at);
		map.set(
			at,
			old ? { ...old, amount: old.amount.plus(entry.amount) } : entry,
		);
	};

	for (const { item, stream, amount } of flowsheet.targets) {
		const target = { item, stream, amount: Fraction.of(amount) };
		add(drawn, streamKey(target), target);
	}

	const runs = new Map<number, Fraction>();
	for (const index of order) {
		const { process, recipe } = processAt(index);
		const perRun = made[index] ?? Fraction.zero;
		const { item, stream } = process;
		const needed = drawn.get(streamKey(process))?.amount ?? Fraction.zero;
		const processRuns = needed.dividedBy(perRun).ceil();
		runs.set(index, processRuns);
		const leftover = processRuns.times(perRun).minus(needed);
		add(leftovers, streamKey(process), { item, stream, amount: leftover });
		for (const { item, amount } of recipe.outputs) {
			if (item !== process.item) {
				const byproduct = processRuns.times(Fraction.of(amount));
				add(leftovers, item, { item, amount: byproduct });
			}
		}
		for (const ingredient of ingredientsOf(index)) {
			const { item, stream, amount } = ingredient;
			const total = processRuns.times(Fraction.of(amount));
			add(drawn, streamKey(ingredient), { item, stream, amount: total });
		}
	}

	return {
		processes: processes.map((_, index): ProcessResult => {
			const problem = problems.get(index);
			if (problem) return problem;
			const processRuns = runs.get(index);
			if (!processRuns) throw new Error(`No Runs for Process ${index}`);
			return { kind: "runs", runs: processRuns };
		}),
		inputs: byItem(
			[...drawn].flatMap(([at, input]) => (fillers.has(at) ? [] : [input])),
		),
		leftovers: byItem(
			[...leftovers.values()].filter(({ amount }) => !amount.isZero()),
		),
	};
}

/**
 * `list` with each Item's entries together, in the order the Items first
 * appear: the Item's Streams by number, then any Leftover in no Stream.
 */
function byItem<T extends Leftover>(list: T[]): T[] {
	const items = [...new Set(list.map(({ item }) => item))];
	const place = ({ item }: T) => items.indexOf(item);
	const number = ({ stream }: T) => stream ?? Number.POSITIVE_INFINITY;
	return list.toSorted((a, b) => place(a) - place(b) || number(a) - number(b));
}
