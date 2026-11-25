import { Fraction } from "./fraction";

/** A Minecraft ID, such as `create:brass_ingot`. */
export type ItemId = string;

/** How an Item is counted: in pieces, or in millibuckets for a fluid. */
export type Unit = "pieces" | "mB";

export interface Item {
	id: ItemId;
	/** The name the player gave the Item. Empty shows the ID instead. */
	name: string;
	unit: Unit;
	/**
	 * The index of the Recipe the player chose most recently to make the Item,
	 * which is its Default Recipe. Missing until the player chooses one.
	 */
	chosenRecipe?: number;
}

export interface Ingredient {
	item: ItemId;
	amount: number;
}

export interface Output {
	item: ItemId;
	amount: number;
	/**
	 * Set for a Chance Output: the probability that a Run produces it, as a
	 * percentage above 0 and below 100, such as 12.5.
	 */
	chance?: number;
}

export interface Recipe {
	/** Named in the player's own words, such as "Mixing (Heated)". */
	machine: string;
	ingredients: Ingredient[];
	outputs: Output[];
	/**
	 * How many seconds one Run takes, above 0. A Recipe without a fixed time,
	 * such as a Crafting Table Recipe, has none.
	 */
	timePerRun?: Fraction;
}

/**
 * A flow of one Item in a Flowsheet. An Item can have several Streams, told
 * apart by their numbers, from 1. The player sees a Stream named by its Item's
 * display name and its number: Iron Ingot 1, Iron Ingot 2. A number never
 * changes, so when a Stream goes, the numbers of the others stay.
 */
export interface Stream {
	item: ItemId;
	/** The Stream's number among the Streams of `item`. */
	stream: number;
}

/**
 * An Item, and how much of it a Flowsheet is meant to produce, drawn from the
 * Stream of `item` numbered `stream`: in total mode a whole number above 0, in
 * rate mode a rate above 0 per the Flowsheet's rate unit. A rate is exact, so
 * changing the rate unit and back never changes it, even when the new unit
 * can't write it as a decimal (1 per minute is 1/60 per second).
 */
export interface Target extends Stream {
	amount: Fraction;
}

/**
 * One use of a Recipe, added to fill the Stream of `item` numbered `stream`.
 * `item` is one of the Recipe's Outputs; its other Outputs are Byproducts.
 */
export interface Process extends Stream {
	/**
	 * The index of its Recipe in the Bundle's `recipes`. The Recipe stays live:
	 * editing it changes every Process that uses it.
	 */
	recipe: number;
	/**
	 * The number of the Stream each Ingredient draws from, by the Ingredient's
	 * Item. An Ingredient the player added to the Recipe later has none here,
	 * and draws from the first Stream of its Item (see `drawnStream`).
	 */
	draws: Record<ItemId, number>;
	/**
	 * The number of the Stream each Byproduct the Process sends goes into, by
	 * the Byproduct's Item, in the order the player sent them. Every other
	 * Byproduct is a Leftover. Absent when every Byproduct is a Leftover.
	 */
	sentByproducts?: Record<ItemId, number>;
	/**
	 * How many seconds one Run takes in this Process, in place of its Recipe's
	 * time per Run, for example for the RPM chosen for this Process.
	 */
	timePerRun?: Fraction;
}

/** How many seconds one Run of `process` takes, or undefined when neither it nor its Recipe says. */
export function timePerRun(
	process: Process,
	recipe: Recipe,
): Fraction | undefined {
	return process.timePerRun ?? recipe.timePerRun;
}

/**
 * In total mode, Targets are totals and Runs are whole numbers. In rate mode,
 * Targets, Runs, Inputs, and Leftovers are rates per the Flowsheet's rate
 * unit, and Runs aren't rounded.
 */
export type Mode = "total" | "rate";

export const modes: readonly Mode[] = ["total", "rate"];

export type RateUnit = "second" | "minute" | "hour";

export const rateUnits: readonly RateUnit[] = ["second", "minute", "hour"];

