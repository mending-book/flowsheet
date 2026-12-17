import {
	type Bundle,
	type Connection,
	type Draw,
	type Flowsheet,
	type FlowsheetStream,
	fixFits,
	type Ingredient,
	type Item,
	type ItemId,
	type ItemOrTag,
	isAmount,
	isChance,
	isItemId,
	isTagId,
	type Mode,
	makes,
	type Output,
	type Process,
	type RateUnit,
	type Recipe,
	type Stream,
	streamKey,
	type Tag,
	type TagId,
	type Unit,
	withoutLooseStreams,
} from "../bundle";
import { Fraction } from "../fraction";
import {
	bytesToNumbers,
	deflateRaw,
	fromBase64Url,
	inflateRaw,
	numbersToBytes,
	toBase64Url,
} from "./bytes";

/**
 * The address bar's mode of URL format version 2 (ADR-0015), `d` in
 * `codec.ts`: a Bundle written by columns, all values of one kind together,
 * which raw DEFLATE (ADR-0005) makes much smaller than version 1's JSON when
 * there are many Recipes. The first release that has version 2 freezes it, as
 * `v2Samples.test.ts` says.
 *
 * Before the DEFLATE, the bytes are the JSON of `Texts` in UTF-8, then a 0,
 * which JSON never has, then the numbers of `encodeV2Deflate` up to the end, as
 * `numbersToBytes` writes them. A column there has one number for each value,
 * and a list's column comes before the next column of the same list.
 *
 * Items, Tags, Machines, chances, Recipes, Streams, and Processes are referred
 * to by their index in their list. The columns of Ingredients', Outputs', and
 * Tags' Items have the distances between those indexes instead, as `distances`
 * writes them. Where there may be none, 0 is none, and the rest is the index
 * plus 1.
 */
type Texts = [
	bundleName: string,
	itemIds: ItemId[],
	/** The distinct Machines, in the order the Recipes first use them. */
	machines: string[],
	tagIds: TagId[],
	/** The names that can't be made from their ID, the Items' and then the Tags'. */
	names: string[],
	/** The distinct chances, in the order the Outputs first have them. */
	chances: number[],
	flowsheetNames: string[],
	/**
	 * The amounts that can be fractions, as `Fraction.toString` writes them: for
	 * each Flowsheet, the fixed amounts of its Streams, its Targets' amounts,
	 * and the fixed amounts of its Processes.
	 */
	amounts: string[],
];

// What the numbers below stand for, by index. The orders are part of the format.
const units: readonly Unit[] = ["pieces", "mB"];
const modes: readonly Mode[] = ["total", "rate"];
const rateUnits: readonly RateUnit[] = ["second", "minute", "hour"];

/** How an Item or a Tag is named: by the name made from its ID, not at all, or by the next of `names`. */
const [madeName, noName, ownName] = [0, 1, 2];
/** How a Process is fixed: not at all, at its Runs, or at the rate of the Output whose Item's index is the rest. */
const [notFixed, fixedRuns, fixedOutput] = [0, 1, 2];

