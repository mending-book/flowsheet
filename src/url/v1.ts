import {
	type Bundle,
	type Connection,
	connectUnconnected,
	type Flowsheet,
	type FlowsheetStream,
	fixFits,
	type Item,
	type ItemId,
	isAmount,
	isChance,
	isItemId,
	type Mode,
	makes,
	modes,
	type Output,
	type Process,
	type RateUnit,
	rateUnits,
	type Stream,
	streamKey,
	type Unit,
	withoutLooseStreams,
} from "../bundle";
import { Fraction } from "../fraction";
import { deflateRaw, fromBase64Url, inflateRaw, toBase64Url } from "./bytes";

/**
 * URL format version 1 (not frozen yet): the compact JSON form below,
 * compressed with raw DEFLATE (ADR-0005), written as base64url.
 *
 * Each Item ID is listed once, and Recipes and Flowsheets refer to Items by
 * their index in that list. Processes refer to Recipes by their index in
 * `recipes`. Amounts that can be fractions are written as `Fraction.toString`
 * writes them, in lowest terms, such as `"3"` or `"7/2"`.
 */
type Compact = {
	/**
	 * [Item ID, display name, unit, chosen Recipe]: the unit "mB" for an Item
	 * counted in mB, and the index of the Recipe the player chose most recently
	 * to make the Item. Entries at the end that the Item lacks are left off, and
	 * one it lacks before an entry it has is null: pieces, or no choice.
	 */
	items: (
		| [ItemId, string]
		| [ItemId, string, "mB"]
		| [ItemId, string, "mB" | null, number]
	)[];
	/**
	 * [Machine, Ingredients, Outputs, time per Run in seconds], each Ingredient
	 * [Item index, amount] and each Output [Item index, amount], with a third
	 * entry for a Chance Output: its chance in percent. A Recipe without a time
	 * per Run leaves it out.
	 */
	recipes: (
		| [string, [number, number][], CompactOutput[]]
		| [string, [number, number][], CompactOutput[], string]
	)[];
	/**
	 * [name, Streams, Targets, Processes, draws, puts, mode, rate unit]: the
	 * graph of the Flowsheet (ADR-0006). Each Stream is [Item index, Stream
	 * number, fixed amount], and Targets and connections refer to Streams by
	 * their index in that list. Each Target is [Stream index, amount]; each
	 * Process is [Recipe index, its own time per Run in seconds, fixed amount,
	 * fixed Output], the fixed amount being its Runs in total mode and the rate
	 * of the Output whose Item index follows in rate mode; and each connection
	 * is [Process index, Stream index]: in draws, the Process draws an
	 * Ingredient from the Stream, and in puts, it puts an Output into it.
	 * Entries at the end that a Stream or Process lacks are left off, and a time
	 * per Run it lacks before a fixed amount is null.
	 */
	flowsheets: [
		string,
		([number, number] | [number, number, string])[],
		[number, string][],
		(
			| [number]
			| [number, string]
			| [number, string | null, string]
			| [number, string | null, string, number]
		)[],
		[number, number][],
		[number, number][],
		Mode,
		RateUnit,
	][];
};

/** An Output: [Item index, amount], or [Item index, amount, chance in percent]. */
type CompactOutput = [number, number] | [number, number, number];

