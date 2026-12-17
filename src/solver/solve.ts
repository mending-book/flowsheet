import {
	type Bundle,
	type Connection,
	carries,
	type Draw,
	type Flowsheet,
	type ItemId,
	type ItemOrTag,
	ingredientKey,
	ingredientsOf,
	isFor,
	type Output,
	type ProcessIngredient,
	type ProcessOutput,
	type Recipe,
	type Stream,
	streamKey,
} from "../bundle";
import { Fraction } from "../fraction";
import { type Linear, solveProgram } from "./lp";

/** An amount of an Item in its Stream numbered `stream`. */
export interface StreamAmount extends Stream {
	amount: Fraction;
}

/** An amount of an Item or a Tag for the Ingredient of it of the Process at index `process`. */
export type IngredientAmount = ProcessIngredient & { amount: Fraction };

/** An amount of an Item at the Output of it of the Process at index `process`. */
export interface OutputAmount extends ProcessOutput {
	amount: Fraction;
}

/** What a Flowsheet comes to: its Runs, Inputs, Leftovers, and Streams. */
export interface Solution {
	/**
	 * What came of each of the Flowsheet's Processes, in the same order: its
	 * Runs, in total or in rate mode per the Flowsheet's rate unit.
	 */
	processes: ProcessResult[];
	/**
	 * What the player has to gather into Streams: in every Stream that
	 * something draws from and nothing puts into, even when that is nothing,
	 * and in every other Stream where the Processes can't cover what is drawn.
	 */
	inputs: StreamAmount[];
	/**
	 * What the player has to gather at Ingredients: all that each Ingredient
	 * that draws from no Stream uses, even when that is nothing. One that is a
	 * Tag gathers the Tag, not one of its Items. In the order of the Processes,
	 * and of each one's Ingredients.
	 */
	gathered: IngredientAmount[];
	/**
	 * What each connection an Ingredient draws carries out of its Stream, in
	 * the order of the Flowsheet's `draws`. A connection that carries nothing
	 * (`carries`) is left out.
	 */
	draws: DrawAmount[];
	/** What the Flowsheet makes beyond what it uses, by Stream. */
	leftovers: StreamAmount[];
	/**
	 * What is left over at Outputs: all that each Output that goes into no
	 * Stream makes, even when that is nothing. In the order of the Processes,
	 * and of each one's Outputs.
	 */
	outputLeftovers: OutputAmount[];
	/** Each of the Flowsheet's Streams, with what it carries. */
	streams: StreamBalance[];
}

/** An amount of an Item that an Ingredient of the Process at index `process` draws from a Stream. */
export interface DrawAmount extends Draw {
	amount: Fraction;
}

/**
 * What a Stream carries. It balances: what is put in equals what is drawn
 * out plus `leftover`.
 */
export interface StreamBalance extends Stream {
	/** What the Processes put into the Stream. */
	made: Fraction;
	/** Everything put into the Stream: by the Processes, and as an Input. */
	putIn: Fraction;
	/** What is put in beyond what is drawn out. */
	leftover: Fraction;
}

/** What a Process comes to: its Runs. */
export interface ProcessResult {
	runs: Fraction;
}

/**
 * Solves a Flowsheet of `bundle`: how many Runs each Process needs, the
 * Inputs, and the Leftovers. Each Stream balances: what goes in equals what
 * is drawn out plus Leftover. An Ingredient that draws from no Stream is
 * gathered, all of it, as if from a Stream of its own that nothing puts into
 * (ADR-0010). An Output that goes into no Stream is left over, all of it, as
 * if into a Stream of its own that nothing draws from (ADR-0012). A
 * connection that no longer fits its Process's Recipe, or a draw for a Tag
 * its Stream's Item has left, carries nothing (`carries`). An Ingredient that
 * is a Tag draws from its Streams, of any of the Tag's Items, as any other
 * that draws from several does (ADR-0014).
 *
 * A fixed Process runs exactly as fixed: in rate mode, as often as makes its
 * fixed rate of its fixed Output. The Targets usually leave many ways to run
 * the other Processes. Of those, the solution is the first that is best in
 * each of these, in turn (ADR-0006):
 *
 * 0. Each fixed Stream gets its amount from its Processes, as near as they
 *    can make it: first the least they fall short of it, then the least they
 *    make beyond it. What they make beyond it is left over, not drawn.
 * 1. Processes cover what they can: a Stream that a Process puts into gets
 *    Input only for what its Processes can't make, as when a Loop uses more
 *    than it makes. The Streams nearer the Targets are covered first, so such
 *    Input goes as far from the Targets as it can.
 * 2. The least Input in all, into Streams and at Ingredients, counting
 *    1000 mB of a fluid as one, and of a Tag by its own unit.
 * 3. The fewest Runs in all.
 * 4. The Process added first covers the need, then the one added next.
 * 5. An Ingredient that draws from several Streams draws from the one it was
 *    connected to first.
 *
 * In total mode Runs are whole numbers, chosen among whole numbers. In rate
 * mode every amount is a rate per the Flowsheet's rate unit. Amounts stay
 * exact fractions throughout.
 */