/** Writes `bundle` in version 2's address-bar mode, without the version or the mode. */
export async function encodeV2Deflate(bundle: Bundle): Promise<string> {
	const { items, tags, recipes, flowsheets } = bundle;
	const ingredients = recipes.flatMap((recipe) => recipe.ingredients);
	const outputs = recipes.flatMap((recipe) => recipe.outputs);
	const itemIds = items.map(({ id }) => id);
	const tagIds = tags.map(({ id }) => id);
	const machines = distinct(recipes.map(({ machine }) => machine));
	const chances = distinct(outputs.flatMap(({ chance }) => chance ?? []));
	const itemIndex = indexIn(itemIds);
	const tagIndex = indexIn(tagIds);
	const chanceIndex = indexIn(chances);

	const texts: Texts = [
		bundle.name,
		itemIds,
		machines,
		tagIds,
		[...items, ...tags]
			.filter((named) => naming(named) === ownName)
			.map(({ name }) => name),
		chances,
		flowsheets.map(({ name }) => name),
		flowsheets
			.flatMap(({ streams, targets, processes }) => [
				...streams.flatMap(({ fixed }) => fixed ?? []),
				...targets.map(({ amount }) => amount),
				...processes.flatMap(({ fixed }) =>
					fixed ? ("runs" in fixed ? fixed.runs : fixed.rate) : [],
				),
			])
			.map(String),
	];
	const numbers = [
		recipes.length,
		...recipes.map(({ machine }) => machine).map(indexIn(machines)),
		...recipes.map((recipe) => recipe.ingredients.length),
		...recipes.map((recipe) => recipe.outputs.length),
		...ingredients.map((of) => ("tag" in of ? tagIndex(of.tag) + 1 : 0)),
		...distances(
			ingredients.flatMap((of) => ("item" in of ? itemIndex(of.item) : [])),
		),
		...ingredients.map(({ amount }) => amount),
		...distances(outputs.map(({ item }) => itemIndex(item))),
		...outputs.map(({ amount }) => amount),
		...outputs.map(({ chance }) => orNone(chance, chanceIndex)),

		...items.map(naming),
		...items.map(({ unit }) => units.indexOf(unit)),
		...items.map(({ chosenRecipe }) => orNone(chosenRecipe)),

		...tags.map(naming),
		...tags.map(({ unit }) => units.indexOf(unit)),
		...tags.map((tag) => tag.items.length),
		...distances(tags.flatMap((tag) => tag.items).map(itemIndex)),

		...flowsheets.flatMap((flowsheet) => {
			const { mode, rateUnit, streams, targets, processes, draws, puts } =
				flowsheet;
			const keyIndex = indexIn(streams.map(streamKey));
			const streamIndex = (stream: Stream) => keyIndex(streamKey(stream));
			return [
				modes.indexOf(mode),
				rateUnits.indexOf(rateUnit),
				...[streams, targets, processes, draws, puts].map(
					({ length }) => length,
				),
				...streams.map(({ item }) => itemIndex(item)),
				...streams.map(({ stream }) => stream),
				...streams.map(({ fixed }) => (fixed ? 1 : 0)),
				...targets.map(streamIndex),
				...processes.map(({ recipe }) => recipe),
				...processes.map(({ fixed }) => {
					if (!fixed) return notFixed;
					if ("runs" in fixed) return fixedRuns;
					return fixedOutput + itemIndex(fixed.output);
				}),
				...draws.map(({ process }) => process),
				...draws.map(streamIndex),
				...draws.map(({ tag }) => orNone(tag, tagIndex)),
				...puts.map(({ process }) => process),
				...puts.map(streamIndex),
			];
		}),
	];
	return toBase64Url(
		await deflateRaw(
			Uint8Array.from([
				...new TextEncoder().encode(JSON.stringify(texts)),
				0,
				...numbersToBytes(numbers),
			]),
		),
	);
}