/** Writes `bundle` in format version 1, without the version. */
export async function encodeV1(bundle: Bundle): Promise<string> {
	const indexes = new Map(bundle.items.map((item, i) => [item.id, i]));
	const indexOf = (id: ItemId) => {
		const index = indexes.get(id);
		if (index === undefined) throw new Error(`The Bundle has no Item ${id}`);
		return index;
	};
	const compact: Compact = {
		items: bundle.items.map(
			({ id, name, unit, chosenRecipe }): Compact["items"][number] => {
				const mB = unit === "mB" ? "mB" : null;
				if (chosenRecipe !== undefined) return [id, name, mB, chosenRecipe];
				return mB ? [id, name, mB] : [id, name];
			},
		),
		recipes: bundle.recipes.map((recipe) => {
			const ingredients = recipe.ingredients.map(
				({ item, amount }): [number, number] => [indexOf(item), amount],
			);
			const outputs = recipe.outputs.map(
				({ item, amount, chance }): CompactOutput =>
					chance === undefined
						? [indexOf(item), amount]
						: [indexOf(item), amount, chance],
			);
			return recipe.timePerRun
				? [recipe.machine, ingredients, outputs, `${recipe.timePerRun}`]
				: [recipe.machine, ingredients, outputs];
		}),
		flowsheets: bundle.flowsheets.map((flowsheet) => {
			const streamIndexes = new Map(
				flowsheet.streams.map((stream, i) => [streamKey(stream), i]),
			);
			const streamIndexOf = (stream: Stream) => {
				const index = streamIndexes.get(streamKey(stream));
				if (index === undefined) {
					throw new Error(`The Flowsheet has no Stream ${streamKey(stream)}`);
				}
				return index;
			};
			const connections = (list: Connection[]) =>
				list.map((connection): [number, number] => [
					connection.process,
					streamIndexOf(connection),
				]);
			return [
				flowsheet.name,
				flowsheet.streams.map(
					({
						item,
						stream,
						fixed,
					}): [number, number] | [number, number, string] =>
						fixed
							? [indexOf(item), stream, `${fixed}`]
							: [indexOf(item), stream],
				),
				flowsheet.targets.map((target): [number, string] => [
					streamIndexOf(target),
					`${target.amount}`,
				]),
				flowsheet.processes.map(
					({
						recipe,
						timePerRun,
						fixed,
					}): Compact["flowsheets"][number][3][number] => {
						const time = timePerRun ? `${timePerRun}` : null;
						if (fixed && "runs" in fixed) {
							return [recipe, time, `${fixed.runs}`];
						}
						if (fixed) {
							return [recipe, time, `${fixed.rate}`, indexOf(fixed.output)];
						}
						return time === null ? [recipe] : [recipe, time];
					},
				),
				connections(flowsheet.draws),
				connections(flowsheet.puts),
				flowsheet.mode,
				flowsheet.rateUnit,
			];
		}),
	};
	const json = new TextEncoder().encode(JSON.stringify(compact));
	return toBase64Url(await deflateRaw(json));
}