export function solve(bundle: Bundle, flowsheet: Flowsheet): Solution {
	const { processes, streams, targets } = flowsheet;
	/**
	 * What one Run of each Process draws for each Ingredient, by its
	 * `ingredientKey`, and makes of each Item.
	 */
	const perRun = processes.map((process, index) => {
		const recipe = bundle.recipes[process.recipe];
		if (!recipe) throw new Error(`No Recipe for Process ${index}`);
		const ingredients = new Map(
			ingredientsOf(recipe).map((of) => [
				ingredientKey(of),
				{ of, amount: usedPerRun(recipe, of) },
			]),
		);
		const outputs = new Map<ItemId, Fraction>();
		for (const output of recipe.outputs) {
			addTo(outputs, output.item, outputPerRun(output));
		}
		return { recipe, ingredients, outputs };
	});
	const perRunAt = (process: number) => {
		const entry = perRun[process];
		if (!entry) throw new Error(`No Process ${process}`);
		return entry;
	};
	/** How much a Run of its Process draws for the Ingredient `draw` is for. */
	const drawnPerRun = (draw: Draw) =>
		perRunAt(draw.process).ingredients.get(ingredientKey(draw))?.amount ??
		Fraction.zero;
	/** The connections that carry anything. */
	const draws = flowsheet.draws.filter((draw) =>
		carries(bundle.tags, perRunAt(draw.process).recipe, "draws", draw),
	);
	const puts = flowsheet.puts.filter((put) =>
		carries(bundle.tags, perRunAt(put.process).recipe, "puts", put),
	);
	/** Each Ingredient that draws from no Stream, and how much a Run uses of it. */
	const gatheredPerRun: IngredientAmount[] = [];
	/** Each Output that goes into no Stream, and how much a Run makes of it. */
	const leftOverPerRun: OutputAmount[] = [];
	perRun.forEach(({ ingredients, outputs }, process) => {
		for (const { of, amount } of ingredients.values()) {
			const ingredient = { process, ...of };
			if (!draws.some((draw) => isFor(draw, ingredient))) {
				gatheredPerRun.push({ ...ingredient, amount });
			}
		}
		for (const [item, amount] of outputs) {
			if (!puts.some((put) => isFor(put, { process, item }))) {
				leftOverPerRun.push({ process, item, amount });
			}
		}
	});

	// The variables: each Process's Runs; what an Ingredient that draws from
	// several Streams draws from each; and each Stream's Input and Leftover.
	let variables = processes.length;
	const runsOf = (process: number) => process;
	/** The variable of each connection an Ingredient shares with others, by its index in `draws`. */
	const shares = new Map<number, number>();
	draws.forEach((draw, index) => {
		const others = draws.filter((other) => isFor(other, draw));
		if (others.length > 1) shares.set(index, variables++);
	});
	const firstOfStreams = variables;
	const inputOf = (stream: number) => firstOfStreams + 2 * stream;
	const leftoverOf = (stream: number) => firstOfStreams + 2 * stream + 1;
	variables += 2 * streams.length;
	/**
	 * The variables of each fixed Stream, by its index: how much its Processes
	 * put in short of its amount, and beyond it.
	 */
	const fixedStreams = new Map<number, { short: number; over: number }>();
	streams.forEach(({ fixed }, s) => {
		if (fixed) fixedStreams.set(s, { short: variables++, over: variables++ });
	});

	const indexOf = new Map(streams.map((stream, i) => [streamKey(stream), i]));
	const streamAt = (stream: Stream) => {
		const index = indexOf.get(streamKey(stream));
		if (index === undefined) throw new Error(`No Stream ${streamKey(stream)}`);
		return index;
	};
	const one = Fraction.of(1);

	// Each Stream balances: what is put in, less what is drawn, plus Input,
	// less Leftover, is what the Targets take.
	const balances = streams.map((_, s) => {
		const expression: Linear = new Map([
			[inputOf(s), one],
			[leftoverOf(s), Fraction.of(-1)],
		]);
		return { expression, value: Fraction.zero };
	});
	const balanceOf = (stream: Stream) => {
		const balance = balances[streamAt(stream)];
		if (!balance) throw new Error(`No balance for ${streamKey(stream)}`);
		return balance;
	};
	for (const target of targets) {
		const balance = balanceOf(target);
		balance.value = balance.value.plus(target.amount);
	}
	for (const put of puts) {
		const amount = perRunAt(put.process).outputs.get(put.item) ?? Fraction.zero;
		addTo(balanceOf(put).expression, runsOf(put.process), amount);
	}
	/** The rows that make an Ingredient's shares add up to what it draws. */
	const shareRows = new Map<string, Linear>();
	draws.forEach((draw, index) => {
		const amount = drawnPerRun(draw);
		const share = shares.get(index);
		const { expression } = balanceOf(draw);
		if (share === undefined) {
			addTo(expression, runsOf(draw.process), Fraction.zero.minus(amount));
			return;
		}
		addTo(expression, share, Fraction.of(-1));
		const key = `${draw.process} ${ingredientKey(draw)}`;
		const row = shareRows.get(key) ?? new Map([[runsOf(draw.process), amount]]);
		shareRows.set(key, addTo(row, share, Fraction.of(-1)));
	});
	// A fixed Stream gets its amount from its Processes, as near as they can
	// make it: what they put in, plus what they fall short, less what they put
	// in beyond it, is its amount. What they put in beyond it doesn't go to what
	// is drawn from the Stream: it is left over.
	const fixedRows = [...fixedStreams].map(([s, { short, over }]) => {
		const stream = streams[s];
		if (!stream?.fixed) throw new Error(`No fixed Stream ${s}`);
		const expression: Linear = new Map([
			[short, one],
			[over, Fraction.of(-1)],
		]);
		for (const put of puts) {
			if (streamKey(put) !== streamKey(stream)) continue;
			const amount =
				perRunAt(put.process).outputs.get(put.item) ?? Fraction.zero;
			addTo(expression, runsOf(put.process), amount);
		}
		addTo(balanceOf(stream).expression, over, Fraction.of(-1));
		return { expression, value: stream.fixed };
	});

	// In total mode, once Runs are whole, each Stream's Input comes in steps of
	// one over the least common denominator of what its Processes put in and
	// draw per Run and what its Targets take. Each Input variable counts those
	// steps, so the search can branch on Inputs too: rounding Runs up alone can
	// go on without end, as in a Loop that makes only what it uses. A Stream
	// that an Ingredient shares with other Streams has no such step.
	const totalMode = flowsheet.mode === "total";
	const sharing = new Set(
		draws.filter((_, index) => shares.has(index)).map(streamKey),
	);
	const stepped = (s: number) => {
		const stream = streams[s];
		return totalMode && !!stream && !sharing.has(streamKey(stream));
	};
	const steps = balances.map(({ expression, value }, s) => {
		if (!stepped(s)) return one;
		let denominator = value.denominator;
		for (const [variable, coefficient] of expression) {
			if (variable < processes.length) {
				denominator = lcm(denominator, coefficient.denominator);
			}
		}
		const step = one.dividedBy(Fraction.of(Number(denominator)));
		expression.set(inputOf(s), step);
		return step;
	});
	const stepOf = (stream: number) => steps[stream] ?? one;
	/** The Input in the Stream at `stream`, from the steps its variable counts. */
	const inputAt = (stream: number) =>
		solved(inputOf(stream)).times(stepOf(stream));

	const covered = new Set(puts.map(streamKey));
	/** What one of `of` counts for as Input: of an Item or a Tag, by its own unit. */
	const weightOf = (of: ItemOrTag) => {
		const counted =
			"tag" in of
				? bundle.tags.find(({ id }) => id === of.tag)
				: bundle.items.find(({ id }) => id === of.item);
		return counted?.unit === "mB" ? one.dividedBy(Fraction.of(1000)) : one;
	};
	/** The Input of each of `of`, each by what one of its Items counts for. */
	const inputOfAll = (of: Stream[]): Linear =>
		new Map(
			of.map((stream) => {
				const s = streamAt(stream);
				return [inputOf(s), weightOf(stream).times(stepOf(s))];
			}),
		);
	const allRuns = processes.map((_, p) => runsOf(p));
	const levels = distancesFromTargets(flowsheet, draws, puts);
	/** How far the Streams a Process puts into are from the Targets, at the nearest. */
	const distanceOf = (process: number) => {
		const into = new Set(
			puts.filter((put) => put.process === process).map(streamKey),
		);
		const level = levels.findIndex((streams) =>
			streams.some((stream) => into.has(streamKey(stream))),
		);
		return level === -1 ? levels.length : level;
	};
	// The search rounds the Runs nearest the Targets first: rounding them
	// settles what the Processes behind them need.
	const runsByDistance = allRuns.toSorted(
		(a, b) => distanceOf(a) - distanceOf(b),
	);
	/** The `which` variable of each fixed Stream, each by what one of its Items counts for. */
	const ofFixed = (which: "short" | "over"): Linear =>
		new Map(
			[...fixedStreams].map(([s, variables]) => {
				const stream = streams[s];
				if (!stream) throw new Error(`No Stream ${s}`);
				return [variables[which], weightOf(stream)];
			}),
		);
	/** All Input, into Streams and at Ingredients, each by what one of its Item or Tag counts for. */
	const allInput = gatheredPerRun.reduce(
		(all, gathered) =>
			addTo(
				all,
				runsOf(gathered.process),
				weightOf(gathered).times(gathered.amount),
			),
		inputOfAll(streams),
	);
	const objectives: Linear[] = [
		ofFixed("short"),
		ofFixed("over"),
		...levels.map((level) =>
			inputOfAll(level.filter((stream) => covered.has(streamKey(stream)))),
		),
		allInput,
		new Map(allRuns.map((runs) => [runs, one])),
		...allRuns.map((runs): Linear => new Map([[runs, Fraction.of(-1)]])),
		...[...shares.values()].map(
			(share): Linear => new Map([[share, Fraction.of(-1)]]),
		),
	];

	/**
	 * The Runs the player fixed the Process at `index` at: in rate mode, those
	 * that make its fixed rate of its fixed Output. Null when it isn't fixed, or
	 * its Recipe makes none of that Output.
	 */
	const fixedRuns = (index: number) => {
		const fixed = processes[index]?.fixed;
		if (!fixed) return null;
		if ("runs" in fixed) return fixed.runs;
		const perRunMade = perRunAt(index).outputs.get(fixed.output);
		return perRunMade?.isPositive() ? fixed.rate.dividedBy(perRunMade) : null;
	};

	const x = solveProgram({
		variables,
		rows: [
			...balances,
			...[...shareRows.values()].map((expression) => ({
				expression,
				value: Fraction.zero,
			})),
			...fixedRows,
			...processes.flatMap((_, p) => {
				const runs = fixedRuns(p);
				return runs
					? [{ expression: new Map([[runsOf(p), one]]), value: runs }]
					: [];
			}),
		],
		objectives,
		whole: [
			...streams.flatMap((stream, s) =>
				stepped(s) && covered.has(streamKey(stream)) ? [inputOf(s)] : [],
			),
			...(totalMode ? runsByDistance : []),
		],
		roundedFirst: totalMode ? allRuns : [],
	});
	/** The value of `variable` in the solution. */
	const solved = (variable: number) => x[variable] ?? Fraction.zero;

	/** What is left over in the Stream at `s`: with a fixed amount, also what its Processes put in beyond it. */
	const leftoverAt = (s: number) => {
		const over = fixedStreams.get(s)?.over;
		const leftover = solved(leftoverOf(s));
		return over === undefined ? leftover : leftover.plus(solved(over));
	};
	const drawn = new Set([...targets, ...draws].map(streamKey));
	const ordered = byItem(streams);
	const amountsOf = (of: (stream: number) => Fraction) =>
		ordered.map((stream) => ({ ...stream, amount: of(streamAt(stream)) }));
	return {
		processes: processes.map(
			(_, index): ProcessResult => ({ runs: solved(runsOf(index)) }),
		),
		inputs: amountsOf(inputAt).filter(
			(input) =>
				input.amount.isPositive() ||
				(drawn.has(streamKey(input)) && !covered.has(streamKey(input))),
		),
		gathered: gatheredPerRun.map((gathered) => ({
			...gathered,
			amount: solved(runsOf(gathered.process)).times(gathered.amount),
		})),
		leftovers: amountsOf(leftoverAt).filter(({ amount }) =>
			amount.isPositive(),
		),
		outputLeftovers: leftOverPerRun.map(({ process, item, amount }) => ({
			process,
			item,
			amount: solved(runsOf(process)).times(amount),
		})),
		draws: draws.map((draw, index): DrawAmount => {
			const share = shares.get(index);
			const amount =
				share === undefined
					? solved(runsOf(draw.process)).times(drawnPerRun(draw))
					: solved(share);
			return { ...draw, amount };
		}),
		streams: ordered.map((stream): StreamBalance => {
			const key = streamKey(stream);
			const made = puts
				.filter((put) => streamKey(put) === key)
				.reduce(
					(total, put) =>
						total.plus(
							solved(runsOf(put.process)).times(
								perRunAt(put.process).outputs.get(put.item) ?? Fraction.zero,
							),
						),
					Fraction.zero,
				);
			return {
				...stream,
				made,
				putIn: made.plus(inputAt(streamAt(stream))),
				leftover: leftoverAt(streamAt(stream)),
			};
		}),
	};
}