/** How many seconds each rate unit is. */
export const secondsPer: Record<RateUnit, number> = {
	second: 1,
	minute: 60,
	hour: 3600,
};

/**
 * A production plan. Each Target and each Ingredient draws from one Stream,
 * and at most one Process fills each Stream. Two Streams of the same Item
 * never pass Items to each other.
 */
export interface Flowsheet {
	/** The name the player gave the Flowsheet. Empty shows its place in the Bundle instead, such as "Flowsheet 2". */
	name: string;
	mode: Mode;
	/** The unit of rates in rate mode. Kept in total mode too, for switching back. */
	rateUnit: RateUnit;
	targets: Target[];
	processes: Process[];
}

export const emptyFlowsheet: Flowsheet = {
	name: "",
	mode: "total",
	rateUnit: "minute",
	targets: [],
	processes: [],
};

/**
 * The app's single internal representation of a Bundle.
 * `items` lists every Item its Recipes use, and any other Item the player
 * added, in the order they were added. An Item stays listed when no Recipe
 * uses it any more, until the player deletes it.
 */
export interface Bundle {
	items: Item[];
	recipes: Recipe[];
	flowsheets: Flowsheet[];
}

export const emptyBundle: Bundle = { items: [], recipes: [], flowsheets: [] };

/** Whether `id` is a Minecraft ID: `namespace:path`, in lowercase. */
export function isItemId(id: string): boolean {
	return /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id);
}

/** Whether `amount` can be the amount of an Ingredient or an Output: a whole number above 0. */
export function isAmount(amount: number): boolean {
	return Number.isSafeInteger(amount) && amount > 0;
}

/**
 * Whether `chance` can be a Chance Output's probability: a percentage above 0
 * and below 100, written without an exponent so the solver can count it
 * exactly.
 */
export function isChance(chance: number): boolean {
	return chance > 0 && chance < 100 && /^\d+(\.\d+)?$/.test(String(chance));
}

/** The whole number in `text` the player typed, or NaN when it has anything else. */
export function parseAmount(text: string): number {
	return /^\d+$/.test(text.trim()) ? Number(text) : Number.NaN;
}

/**
 * The Target amount the player typed as `text`, for a Flowsheet in `mode`:
 * a whole number above 0 in total mode, a decimal above 0 in rate mode. Null
 * when `text` is anything else.
 */
export function parseTargetAmount(text: string, mode: Mode): Fraction | null {
	const amount = Fraction.parseDecimal(text);
	if (!amount?.isPositive()) return null;
	return mode === "rate" || amount.isWhole() ? amount : null;
}

/** The time per Run the player typed as `text`, in seconds: a decimal above 0, or null. */
export function parseTimePerRun(text: string): Fraction | null {
	const time = Fraction.parseDecimal(text);
	return time?.isPositive() ? time : null;
}

/** The percentage in `text` the player typed, such as 12.5, or NaN when it has anything else. */
export function parseChance(text: string): number {
	return /^(\d+\.?\d*|\.\d+)$/.test(text.trim()) ? Number(text) : Number.NaN;
}

/** What the player sees for an Item: its display name, or its ID when the name is empty. */
export function displayName(item: Item): string {
	return item.name.trim() || item.id;
}

/**
 * Whether the Bundle has nothing in it to keep. Every Recipe and Target uses
 * listed Items, so a Bundle without Items has neither.
 */
export function isBlank(bundle: Bundle): boolean {
	return bundle.items.length === 0;
}

export function addRecipe(bundle: Bundle, recipe: Recipe): Bundle {
	return withRecipes(bundle, [...bundle.recipes, recipe]);
}

/**
 * Puts `recipe` in place of the Recipe at `index`. A Process that uses it
 * forgets where each Byproduct went that the Recipe no longer makes, so the
 * Byproduct is a Leftover if the Recipe makes it again.
 */