/** Reads a Bundle written in format version 1. Throws when `payload` isn't one. */
export async function decodeV1(payload: string): Promise<Bundle> {
	const bytes = await inflateRaw(fromBase64Url(payload));
	const compact = asRecord(
		JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
	);

	const listed = asList(compact.items).map((entry) => {
		const [id, name, unit, chosenRecipe] = asList(entry);
		return {
			id: asItemId(id),
			name: asText(name),
			unit: asUnit(unit),
			chosenRecipe,
		};
	});
	const ids = listed.map((item) => item.id);
	if (new Set(ids).size !== ids.length) fail("An Item ID is listed twice");

	/** An Ingredient, or an Output without its chance: [Item index, amount]. */
	const asItemAmount = (entry: unknown) => {
		const [index, amount] = asList(entry);
		return { item: asListedItem(ids, index), amount: asAmount(amount) };
	};
	/** An Output: [Item index, amount], or [Item index, amount, chance]. */
	const asOutput = (entry: unknown): Output => {
		const [, , chance] = asList(entry);
		const output = asItemAmount(entry);
		return chance === undefined
			? output
			: { ...output, chance: asChance(chance) };
	};
	/** The Ingredients or the Outputs of a Recipe: one or more of `asEntry`. */
	const asOneOrMore = <T>(value: unknown, asEntry: (entry: unknown) => T) => {
		const list = asList(value).map(asEntry);
		if (list.length === 0) fail("A Recipe has no Ingredients or no Outputs");
		return list;
	};
	const recipes = asList(compact.recipes).map((entry) => {
		const [machine, ingredients, outputs, timePerRun] = asList(entry);
		return {
			machine: asText(machine),
			ingredients: asOneOrMore(ingredients, asItemAmount),
			outputs: asOneOrMore(outputs, asOutput),
			...asOptionalTimePerRun(timePerRun),
		};
	});

	const items = listed.map(({ id, name, unit, chosenRecipe }): Item => {
		if (chosenRecipe === undefined || chosenRecipe === null) {
			return { id, name, unit };
		}
		const index = asListedRecipe(recipes, chosenRecipe);
		const recipe = recipes[index];
		// The app forgets a chosen Recipe that no longer makes its Item, so a URL
		// can only have one if a later app version edits Recipes another way.
		// Forgetting it here too keeps such a URL opening (ADR-0004).
		return recipe && makes(recipe, id)
			? { id, name, unit, chosenRecipe: index }
			: { id, name, unit };
	});

	const flowsheets = asList(compact.flowsheets).map((entry): Flowsheet => {
		const [
			name,
			streamList,
			targetList,
			processList,
			drawList,
			putList,
			mode,
			rateUnit,
		] = asList(entry);
		const streams = asList(streamList).map((stream): FlowsheetStream => {
			const [item, number, fixed] = asList(stream);
			return {
				item: asListedItem(ids, item),
				stream: asStreamNumber(number),
				...asOptionalFixed(fixed),
			};
		});
		const keys = streams.map(streamKey);
		if (new Set(keys).size !== keys.length) fail("A Stream is listed twice");
		const processes = asList(processList).map((process): Process => {
			const [recipe, timePerRun, fixed, output] = asList(process);
			return {
				recipe: asListedRecipe(recipes, recipe),
				...asOptionalTimePerRun(
					timePerRun === null && fixed !== undefined ? undefined : timePerRun,
				),
				...(fixed === undefined
					? {}
					: {
							fixed:
								output === undefined
									? { runs: asNonNegative(fixed) }
									: {
											output: asListedItem(ids, output),
											rate: asNonNegative(fixed),
										},
						}),
			};
		});
		const asConnections = (list: unknown) => {
			const connections = asList(list).map((connection): Connection => {
				const [process, stream] = asList(connection);
				return {
					process: asIndex(process, processes.length, "a listed Process"),
					...asListedStream(streams, stream),
				};
			});
			const named = connections.map((c) => `${c.process} ${streamKey(c)}`);
			if (new Set(named).size !== named.length) {
				fail("A connection is listed twice");
			}
			return connections;
		};
		const puts = asConnections(putList);
		const outputs = puts.map(({ process, item }) => `${process} ${item}`);
		if (new Set(outputs).size !== outputs.length) {
			fail("An Output goes into two Streams");
		}
		const flowsheet: Flowsheet = {
			name: asText(name),
			mode: asOneOf(mode, modes),
			rateUnit: asOneOf(rateUnit, rateUnits),
			targets: asList(targetList).map((target) => {
				const [stream, amount] = asList(target);
				return {
					...asListedStream(streams, stream),
					amount: asPositive(amount),
				};
			}),
			streams,
			processes,
			draws: asConnections(drawList),
			puts,
		};
		if (
			flowsheet.mode === "total" &&
			!flowsheet.targets.every(({ amount }) => amount.isWhole())
		) {
			fail("A Target in total mode isn't a whole number");
		}
		// The app fixes a Process at whole Runs in total mode, and at the rate
		// of an Output its Recipe makes in rate mode (ADR-0007).
		for (const { recipe, fixed } of processes) {
			const used = recipes[recipe];
			if (fixed && used && !fixFits(flowsheet.mode, fixed, used)) {
				fail("A Process is fixed in a way that doesn't fit it");
			}
		}
		const putInto = new Set(puts.map(streamKey));
		for (const stream of streams) {
			if (!stream.fixed) continue;
			if (!putInto.has(streamKey(stream))) {
				fail("A Stream no Process puts into is fixed");
			}
			if (flowsheet.mode === "total" && !stream.fixed.isWhole()) {
				fail("A fixed Stream in total mode isn't a whole number");
			}
		}
		// The app connects every Ingredient and Output of a Process, and a Stream
		// goes once nothing connects to it. A Flowsheet is read as it is stored,
		// never by guessing a connection it lacks, such as the first Stream of an
		// Ingredient's Item.
		if (connectUnconnected(flowsheet, recipes) !== flowsheet) {
			fail("An Ingredient or an Output of a Process isn't connected");
		}
		if (withoutLooseStreams(flowsheet) !== flowsheet) {
			fail("A Stream has no connection and no Target");
		}
		return flowsheet;
	});

	return { items, recipes, flowsheets };
}