/** Adds `amount` to what `map` has at `key`. */
function addTo<K>(
	map: Map<K, Fraction>,
	key: K,
	amount: Fraction,
): Map<K, Fraction> {
	return map.set(key, (map.get(key) ?? Fraction.zero).plus(amount));
}

/**
 * How much of `item` a Run of `recipe` makes, adding up its Outputs of the
 * Item. A Chance Output counts at its expected amount.
 */
export function madePerRun(recipe: Recipe, item: ItemId): Fraction {
	return recipe.outputs
		.filter((output) => output.item === item)
		.reduce((made, output) => made.plus(outputPerRun(output)), Fraction.zero);
}

/** How much of the Item or Tag `of` a Run of `recipe` uses, adding up its Ingredients of it. */
export function usedPerRun(recipe: Recipe, of: ItemOrTag): Fraction {
	return recipe.ingredients
		.filter((ingredient) => ingredientKey(ingredient) === ingredientKey(of))
		.reduce(
			(used, { amount }) => used.plus(Fraction.of(amount)),
			Fraction.zero,
		);
}

/** How much an Output makes per Run. A Chance Output counts at its expected amount. */
function outputPerRun({ amount, chance }: Output): Fraction {
	const always = Fraction.of(amount);
	if (chance === undefined) return always;
	return always.times(Fraction.ofDecimal(chance)).dividedBy(Fraction.of(100));
}