export function replaceRecipe(
	bundle: Bundle,
	index: number,
	recipe: Recipe,
): Bundle {
	const replaced = withRecipes(
		bundle,
		bundle.recipes.map((old, i) => (i === index ? recipe : old)),
	);
	return {
		...replaced,
		flowsheets: replaced.flowsheets.map((flowsheet) => ({
			...flowsheet,
			processes: flowsheet.processes.map((process) =>
				process.recipe === index
					? forgetUnmadeByproducts(process, recipe)
					: process,
			),
		})),
	};
}

/**
 * Removes the Recipe at `index`, unless a Flowsheet uses it. Processes keep
 * using the same Recipes, now at their new indexes.
 */
export function deleteRecipe(bundle: Bundle, index: number): Bundle {
	if (flowsheetsUsing(bundle, index).length > 0) return bundle;
	/** The new index of the Recipe at `old`, any but the deleted one. */
	const moved = (old: number) => (old > index ? old - 1 : old);
	const deleted = withRecipes(
		{
			...bundle,
			items: bundle.items.map((item) =>
				item.chosenRecipe === undefined
					? item
					: withChosenRecipe(
							item,
							item.chosenRecipe === index
								? undefined
								: moved(item.chosenRecipe),
						),
			),
		},
		bundle.recipes.filter((_, i) => i !== index),
	);
	return {
		...deleted,
		flowsheets: bundle.flowsheets.map((flowsheet) => ({
			...flowsheet,
			processes: flowsheet.processes.map((process) => ({
				...process,
				recipe: moved(process.recipe),
			})),
		})),
	};
}

/** The indexes of the Flowsheets that use the Recipe at index `recipe`, in order. */
export function flowsheetsUsing(bundle: Bundle, recipe: number): number[] {
	return bundle.flowsheets.flatMap((flowsheet, index) =>
		flowsheet.processes.some((process) => process.recipe === recipe)
			? [index]
			: [],
	);
}

/** Adds `item` to the Bundle's Items, unless an Item with its ID is listed already. */
export function addItem(bundle: Bundle, item: Item): Bundle {
	if (bundle.items.some(({ id }) => id === item.id)) return bundle;
	return { ...bundle, items: [...bundle.items, item] };
}

/** Changes an Item's display name. */
export function renameItem(bundle: Bundle, id: ItemId, name: string): Bundle {
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === id ? { ...item, name } : item,
		),
	};
}

/**
 * Changes how an Item is counted. Its amounts keep their numbers: 250 pieces
 * become 250 mB.
 */
export function setItemUnit(bundle: Bundle, id: ItemId, unit: Unit): Bundle {
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === id ? { ...item, unit } : item,
		),
	};
}

/**
 * Removes an Item, unless a Recipe or a Flowsheet uses it. A Process whose
 * Recipe used the Item as an Ingredient before the player edited it forgets
 * the Stream it drew the Item from.
 */
export function deleteItem(bundle: Bundle, id: ItemId): Bundle {
	if (itemsInUse(bundle).has(id)) return bundle;
	return {
		...bundle,
		items: bundle.items.filter((item) => item.id !== id),
		flowsheets: bundle.flowsheets.map((flowsheet) => ({
			...flowsheet,
			processes: flowsheet.processes.map((process) => {
				if (!(id in process.draws)) return process;
				const { [id]: _, ...draws } = process.draws;
				return { ...process, draws };
			}),
		})),
	};
}

/**
 * The Items a Recipe or a Flowsheet uses. A Process's Item counts even when
 * its Recipe no longer makes it.
 */
export function itemsInUse(bundle: Bundle): Set<ItemId> {
	const items = usedItems(bundle.recipes);
	for (const { targets, processes } of bundle.flowsheets) {
		for (const { item } of [...targets, ...processes]) items.add(item);
	}
	return items;
}

/** The Items `recipes` use, as Ingredients or Outputs, in the order they're first used. */
export function usedItems(recipes: Recipe[]): Set<ItemId> {
	return new Set(
		recipes.flatMap((recipe) =>
			[...recipe.ingredients, ...recipe.outputs].map(({ item }) => item),
		),
	);
}