/** Reads a Bundle written in version 2's address-bar mode, after the mode. Throws when `payload` isn't one. */
export async function decodeV2Deflate(payload: string): Promise<Bundle> {
	const bytes = await inflateRaw(fromBase64Url(payload));
	const textEnd = bytes.indexOf(0);
	if (textEnd === -1) fail("The text has no end");
	const json = new TextDecoder("utf-8", { fatal: true }).decode(
		bytes.subarray(0, textEnd),
	);
	const texts = asList(JSON.parse(json));
	if (texts.length !== 8) fail("Expected the 8 entries of `Texts`");
	const bundleName = asText(texts[0]);
	const itemIds = asIds(texts[1], isItemId);
	const machines = asList(texts[2]).map(asText);
	const tagIds = asIds(texts[3], isTagId);
	const names = inOrder(asList(texts[4]).map(asText));
	const chances = asList(texts[5]).map(asChance);
	const flowsheetNames = asList(texts[6]).map(asText);
	const amounts = inOrder(asList(texts[7]).map(asFraction));
	const numbers = inOrder(bytesToNumbers(bytes.subarray(textEnd + 1)));

	// In everything below, each `map` or `listOf` that reads `numbers` reads one
	// column, so their order is the order of the columns in `encodeV2Deflate`.

	/** A list of `length` entries, each read by `read`. */
	const listOf = <T>(length: number, read: () => T): T[] =>
		Array.from({ length }, read);
	/** Reads a column of Items, each written as `distances` writes it. */
	const itemReader = () => {
		let index = 0;
		return () => {
			index += fromDistance(numbers.next());
			return asListed(itemIds, index, "an Item");
		};
	};
	const nameOf = (id: string): string => {
		const naming = numbers.next();
		if (naming === madeName) return nameFromId(id);
		if (naming === noName) return "";
		if (naming !== ownName) fail("An Item or a Tag is named in no known way");
		return names.next();
	};

	const shapes = listOf(numbers.next(), () => ({
		machine: asListed(machines, numbers.next(), "a Machine"),
	}))
		.map((recipe) => ({ ...recipe, ingredients: numbers.next() }))
		.map((recipe) => ({ ...recipe, outputs: numbers.next() }));
	const ingredientTags = listOf(
		sum(shapes.map(({ ingredients }) => ingredients)),
		() => asListedOrNone(tagIds, numbers.next(), "a Tag"),
	);
	const readIngredientItem = itemReader();
	const ingredients = inOrder(
		ingredientTags
			.map((tag): ItemOrTag => {
				return tag === undefined ? { item: readIngredientItem() } : { tag };
			})
			.map((of): Ingredient => ({ ...of, amount: asAmount(numbers.next()) })),
	);
	const outputs = inOrder(
		listOf(sum(shapes.map(({ outputs }) => outputs)), itemReader())
			.map((item) => ({ item, amount: asAmount(numbers.next()) }))
			.map((output): Output => {
				const chance = asListedOrNone(chances, numbers.next(), "a chance");
				return chance === undefined ? output : { ...output, chance };
			}),
	);
	const recipes = shapes.map(
		(recipe): Recipe => ({
			machine: recipe.machine,
			ingredients: listOf(recipe.ingredients, ingredients.next),
			outputs: listOf(recipe.outputs, outputs.next),
		}),
	);
	if (recipes.some((recipe) => recipe.outputs.length === 0)) {
		fail("A Recipe has no Outputs");
	}

	const items = itemIds
		.map((id) => ({ id, name: nameOf(id) }))
		.map((item) => ({
			...item,
			unit: asListed(units, numbers.next(), "a unit"),
		}))
		.map((item): Item => {
			const chosen = numbers.next();
			if (chosen === 0) return item;
			const recipe = asListed(recipes, chosen - 1, "a Recipe");
			// The app forgets a chosen Recipe that no longer makes its Item, so a
			// URL can only have one if another app version edits Recipes another way.
			// Forgetting it here too keeps such a URL opening (ADR-0004).
			return makes(recipe, item.id)
				? { ...item, chosenRecipe: chosen - 1 }
				: item;
		});

	const tagShapes = tagIds
		.map((id) => ({ id, name: nameOf(id) }))
		.map((tag) => ({
			...tag,
			unit: asListed(units, numbers.next(), "a unit"),
		}))
		.map((tag) => ({ ...tag, items: numbers.next() }));
	const readTagItem = itemReader();
	const tags = tagShapes.map((tag): Tag => {
		const items = listOf(tag.items, readTagItem);
		if (!areDistinct(items)) fail("A Tag has an Item twice");
		return { ...tag, items };
	});

	const flowsheets = flowsheetNames.map((name): Flowsheet => {
		const mode = asListed(modes, numbers.next(), "a mode");
		const rateUnit = asListed(rateUnits, numbers.next(), "a rate unit");
		const streamCount = numbers.next();
		const targetCount = numbers.next();
		const processCount = numbers.next();
		const drawCount = numbers.next();
		const putCount = numbers.next();

		const streams = listOf(streamCount, () => ({
			item: asListed(itemIds, numbers.next(), "an Item"),
		}))
			.map((stream) => ({ ...stream, stream: asStreamNumber(numbers.next()) }))
			.map((stream): FlowsheetStream => {
				const isFixed = asListed([false, true], numbers.next(), "a yes or no");
				return isFixed ? { ...stream, fixed: amounts.next() } : stream;
			});
		const nextStream = (): Stream => {
			const { item, stream } = asListed(streams, numbers.next(), "a Stream");
			return { item, stream };
		};
		const targets = listOf(targetCount, nextStream).map((target) => {
			const amount = amounts.next();
			if (!amount.isPositive()) fail("A Target's amount is 0");
			return { ...target, amount };
		});
		const processes = listOf(processCount, () => ({
			recipe: asIndex(recipes, numbers.next(), "a Recipe"),
		})).map((process): Process => {
			const fix = numbers.next();
			if (fix === notFixed) return process;
			if (fix === fixedRuns) {
				return { ...process, fixed: { runs: amounts.next() } };
			}
			const output = asListed(itemIds, fix - fixedOutput, "an Item");
			return { ...process, fixed: { output, rate: amounts.next() } };
		});
		const connections = (count: number) =>
			listOf(count, () => ({
				process: asIndex(processes, numbers.next(), "a Process"),
			})).map((connection): Connection => ({ ...connection, ...nextStream() }));
		const draws = connections(drawCount).map((draw): Draw => {
			const tag = asListedOrNone(tagIds, numbers.next(), "a Tag");
			return tag === undefined ? draw : { ...draw, tag };
		});
		const puts = connections(putCount);
		return asWhole(
			{ name, mode, rateUnit, streams, targets, processes, draws, puts },
			recipes,
		);
	});

	names.end();
	amounts.end();
	numbers.end();
	return { name: bundleName, items, tags, recipes, flowsheets };
}