/**
 * The Streams that the Targets reach through `draws` and `puts`, by how far
 * they are from the Targets: first those the Targets take from, then those
 * the Processes that put into them draw from, and so on.
 */
function distancesFromTargets(
	flowsheet: Flowsheet,
	draws: Connection[],
	puts: Connection[],
): Stream[][] {
	const levels: Stream[][] = [];
	const reached = new Set<string>();
	let level: Stream[] = flowsheet.targets.filter((target) => {
		const key = streamKey(target);
		if (reached.has(key)) return false;
		reached.add(key);
		return true;
	});
	while (level.length > 0) {
		levels.push(level.map(({ item, stream }) => ({ item, stream })));
		const keys = new Set(level.map(streamKey));
		const next: Stream[] = [];
		for (const put of puts) {
			if (!keys.has(streamKey(put))) continue;
			for (const draw of draws) {
				const key = streamKey(draw);
				if (draw.process !== put.process || reached.has(key)) continue;
				reached.add(key);
				next.push(draw);
			}
		}
		level = next;
	}
	return levels;
}

function lcm(a: bigint, b: bigint): bigint {
	let [x, y] = [a, b];
	while (y !== 0n) [x, y] = [y, x % y];
	return (a / x) * b;
}

/** `streams` with each Item's Streams together, by number, and the Items in the order they first appear. */
function byItem(streams: Stream[]): Stream[] {
	const items = [...new Set(streams.map(({ item }) => item))];
	return streams
		.map(({ item, stream }) => ({ item, stream }))
		.toSorted(
			(a, b) =>
				items.indexOf(a.item) - items.indexOf(b.item) || a.stream - b.stream,
		);
}