/** Whether `recipe` has `item` as an Output. */
export function makes(recipe: Recipe, item: ItemId): boolean {
	return recipe.outputs.some((output) => output.item === item);
}

/** The indexes of the Recipes that have `item` as an Output. */
export function recipesMaking(bundle: Bundle, item: ItemId): number[] {
	return bundle.recipes.flatMap((recipe, index) =>
		makes(recipe, item) ? [index] : [],
	);
}

/**
 * The index of the Item's Default Recipe: the first Recipe that makes it,
 * until the player chooses one. Missing when no Recipe makes it.
 */
export function defaultRecipe(
	bundle: Bundle,
	item: ItemId,
): number | undefined {
	const chosen = bundle.items.find(({ id }) => id === item)?.chosenRecipe;
	return chosen ?? recipesMaking(bundle, item)[0];
}

/**
 * Makes the Recipe at index `recipe` the Default Recipe of `item`, unless it
 * doesn't make the Item.
 */
export function setDefaultRecipe(
	bundle: Bundle,
	item: ItemId,
	recipe: number,
): Bundle {
	const made = bundle.recipes[recipe];
	if (!made || !makes(made, item)) return bundle;
	return {
		...bundle,
		items: bundle.items.map((listed) =>
			listed.id === item ? withChosenRecipe(listed, recipe) : listed,
		),
	};
}

/**
 * The Output Items of the Recipe at index `recipe` that more than one Recipe
 * makes, so they have a Default Recipe to choose: the ones it is the Default
 * Recipe for, and the others.
 */
export function choosableOutputs(
	bundle: Bundle,
	recipe: number,
): { defaultFor: ItemId[]; notDefaultFor: ItemId[] } {
	const outputs = bundle.recipes[recipe]?.outputs ?? [];
	const choosable = [...new Set(outputs.map(({ item }) => item))].filter(
		(item) => recipesMaking(bundle, item).length > 1,
	);
	const isDefault = (item: ItemId) => defaultRecipe(bundle, item) === recipe;
	return {
		defaultFor: choosable.filter(isDefault),
		notDefaultFor: choosable.filter((item) => !isDefault(item)),
	};
}

/** `item`, with the Recipe at index `recipe` as the one the player chose for it, or with none. */
function withChosenRecipe(item: Item, recipe: number | undefined): Item {
	const { chosenRecipe: _, ...unchosen } = item;
	return recipe === undefined
		? unchosen
		: { ...unchosen, chosenRecipe: recipe };
}

/**
 * The Flowsheets the player designs: the Bundle's, or one empty Flowsheet
 * when it has none, so there is always one to start on.
 */
export function flowsheetsOf(bundle: Bundle): Flowsheet[] {
	return bundle.flowsheets.length > 0 ? bundle.flowsheets : [emptyFlowsheet];
}

/** Adds an empty Flowsheet after the ones the player designs. */
export function addFlowsheet(bundle: Bundle): Bundle {
	return { ...bundle, flowsheets: [...flowsheetsOf(bundle), emptyFlowsheet] };
}

/** Changes the name of the Flowsheet at `index`. */
export function renameFlowsheet(
	bundle: Bundle,
	index: number,
	name: string,
): Bundle {
	return changeFlowsheet(bundle, index, (flowsheet) => ({
		...flowsheet,
		name,
	}));
}

/** Removes the Flowsheet at `index`. */
export function deleteFlowsheet(bundle: Bundle, index: number): Bundle {
	return {
		...bundle,
		flowsheets: bundle.flowsheets.filter((_, i) => i !== index),
	};
}

/**
 * Changes the Flowsheet at `index` among the ones the player designs, so a
 * Bundle that has none keeps the empty one it starts on.
 */