function fail(reason: string): never {
	throw new Error(reason);
}

function asRecord(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		fail("Expected an object");
	}
	return value as Record<string, unknown>;
}

function asList(value: unknown): unknown[] {
	if (!Array.isArray(value)) fail("Expected a list");
	return value;
}

function asText(value: unknown): string {
	if (typeof value !== "string") fail("Expected text");
	return value;
}

function asOneOf<T extends string>(value: unknown, options: readonly T[]): T {
	const found = options.find((option) => option === value);
	if (found === undefined) fail(`Expected one of ${options.join(", ")}`);
	return found;
}

function asItemId(value: unknown): ItemId {
	const id = asText(value);
	if (!isItemId(id)) fail("Expected a Minecraft ID");
	return id;
}

function asAmount(value: unknown): number {
	if (typeof value !== "number" || !isAmount(value)) {
		fail("Expected a whole number above 0");
	}
	return value;
}

function asChance(value: unknown): number {
	if (typeof value !== "number" || !isChance(value)) {
		fail("Expected a chance above 0 and below 100");
	}
	return value;
}

/** An Item's unit: absent or null for pieces, or "mB". */
function asUnit(value: unknown): Unit {
	if (value === undefined || value === null) return "pieces";
	if (value !== "mB") fail("Expected the unit mB");
	return value;
}

/** The number of a Stream: a whole number above 0. */
function asStreamNumber(value: unknown): number {
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
		fail("Expected a Stream number");
	}
	return value;
}

/** `value`, when it is an index into a list of `length` entries of `what`. */
function asIndex(value: unknown, length: number, what: string): number {
	if (
		typeof value !== "number" ||
		!Number.isInteger(value) ||
		value < 0 ||
		value >= length
	) {
		fail(`Expected the index of ${what}`);
	}
	return value;
}

/** The Stream at `index` in `streams`, without what the Flowsheet holds for it. */
function asListedStream(streams: Stream[], index: unknown): Stream {
	const stream = streams[asIndex(index, streams.length, "a listed Stream")];
	if (!stream) fail("Expected the index of a listed Stream");
	return { item: stream.item, stream: stream.stream };
}

/** A number above 0, written as `Fraction.toString` writes it. */
function asPositive(value: unknown): Fraction {
	const fraction = Fraction.parse(asText(value));
	if (!fraction?.isPositive()) fail("Expected a fraction above 0");
	return fraction;
}

/** A number of 0 or above, written as `Fraction.toString` writes it. */
function asNonNegative(value: unknown): Fraction {
	const fraction = Fraction.parse(asText(value));
	if (!fraction) fail("Expected a fraction of 0 or above");
	return fraction;
}

/** The time per Run a Recipe or a Process lists, when it lists one. */
function asOptionalTimePerRun(value: unknown): { timePerRun?: Fraction } {
	return value === undefined ? {} : { timePerRun: asPositive(value) };
}

/** The fixed amount a Stream lists last, when it lists one. */
function asOptionalFixed(value: unknown): { fixed?: Fraction } {
	return value === undefined ? {} : { fixed: asNonNegative(value) };
}

/** The ID of the Item at `index` in `ids`. */
function asListedItem(ids: ItemId[], index: unknown): ItemId {
	const id = typeof index === "number" ? ids[index] : undefined;
	if (id === undefined) fail("Expected the index of a listed Item");
	return id;
}

/** `index`, when it is the index of a Recipe in `recipes`. */
function asListedRecipe(recipes: unknown[], index: unknown): number {
	return asIndex(index, recipes.length, "a listed Recipe");
}