/**
 * The name made from `id`: its last part, after every `#`, `:`, and `/`, with
 * a capital letter at the start of each word and a space for each `_`, such as
 * "Oak Planks" for `minecraft:oak_planks`. A URL leaves out a name that is the
 * same as this one, so this is part of the format. Only a to z get a capital
 * letter: browsers may differ in how they write the others.
 */
export function nameFromId(id: string): string {
	const last = id.split(/[#:/]/).at(-1) ?? "";
	return last
		.replace(/(^|_)[a-z]/g, (start) => start.toUpperCase())
		.replaceAll("_", " ");
}

/** How the Item or Tag with this ID and name is named. */
function naming({ id, name }: { id: string; name: string }): number {
	if (name === "") return noName;
	return name === nameFromId(id) ? madeName : ownName;
}

function distinct<T>(list: T[]): T[] {
	return [...new Set(list)];
}

function areDistinct(list: unknown[]): boolean {
	return new Set(list).size === list.length;
}

function sum(numbers: number[]): number {
	return numbers.reduce((total, number) => total + number, 0);
}

/** Finds the index of a value in `list`, which has each value once. */
function indexIn<T>(list: T[]): (value: T) => number {
	const indexes = new Map(list.map((value, index) => [value, index]));
	return (value) => {
		const index = indexes.get(value);
		if (index === undefined) throw new Error(`The Bundle has no ${value}`);
		return index;
	};
}

/** The number for `value`, or 0 when there is none: its index plus 1, the index being what `indexOf` finds, or `value` itself. */
function orNone(value: number | undefined): number;
function orNone<T>(value: T | undefined, indexOf: (value: T) => number): number;
function orNone<T>(
	value: T | undefined,
	indexOf: (value: T) => number = Number,
): number {
	return value === undefined ? 0 : indexOf(value) + 1;
}

/**
 * Each of `indexes` as its distance from the one before it, the first from 0.
 * Distances forward are the even numbers, and distances back the odd ones.
 */
function distances(indexes: number[]): number[] {
	let previous = 0;
	return indexes.map((index) => {
		const distance = index - previous;
		previous = index;
		return distance >= 0 ? distance * 2 : -distance * 2 - 1;
	});
}

/** The distance that `distances` writes as `number`. */
function fromDistance(number: number): number {
	return number % 2 === 0 ? number / 2 : -(number + 1) / 2;
}

/** Reads `list` one entry at a time. Fails when it ends too soon, or isn't at its end when `end` is called. */
function inOrder<T>(list: T[]): { next: () => T; end: () => void } {
	let at = 0;
	return {
		next: () => {
			const entry = list[at++];
			if (entry === undefined) fail("The data ends too soon");
			return entry;
		},
		end: () => {
			if (at !== list.length) fail("Data is left over");
		},
	};
}

function fail(reason: string): never {
	throw new Error(reason);
}

function asList(value: unknown): unknown[] {
	if (!Array.isArray(value)) fail("Expected a list");
	return value;
}

function asText(value: unknown): string {
	if (typeof value !== "string") fail("Expected text");
	return value;
}

/** A list of IDs, each once, that `isId` accepts. */
function asIds(value: unknown, isId: (id: string) => boolean): string[] {
	const ids = asList(value).map(asText);
	if (!ids.every(isId)) fail("Expected an ID");
	if (!areDistinct(ids)) fail("An ID is listed twice");
	return ids;
}

function asChance(value: unknown): number {
	if (typeof value !== "number" || !isChance(value)) {
		fail("Expected a chance above 0 and below 100");
	}
	return value;
}

/** A number of 0 or above, written as `Fraction.toString` writes it. */
function asFraction(value: unknown): Fraction {
	return (
		Fraction.parse(asText(value)) ?? fail("Expected a fraction of 0 or above")
	);
}

function asAmount(number: number): number {
	if (!isAmount(number)) fail("Expected a whole number above 0");
	return number;
}

/** The number of a Stream: a whole number above 0. */
function asStreamNumber(number: number): number {
	if (number < 1) fail("Expected a Stream number");
	return number;
}

/** The entry of `list` at `index`; `what` says what an entry is. */
function asListed<T>(list: readonly T[], index: number, what: string): T {
	const entry = list[index];
	if (entry === undefined) fail(`Expected the index of ${what}`);
	return entry;
}

/** What `orNone` writes as `number`: the entry of `list` at the index below it, or undefined for 0. */
function asListedOrNone<T>(
	list: readonly T[],
	number: number,
	what: string,
): T | undefined {
	return number === 0 ? undefined : asListed(list, number - 1, what);
}

/** `index`, when `list` has an entry there. */
function asIndex(list: unknown[], index: number, what: string): number {
	asListed(list, index, what);
	return index;
}

/** `flowsheet`, when the app could have made it with `recipes`. */
export function asWhole(flowsheet: Flowsheet, recipes: Recipe[]): Flowsheet {
	const { mode, streams, targets, processes, draws, puts } = flowsheet;
	if (!areDistinct(streams.map(streamKey))) fail("A Stream is listed twice");
	for (const connections of [draws, puts]) {
		if (!areDistinct(connections.map((to) => JSON.stringify(to)))) {
			fail("A connection is listed twice");
		}
	}
	if (!areDistinct(puts.map(({ process, item }) => `${process} ${item}`))) {
		fail("An Output goes into two Streams");
	}
	if (mode === "total" && !targets.every(({ amount }) => amount.isWhole())) {
		fail("A Target in total mode isn't a whole number");
	}
	// The app fixes a Process at whole Runs in total mode, and at the rate of an
	// Output its Recipe makes in rate mode (ADR-0007).
	for (const { recipe, fixed } of processes) {
		const used = recipes[recipe];
		if (fixed && used && !fixFits(mode, fixed, used)) {
			fail("A Process is fixed in a way that doesn't fit it");
		}
	}
	if (
		mode === "total" &&
		streams.some(({ fixed }) => fixed?.isWhole() === false)
	) {
		fail("A fixed Stream in total mode isn't a whole number");
	}
	// The app drops a Stream once nothing connects to it and it isn't a
	// Target's, and a Stream's fixed amount once no Process puts into it. A
	// Flowsheet is read as it is stored, never by guessing a connection it lacks.
	if (withoutLooseStreams(flowsheet) !== flowsheet) {
		fail("A Stream or its fixed amount has no connection");
	}
	return flowsheet;
}