export function changeFlowsheet(
	bundle: Bundle,
	index: number,
	change: (flowsheet: Flowsheet) => Flowsheet,
): Bundle {
	return {
		...bundle,
		flowsheets: flowsheetsOf(bundle).map((flowsheet, i) =>
			i === index ? change(flowsheet) : flowsheet,
		),
	};
}

export function addTarget(flowsheet: Flowsheet, target: Target): Flowsheet {
	return { ...flowsheet, targets: [...flowsheet.targets, target] };
}

/** Puts `target` in place of the Target at `index`. */
export function replaceTarget(
	flowsheet: Flowsheet,
	index: number,
	target: Target,
): Flowsheet {
	return {
		...flowsheet,
		targets: flowsheet.targets.map((old, i) => (i === index ? target : old)),
	};
}

/** Removes the Target at `index`. Processes stay. */
export function removeTarget(flowsheet: Flowsheet, index: number): Flowsheet {
	return {
		...flowsheet,
		targets: flowsheet.targets.filter((_, i) => i !== index),
	};
}

/**
 * Expands the Item of `stream` in the Flowsheet at `index` into a Process
 * that fills that Stream with the Recipe at index `recipe`, its Ingredients
 * drawing from the Streams numbered in `draws`, unless a Process fills that
 * Stream already. The Recipe becomes the Item's Default Recipe.
 */
export function expandItem(
	bundle: Bundle,
	index: number,
	{ item, stream }: Stream,
	recipe: number,
	draws: Record<ItemId, number>,
): Bundle {
	const flowsheet = bundle.flowsheets[index] ?? emptyFlowsheet;
	if (isFilled(flowsheet, { item, stream })) return bundle;
	const expanded = changeFlowsheet(bundle, index, (flowsheet) => ({
		...flowsheet,
		processes: [...flowsheet.processes, { recipe, item, stream, draws }],
	}));
	return setDefaultRecipe(expanded, item, recipe);
}

/** Names a Stream in text, unlike any other Stream: `minecraft:stick#2`. */
export function streamKey({ item, stream }: Stream): string {
	return `${item}#${stream}`;
}

/** The Byproducts of a Process whose Recipe is `recipe`: the Items of its other Outputs, each once. */
export function byproductsOf(process: Process, recipe: Recipe): ItemId[] {
	const made = new Set(recipe.outputs.map(({ item }) => item));
	return [...made].filter((item) => item !== process.item);
}

/** The Streams the Process sends Byproducts into. */
export function sentStreams(process: Process): Stream[] {
	return Object.entries(process.sentByproducts ?? {}).map(([item, stream]) => ({
		item,
		stream,
	}));
}

/**
 * Sends the Byproduct of the Process at `index` whose Item is `stream`'s into
 * `stream`, instead of where it went before.
 */
export function sendByproduct(
	flowsheet: Flowsheet,
	index: number,
	{ item, stream }: Stream,
): Flowsheet {
	return changeProcess(flowsheet, index, (process) =>
		item === process.item
			? process
			: withSentByproducts(process, {
					...process.sentByproducts,
					[item]: stream,
				}),
	);
}

/** Leaves the `item` Byproduct of the Process at `index` as a Leftover. */
export function leaveByproduct(
	flowsheet: Flowsheet,
	index: number,
	item: ItemId,
): Flowsheet {
	return changeProcess(flowsheet, index, (process) => {
		const { [item]: _, ...sent } = process.sentByproducts ?? {};
		return withSentByproducts(process, sent);
	});
}

/**
 * `process`, whose Recipe is `recipe`, without the Items it sends that the
 * Recipe doesn't make as Byproducts: what a Process keeps when its Recipe is
 * edited.
 */
export function forgetUnmadeByproducts(
	process: Process,
	recipe: Recipe,
): Process {
	const byproducts = byproductsOf(process, recipe);
	const sent = Object.entries(process.sentByproducts ?? {}).filter(([item]) =>
		byproducts.includes(item),
	);
	return withSentByproducts(process, Object.fromEntries(sent));
}

/** Changes the Process at `index`. */
function changeProcess(
	flowsheet: Flowsheet,
	index: number,
	change: (process: Process) => Process,
): Flowsheet {
	return {
		...flowsheet,
		processes: flowsheet.processes.map((process, i) =>
			i === index ? change(process) : process,
		),
	};
}

/**
 * `process`, sending exactly the Byproducts `sent` into Streams. With none, it
 * has no `sentByproducts`, so a Process has one way to leave them all over.
 */
function withSentByproducts(
	process: Process,
	sent: Record<ItemId, number>,
): Process {
	const { sentByproducts: _, ...rest } = process;
	return Object.keys(sent).length === 0
		? rest
		: { ...rest, sentByproducts: sent };
}

/**
 * The Streams of a Flowsheet: each Stream a Target or an Ingredient draws
 * from, a Process fills, or a Process sends a Byproduct into. Each Item's
 * Streams come together, by number, and the Items in the order they first
 * appear. `recipes` are the Bundle's.
 */
export function streamsOf(flowsheet: Flowsheet, recipes: Recipe[]): Stream[] {
	const numbers = new Map<ItemId, Set<number>>();
	const add = (item: ItemId, stream: number) => {
		const set = numbers.get(item) ?? new Set<number>();
		numbers.set(item, set.add(stream));
	};
	for (const { item, stream } of flowsheet.targets) add(item, stream);
	/** Ingredients with no Stream chosen, which draw from their Item's first Stream. */
	const unchosen: ItemId[] = [];
	for (const process of flowsheet.processes) {
		add(process.item, process.stream);
		const ingredients = recipes[process.recipe]?.ingredients ?? [];
		for (const { item } of ingredients) {
			const stream = process.draws[item];
			if (stream === undefined) unchosen.push(item);
			else add(item, stream);
		}
		for (const { item, stream } of sentStreams(process)) add(item, stream);
	}
	for (const item of unchosen) if (!numbers.has(item)) add(item, 1);
	return [...numbers].flatMap(([item, set]) =>
		[...set].sort((a, b) => a - b).map((stream) => ({ item, stream })),
	);
}

/** The Streams of `item` in `streams`. */
export function streamsOfItem(streams: Stream[], item: ItemId): Stream[] {
	return streams.filter((stream) => stream.item === item);
}

/**
 * The number of the Stream of `item` that an Ingredient of `process` draws
 * from, in a Flowsheet whose Streams are `streams`: the Stream chosen for it,
 * or else the first Stream of `item`.
 */
export function drawnStream(
	process: Process,
	item: ItemId,
	streams: Stream[],
): number {
	return process.draws[item] ?? firstStream(streams, item);
}

/**
 * The number of the first of the Streams of `item` in `streams`, or 1 when
 * there are none: the Stream a new use of the Item draws from, unless the
 * player starts a new one.
 */
export function firstStream(streams: Stream[], item: ItemId): number {
	return streamsOfItem(streams, item)[0]?.stream ?? 1;
}

/** The number a new Stream of `item` gets: one above every number its Streams have. */
export function newStream(streams: Stream[], item: ItemId): number {
	const numbers = streamsOfItem(streams, item).map(({ stream }) => stream);
	return Math.max(0, ...numbers) + 1;
}

/**
 * Whether a Process fills `stream`, even one left out of the results because
 * of a problem.
 */
export function isFilled(flowsheet: Flowsheet, stream: Stream): boolean {
	const key = streamKey(stream);
	return flowsheet.processes.some((process) => streamKey(process) === key);
}

/**
 * Removes the Process at `index`, and every Process that then no longer leads
 * to any Target, like folding a branch back up. What the removed Process's
 * Stream lacks becomes an Input again. `recipes` are the Bundle's.
 */
export function removeProcess(
	flowsheet: Flowsheet,
	index: number,
	recipes: Recipe[],
): Flowsheet {
	const removed = new Set(processesRemovedWith(flowsheet, index, recipes));
	return {
		...flowsheet,
		processes: flowsheet.processes.filter((_, i) => !removed.has(i)),
	};
}

/**
 * The indexes of the Processes that removing the Process at `index` removes,
 * in the Flowsheet's order: it, and every Process that then no longer leads to
 * any Target. A Process leads to a Target when a Target draws from the Stream
 * it fills, or when a Process that leads to a Target does.
 */
export function processesRemovedWith(
	flowsheet: Flowsheet,
	index: number,
	recipes: Recipe[],
): number[] {
	const { targets, processes } = flowsheet;
	const streams = streamsOf(flowsheet, recipes);
	/** The Process that fills each Stream, by `streamKey`, once the one at `index` is gone. */
	const fillers = new Map<string, number>();
	processes.forEach((process, i) => {
		if (i !== index) fillers.set(streamKey(process), i);
	});
	/** The Processes that lead to a Target. */
	const kept = new Set<number>();
	const keepFillerOf = (stream: Stream) => {
		const filler = fillers.get(streamKey(stream));
		if (filler === undefined || kept.has(filler)) return;
		kept.add(filler);
		const process = processes[filler];
		if (!process) return;
		for (const { item } of recipes[process.recipe]?.ingredients ?? []) {
			keepFillerOf({ item, stream: drawnStream(process, item, streams) });
		}
	};
	for (const target of targets) keepFillerOf(target);
	return [...processes.keys()].filter((i) => !kept.has(i));
}

/**
 * Switches the Flowsheet to `mode`. Each Target keeps its number, except that
 * total mode rounds it up to a whole number, so it never falls short: 0.5 per
 * second becomes 1 in total.
 */
export function changeMode(flowsheet: Flowsheet, mode: Mode): Flowsheet {
	if (mode === flowsheet.mode) return flowsheet;
	return {
		...flowsheet,
		mode,
		targets:
			mode === "total"
				? flowsheet.targets.map((target) => ({
						...target,
						amount: target.amount.ceil(),
					}))
				: flowsheet.targets,
	};
}

/**
 * Changes the rate unit. In rate mode each Target keeps its rate, so its
 * amount changes with the unit: 30 per minute becomes 0.5 per second.
 */
export function changeRateUnit(
	flowsheet: Flowsheet,
	unit: RateUnit,
): Flowsheet {
	if (flowsheet.mode === "total") return { ...flowsheet, rateUnit: unit };
	const factor = Fraction.of(secondsPer[unit]).dividedBy(
		Fraction.of(secondsPer[flowsheet.rateUnit]),
	);
	return {
		...flowsheet,
		rateUnit: unit,
		targets: flowsheet.targets.map((target) => ({
			...target,
			amount: target.amount.times(factor),
		})),
	};
}

/**
 * Gives the Process at `index` its own time per Run, in place of its Recipe's,
 * or with null takes it away, so the Process follows its Recipe again.
 */
export function changeTimePerRun(
	flowsheet: Flowsheet,
	index: number,
	time: Fraction | null,
): Flowsheet {
	return changeProcess(flowsheet, index, (process) => {
		const { timePerRun: _, ...rest } = process;
		return time ? { ...rest, timePerRun: time } : rest;
	});
}

/**
 * Puts `recipes` in the Bundle. An Item they use that isn't listed yet is
 * added with an empty display name, counted in pieces. Items they no longer
 * use stay listed. An Item whose chosen Recipe no longer makes it forgets
 * that choice.
 */
function withRecipes(bundle: Bundle, recipes: Recipe[]): Bundle {
	const items = bundle.items.map((item) => {
		const chosen = item.chosenRecipe;
		if (chosen === undefined) return item;
		const recipe = recipes[chosen];
		return recipe && makes(recipe, item.id)
			? item
			: withChosenRecipe(item, undefined);
	});
	const known = new Set(items.map((item) => item.id));
	for (const id of usedItems(recipes)) {
		if (!known.has(id)) items.push({ id, name: "", unit: "pieces" });
	}
	return { ...bundle, items, recipes };
}
