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
 * A flow of one Item in a Flowsheet, a node of its graph. An Item can have
 * several Streams, told apart by their numbers, from 1. The player sees a
 * Stream named by its Item's display name and its number: Iron Ingot 1, Iron
 * Ingot 2. A number never changes, so when a Stream goes, the numbers of the
 * others stay.
 */
export interface Stream {
	item: ItemId;
	/** The Stream's number among the Streams of `item`. */
	stream: number;
}

/** A Stream as its Flowsheet holds it, with the amount the player fixed for it. */
export interface FlowsheetStream extends Stream {
	/**
	 * The Fixed amount the player set in place of the worked-out one: how much
	 * the Stream gets from the Processes that put into it, in rate mode per the
	 * rate unit. Missing while it is worked out, and on a Stream no Process
	 * puts into.
	 */
	fixed?: Fraction;
}

/**
 * An Item, and how much of it a Flowsheet is meant to produce, taken out of
 * the Stream of `item` numbered `stream`: in total mode a whole number above
 * 0, in rate mode a rate above 0 per the Flowsheet's rate unit. A rate is
 * exact, so changing the rate unit and back never changes it, even when the
 * new unit can't write it as a decimal (1 per minute is 1/60 per second).
 */
export interface Target extends Stream {
	amount: Fraction;
}

/**
 * One use of a Recipe, a node of a Flowsheet's graph. What it draws from
 * Streams and puts into them are the Flowsheet's connections.
 */
export interface Process {
	/**
	 * The index of its Recipe in the Bundle's `recipes`. The Recipe stays live:
	 * editing it changes every Process that uses it.
	 */
	recipe: number;
	/**
	 * How many seconds one Run takes in this Process, in place of its Recipe's
	 * time per Run, for example for the RPM chosen for this Process.
	 */
	timePerRun?: Fraction;
	/**
	 * The Fixed amount the player set in place of the worked-out one, a whole
	 * number: in total mode its Runs, in rate mode its Machine count. Missing
	 * while it is worked out. An instant Process in rate mode has none.
	 */
	fixed?: Fraction;
}

/**
 * A connection between the Process at index `process` of a Flowsheet and one
 * of its Streams, an edge of its graph. It carries the Stream's Item: an
 * Ingredient the Process draws from the Stream, or an Output it puts into it.
 * A connection whose Item the Recipe no longer has carries nothing.
 */
export interface Connection extends Stream {
	process: number;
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
 * A production plan, stored as the graph the player builds (ADR-0006):
 * Streams and Processes are its nodes, `draws` and `puts` its edges, and
 * Targets take amounts out of Streams. Any number of Processes can put into a
 * Stream and draw from it. Each Ingredient of a Process draws from one or more
 * Streams of its Item, and each Output goes into one Stream of its Item. Two
 * Streams of the same Item never pass Items to each other. Every Stream has a
 * connection or a Target: one with neither is gone.
 */
export interface Flowsheet {
	/** The name the player gave the Flowsheet. Empty shows its place in the Bundle instead, such as "Flowsheet 2". */
	name: string;
	mode: Mode;
	/** The unit of rates in rate mode. Kept in total mode too, for switching back. */
	rateUnit: RateUnit;
	targets: Target[];
	/** In the order they came into the Flowsheet. */
	streams: FlowsheetStream[];
	processes: Process[];
	/** Each Stream an Ingredient of a Process draws from. */
	draws: Connection[];
	/** The Stream each Output of a Process goes into. */
	puts: Connection[];
}

export const emptyFlowsheet: Flowsheet = {
	name: "",
	mode: "total",
	rateUnit: "minute",
	targets: [],
	streams: [],
	processes: [],
	draws: [],
	puts: [],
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

/**
 * The Fixed amount the player typed as `text`: a whole number of 0 or above
 * when it must be `whole`, otherwise a decimal of 0 or above. Null when
 * `text` is anything else.
 */
export function parseFixedAmount(
	text: string,
	whole: boolean,
): Fraction | null {
	const amount = Fraction.parseDecimal(text);
	if (!amount || (whole && !amount.isWhole())) return null;
	return amount;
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
 * Puts `recipe` in place of the Recipe at `index`. Each Process that uses it
 * connects an Ingredient or Output the Recipe gains as when the Process was
 * added. A connection whose Item the Recipe no longer has stays, carrying
 * nothing, and carries again once the Recipe has the Item again. In rate
 * mode, a Process whose Runs become instant is unfixed. Nothing changes when
 * a Flowsheet in rate mode uses the Recipe and `recipe` has no time per Run.
 */
export function replaceRecipe(
	bundle: Bundle,
	index: number,
	recipe: Recipe,
): Bundle {
	if (
		recipe.timePerRun === undefined &&
		rateFlowsheetsUsing(bundle, index).length > 0
	) {
		return bundle;
	}
	const replaced = withRecipes(
		bundle,
		bundle.recipes.map((old, i) => (i === index ? recipe : old)),
	);
	return {
		...replaced,
		flowsheets: replaced.flowsheets.map((flowsheet) =>
			withoutVainFixes(
				connectUnconnected(flowsheet, replaced.recipes),
				replaced.recipes,
			),
		),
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

/** Removes an Item, unless a Recipe or a Flowsheet uses it. */
export function deleteItem(bundle: Bundle, id: ItemId): Bundle {
	if (itemsInUse(bundle).has(id)) return bundle;
	return { ...bundle, items: bundle.items.filter((item) => item.id !== id) };
}

/**
 * The Items a Recipe or a Flowsheet uses. A Flowsheet uses the Item of each
 * of its Streams, even one only a connection the Recipe no longer has reaches.
 */
export function itemsInUse(bundle: Bundle): Set<ItemId> {
	const items = usedItems(bundle.recipes);
	for (const { streams } of bundle.flowsheets) {
		for (const { item } of streams) items.add(item);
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
 * Whether a Flowsheet in `mode` can use `recipe`: in rate mode, only a Recipe
 * with a time per Run, instant included (ADR-0007).
 */
export function canUse(mode: Mode, recipe: Recipe): boolean {
	return mode === "total" || recipe.timePerRun !== undefined;
}

/**
 * The indexes of the Recipes that make `item` and that a Flowsheet in `mode`
 * can use: the Item's Default Recipe first, when it can use it, then the
 * others in order.
 */
export function usableRecipesMaking(
	bundle: Bundle,
	item: ItemId,
	mode: Mode,
): number[] {
	const chosen = defaultRecipe(bundle, item);
	const usable = recipesMaking(bundle, item).filter((index) => {
		const recipe = bundle.recipes[index];
		return !!recipe && canUse(mode, recipe);
	});
	return usable.includes(chosen ?? -1)
		? [chosen ?? -1, ...usable.filter((index) => index !== chosen)]
		: usable;
}

/**
 * The indexes of the Flowsheets in rate mode that use the Recipe at index
 * `recipe`, in order: they keep it from losing its time per Run.
 */
export function rateFlowsheetsUsing(bundle: Bundle, recipe: number): number[] {
	return flowsheetsUsing(bundle, recipe).filter(
		(index) => bundle.flowsheets[index]?.mode === "rate",
	);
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

/**
 * Adds an empty Flowsheet in `mode` after the ones the player designs. It
 * keeps that mode (ADR-0007).
 */
export function addFlowsheet(bundle: Bundle, mode: Mode): Bundle {
	return {
		...bundle,
		flowsheets: [...flowsheetsOf(bundle), { ...emptyFlowsheet, mode }],
	};
}

/**
 * Whether the Flowsheet at `index` can still change its mode: only the first
 * Flowsheet, which a Bundle starts on, while it has no Target and no Process
 * (ADR-0007).
 */
export function canChangeMode(bundle: Bundle, index: number): boolean {
	const flowsheet = flowsheetsOf(bundle)[index];
	return (
		index === 0 &&
		!!flowsheet &&
		flowsheet.targets.length === 0 &&
		flowsheet.processes.length === 0
	);
}

/** Switches the Flowsheet at `index` to `mode`, when it can still change its mode. */
export function changeMode(bundle: Bundle, index: number, mode: Mode): Bundle {
	if (!canChangeMode(bundle, index)) return bundle;
	return changeFlowsheet(bundle, index, (flowsheet) => ({
		...flowsheet,
		mode,
	}));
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

/** Adds `target`, and the Stream it takes from when the Flowsheet lacks it. */
export function addTarget(flowsheet: Flowsheet, target: Target): Flowsheet {
	return withStreams(
		{ ...flowsheet, targets: [...flowsheet.targets, target] },
		[target],
	);
}

/**
 * Puts `target` in place of the Target at `index`. The Stream the old Target
 * took from goes when nothing else connects to it.
 */
export function replaceTarget(
	flowsheet: Flowsheet,
	index: number,
	target: Target,
): Flowsheet {
	const replaced = {
		...flowsheet,
		targets: flowsheet.targets.map((old, i) => (i === index ? target : old)),
	};
	return withoutLooseStreams(withStreams(replaced, [target]));
}

/**
 * Removes the Target at `index`. Processes stay, until `changeConnections`
 * removes those that then lead to no Target. The Stream it took from goes
 * when nothing else connects to it.
 */
export function removeTarget(flowsheet: Flowsheet, index: number): Flowsheet {
	return withoutLooseStreams({
		...flowsheet,
		targets: flowsheet.targets.filter((_, i) => i !== index),
	});
}

/**
 * Makes the Input of `stream`, in the Flowsheet at `index`, with the Recipe at
 * index `recipe`: adds a Process of it that puts the Output it is made for
 * into `stream` and every other Output into a new Stream of its Item. Each
 * Ingredient draws from the Stream of its Item numbered in `draws`, or else
 * from its Item's first Stream, or a new one when the Item has none. The
 * Recipe becomes the Item's Default Recipe. Nothing changes when the Recipe
 * doesn't make the Item, or the Flowsheet can't use it.
 */
export function expandItem(
	bundle: Bundle,
	index: number,
	stream: Stream,
	recipe: number,
	draws: Record<ItemId, number>,
): Bundle {
	const used = bundle.recipes[recipe];
	const mode = flowsheetsOf(bundle)[index]?.mode ?? "total";
	if (!used || !makes(used, stream.item) || !canUse(mode, used)) return bundle;
	const expanded = changeFlowsheet(bundle, index, (flowsheet) => {
		const added = withStreams(
			{ ...flowsheet, processes: [...flowsheet.processes, { recipe }] },
			[stream],
		);
		return connectProcess(added, flowsheet.processes.length, used, {
			draws,
			puts: { [stream.item]: stream.stream },
		});
	});
	return setDefaultRecipe(expanded, stream.item, recipe);
}

/**
 * Connects each Ingredient and Output of each Process that no connection
 * carries yet, as when the Process was added: what a Process does when its
 * Recipe gains an Ingredient or an Output. `recipes` are the Bundle's.
 * Returns `flowsheet` itself when everything is connected already.
 */
export function connectUnconnected(
	flowsheet: Flowsheet,
	recipes: Recipe[],
): Flowsheet {
	return flowsheet.processes.reduce((connected, process, index) => {
		const recipe = recipes[process.recipe];
		return recipe ? connectProcess(connected, index, recipe, {}) : connected;
	}, flowsheet);
}

/**
 * Connects each Ingredient and Output of the Process at `process`, whose
 * Recipe is `recipe`, that no connection carries yet. An Ingredient draws from
 * the Stream of its Item numbered in `chosen.draws`, or else from its Item's
 * first Stream, or a new one when the Item has none. An Output goes into the
 * Stream numbered in `chosen.puts`, or else into a new Stream of its Item.
 */
function connectProcess(
	flowsheet: Flowsheet,
	process: number,
	recipe: Recipe,
	chosen: { draws?: Record<ItemId, number>; puts?: Record<ItemId, number> },
): Flowsheet {
	const has = (connections: Connection[], item: ItemId) =>
		connections.some(
			(connection) =>
				connection.process === process && connection.item === item,
		);
	// Ingredients first, so a Recipe that makes its own Ingredient, as a tree
	// farm does, draws from one Stream and puts into another.
	let connected = flowsheet;
	for (const item of new Set(recipe.ingredients.map(({ item }) => item))) {
		if (has(connected.draws, item)) continue;
		const stream = chosen.draws?.[item] ?? firstStream(connected.streams, item);
		connected = withStreams(
			{ ...connected, draws: [...connected.draws, { process, item, stream }] },
			[{ item, stream }],
		);
	}
	for (const item of new Set(recipe.outputs.map(({ item }) => item))) {
		if (has(connected.puts, item)) continue;
		const stream = chosen.puts?.[item] ?? newStream(connected.streams, item);
		connected = withStreams(
			{ ...connected, puts: [...connected.puts, { process, item, stream }] },
			[{ item, stream }],
		);
	}
	return connected;
}

/** Names a Stream in text, unlike any other Stream: `minecraft:stick#2`. */
export function streamKey({ item, stream }: Stream): string {
	return `${item}#${stream}`;
}

/** The Streams that the Outputs of the Process at `process` go into. */
export function outputStreams(flowsheet: Flowsheet, process: number): Stream[] {
	return flowsheet.puts
		.filter((put) => put.process === process)
		.map(({ item, stream }) => ({ item, stream }));
}

/** The Stream that the `item` Output of the Process at `process` goes into, if it goes into one. */
export function outputStream(
	flowsheet: Flowsheet,
	process: number,
	item: ItemId,
): Stream | undefined {
	const put = flowsheet.puts.find(
		(connection) => connection.process === process && connection.item === item,
	);
	return put && { item: put.item, stream: put.stream };
}

/**
 * Sends the Output of the Process at `process` whose Item is `stream`'s into
 * `stream`, instead of where it went before. The Stream it went into goes when
 * nothing else connects to it.
 */
export function setOutputStream(
	flowsheet: Flowsheet,
	process: number,
	stream: Stream,
): Flowsheet {
	const put: Connection = { process, ...stream };
	const isIt = (connection: Connection) =>
		connection.process === process && connection.item === stream.item;
	const puts = flowsheet.puts.some(isIt)
		? flowsheet.puts.map((connection) => (isIt(connection) ? put : connection))
		: [...flowsheet.puts, put];
	return withoutLooseStreams(withStreams({ ...flowsheet, puts }, [stream]));
}

/**
 * Makes the Ingredient that `draw` connects draw from the Stream of its Item
 * numbered `stream` in place of `draw`'s, in the same place among the Streams
 * it draws from. When it draws from that Stream already, it just stops
 * drawing from `draw`'s. A Stream nothing connects to any more goes.
 */
export function moveDraw(
	flowsheet: Flowsheet,
	draw: Connection,
	stream: number,
): Flowsheet {
	const moved: Connection = { ...draw, stream };
	const draws = flowsheet.draws.map((connection) =>
		isSame(connection, draw) ? moved : connection,
	);
	return withoutLooseStreams(
		withStreams({ ...flowsheet, draws: withoutRepeats(draws) }, [moved]),
	);
}

/**
 * Makes the Ingredient of `draw`'s Item draw from `draw`'s Stream too, after
 * the Streams it draws from already. The Stream is added when it is new.
 */
export function addDraw(flowsheet: Flowsheet, draw: Connection): Flowsheet {
	if (flowsheet.draws.some((connection) => isSame(connection, draw))) {
		return flowsheet;
	}
	return withStreams({ ...flowsheet, draws: [...flowsheet.draws, draw] }, [
		draw,
	]);
}

/** Which of a Flowsheet's connections: the Streams Ingredients draw from, or those Outputs go into. */
export type Way = "draws" | "puts";

/**
 * Whether `recipe` has the Item `item` of a connection that goes `way`: as an
 * Ingredient for one a Process draws, as an Output for one it puts. A
 * connection whose Item its Process's Recipe no longer has carries nothing,
 * and shows as invalid.
 */
export function carries(recipe: Recipe, way: Way, item: ItemId): boolean {
	const uses = way === "draws" ? recipe.ingredients : recipe.outputs;
	return uses.some((use) => use.item === item);
}

/**
 * Removes `connection`, one of the Flowsheet's `way`: a connection to an
 * Ingredient or Output its Process's Recipe no longer has, or one of several
 * Streams an Ingredient draws from. `recipes` are the Bundle's. An Ingredient
 * keeps the last Stream it draws from, and an Output the Stream it goes into,
 * so removing either changes nothing. A Stream nothing connects to any more
 * goes.
 */
export function disconnect(
	flowsheet: Flowsheet,
	recipes: Recipe[],
	way: Way,
	connection: Connection,
): Flowsheet {
	const kept = flowsheet[way].filter((other) => !isSame(other, connection));
	const removed = withoutLooseStreams({ ...flowsheet, [way]: kept });
	// Each Ingredient and Output that loses its last connection would be connected again.
	return connectUnconnected(removed, recipes) === removed ? removed : flowsheet;
}

/**
 * Makes each Ingredient that draws from `from`, and each Target that takes
 * from it, use the Stream of its Item numbered `stream` instead, all at once.
 * The Outputs that go into `from` stay, so it goes only when no Output does.
 */
export function drawFrom(
	flowsheet: Flowsheet,
	from: Stream,
	stream: number,
): Flowsheet {
	const key = streamKey(from);
	const moved = <T extends Stream>(use: T): T =>
		streamKey(use) === key ? { ...use, stream } : use;
	return withoutLooseStreams(
		withStreams(
			{
				...flowsheet,
				targets: flowsheet.targets.map(moved),
				draws: withoutRepeats(flowsheet.draws.map(moved)),
			},
			[{ item: from.item, stream }],
		),
	);
}

/** Whether `a` and `b` connect the same Process and Stream. */
function isSame(a: Connection, b: Connection): boolean {
	return a.process === b.process && streamKey(a) === streamKey(b);
}

/** `connections` with only the first of any that connect the same Process and Stream. */
function withoutRepeats(connections: Connection[]): Connection[] {
	return connections.filter(
		(connection, i) =>
			connections.findIndex((other) => isSame(other, connection)) === i,
	);
}

/** A change to a Flowsheet. */
export type FlowsheetChange = (flowsheet: Flowsheet) => Flowsheet;

/**
 * Changes `flowsheet` by `change`, which keeps its Processes in their places,
 * and then removes every Process that led to a Target before the change and
 * no longer does. A Stream that a remaining Process still puts into stays,
 * and what nothing draws from it is a Leftover. `removed` lists the indexes of
 * the Processes that go, in order, so the player can confirm them first.
 */
export function changeConnections(
	flowsheet: Flowsheet,
	change: FlowsheetChange,
): { flowsheet: Flowsheet; removed: number[] } {
	const changed = change(flowsheet);
	const led = processesLeadingToTargets(flowsheet);
	const leading = processesLeadingToTargets(changed);
	const removed = [...changed.processes.keys()].filter(
		(i) => led.has(i) && !leading.has(i),
	);
	return {
		flowsheet:
			removed.length === 0 ? changed : withoutProcesses(changed, removed),
		removed,
	};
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

/** `flowsheet` with each of `streams` it lacks, after its own. */
function withStreams(flowsheet: Flowsheet, streams: Stream[]): Flowsheet {
	const known = new Set(flowsheet.streams.map(streamKey));
	const added: Stream[] = [];
	for (const { item, stream } of streams) {
		const key = streamKey({ item, stream });
		if (known.has(key)) continue;
		known.add(key);
		added.push({ item, stream });
	}
	return added.length === 0
		? flowsheet
		: { ...flowsheet, streams: [...flowsheet.streams, ...added] };
}

/**
 * `flowsheet` without the Streams that no Target or connection uses, and with
 * the Streams that no Process puts into unfixed; itself when every Stream has
 * a use and every fixed Stream a Process.
 */
export function withoutLooseStreams(flowsheet: Flowsheet): Flowsheet {
	const used = new Set(
		[...flowsheet.targets, ...flowsheet.draws, ...flowsheet.puts].map(
			streamKey,
		),
	);
	const putInto = new Set(flowsheet.puts.map(streamKey));
	const isLooseFix = (stream: FlowsheetStream) =>
		!!stream.fixed && !putInto.has(streamKey(stream));
	const streams = flowsheet.streams
		.filter((stream) => used.has(streamKey(stream)))
		.map((stream) => {
			if (!isLooseFix(stream)) return stream;
			const { fixed: _, ...unfixed } = stream;
			return unfixed;
		});
	return streams.length === flowsheet.streams.length &&
		!flowsheet.streams.some(isLooseFix)
		? flowsheet
		: { ...flowsheet, streams };
}

/** The Streams of `item` in `streams`, by number. */
export function streamsOfItem(streams: Stream[], item: ItemId): Stream[] {
	return streams
		.filter((stream) => stream.item === item)
		.sort((a, b) => a.stream - b.stream);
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
 * Removes the Process at `index`, its connections, and every Process that
 * then no longer leads to any Target, like folding a branch back up. A Stream
 * nothing connects to any more goes.
 */
export function removeProcess(flowsheet: Flowsheet, index: number): Flowsheet {
	return withoutProcesses(flowsheet, processesRemovedWith(flowsheet, index));
}

/**
 * The indexes of the Processes that removing the Process at `index` removes,
 * in the Flowsheet's order: it, and every Process that then no longer leads to
 * any Target.
 */
export function processesRemovedWith(
	flowsheet: Flowsheet,
	index: number,
): number[] {
	const leading = processesLeadingToTargets(flowsheet, index);
	return [...flowsheet.processes.keys()].filter((i) => !leading.has(i));
}

/**
 * The indexes of the Processes that lead to a Target, leaving out the one at
 * `without`, if given. A Process leads to a Target when a Target takes from a
 * Stream it puts into, or when a Process that leads to a Target draws from
 * one.
 */
function processesLeadingToTargets(
	flowsheet: Flowsheet,
	without?: number,
): Set<number> {
	const leading = new Set<number>();
	const reached = new Set<string>();
	const reach = (stream: Stream) => {
		const key = streamKey(stream);
		if (reached.has(key)) return;
		reached.add(key);
		for (const { process, ...into } of flowsheet.puts) {
			if (process === without || leading.has(process)) continue;
			if (streamKey(into) !== key) continue;
			leading.add(process);
			for (const draw of flowsheet.draws) {
				if (draw.process === process) reach(draw);
			}
		}
	};
	for (const target of flowsheet.targets) reach(target);
	return leading;
}

/**
 * `flowsheet` without the Processes at `removed` and their connections. The
 * other Processes move up into their places, and a Stream nothing connects to
 * any more goes.
 */
function withoutProcesses(flowsheet: Flowsheet, removed: number[]): Flowsheet {
	const gone = new Set(removed);
	const kept = [...flowsheet.processes.keys()].filter((i) => !gone.has(i));
	/** The index each Process that stays moves to. */
	const moved = new Map(kept.map((old, i) => [old, i]));
	const reconnected = (connections: Connection[]) =>
		connections.flatMap((connection) => {
			const process = moved.get(connection.process);
			return process === undefined ? [] : [{ ...connection, process }];
		});
	return withoutLooseStreams({
		...flowsheet,
		processes: flowsheet.processes.filter((_, i) => !gone.has(i)),
		draws: reconnected(flowsheet.draws),
		puts: reconnected(flowsheet.puts),
	});
}

/**
 * Changes the rate unit. In rate mode each Target and each fixed Stream keeps
 * its rate, so its amount changes with the unit: 30 per minute becomes 0.5
 * per second. A Machine count has no unit, so it stays.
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
		streams: flowsheet.streams.map((stream) =>
			stream.fixed ? { ...stream, fixed: stream.fixed.times(factor) } : stream,
		),
	};
}

/**
 * Gives the Process at `index` its own time per Run, in place of its Recipe's,
 * or with null takes it away, so the Process follows its Recipe again. In rate
 * mode, a Process whose Runs become instant is unfixed. `recipes` are the
 * Bundle's.
 */
export function changeTimePerRun(
	flowsheet: Flowsheet,
	index: number,
	time: Fraction | null,
	recipes: Recipe[],
): Flowsheet {
	const changed = changeProcess(flowsheet, index, (process) => {
		const { timePerRun: _, ...rest } = process;
		return time ? { ...rest, timePerRun: time } : rest;
	});
	return withoutVainFixes(changed, recipes);
}

/**
 * `flowsheet` with the Processes it can't fix unfixed, such as an instant
 * Process in rate mode; itself when none of those is fixed.
 */
function withoutVainFixes(flowsheet: Flowsheet, recipes: Recipe[]): Flowsheet {
	const isFixedInVain = (process: Process) => {
		const recipe = recipes[process.recipe];
		return !!process.fixed && !!recipe && !canFix(flowsheet, process, recipe);
	};
	if (!flowsheet.processes.some(isFixedInVain)) return flowsheet;
	return {
		...flowsheet,
		processes: flowsheet.processes.map((process) => {
			if (!isFixedInVain(process)) return process;
			const { fixed: _, ...unfixed } = process;
			return unfixed;
		}),
	};
}

/**
 * Whether the player can fix `process` of `flowsheet`, whose Recipe is
 * `recipe`: always in total mode, where its Runs are fixed, and in rate mode
 * when its Runs take time, as its Machine count is fixed there (ADR-0007).
 */
export function canFix(
	flowsheet: Flowsheet,
	process: Process,
	recipe: Recipe,
): boolean {
	return (
		flowsheet.mode === "total" ||
		(timePerRun(process, recipe)?.isPositive() ?? false)
	);
}

/**
 * Fixes the Process at `index` at `amount`, a whole number: in total mode its
 * Runs, in rate mode its Machine count. With null, unfixes it, so its Runs are
 * worked out again. A Process the player can't fix, such as an instant one in
 * rate mode, stays as it is. `recipes` are the Bundle's.
 */
export function fixProcess(
	flowsheet: Flowsheet,
	index: number,
	amount: Fraction | null,
	recipes: Recipe[],
): Flowsheet {
	return changeProcess(flowsheet, index, (process) => {
		const { fixed: _, ...unfixed } = process;
		if (!amount) return unfixed;
		const recipe = recipes[process.recipe];
		if (recipe && !canFix(flowsheet, process, recipe)) return process;
		return { ...unfixed, fixed: amount };
	});
}

/** Whether a Process of `flowsheet` puts into `stream`. */
export function isPutInto(flowsheet: Flowsheet, stream: Stream): boolean {
	const key = streamKey(stream);
	return flowsheet.puts.some((put) => streamKey(put) === key);
}

/** The Fixed amount of `stream` in `flowsheet`, when the player fixed one. */
export function fixedAmount(
	flowsheet: Flowsheet,
	stream: Stream,
): Fraction | undefined {
	const key = streamKey(stream);
	return flowsheet.streams.find((listed) => streamKey(listed) === key)?.fixed;
}

/**
 * Fixes how much `stream` gets from the Processes that put into it at
 * `amount`, in rate mode per the rate unit; with null, unfixes it, so the
 * amount is worked out again. A Stream that no Process puts into has nothing
 * to fix, so it stays as it is.
 */
export function fixStream(
	flowsheet: Flowsheet,
	stream: Stream,
	amount: Fraction | null,
): Flowsheet {
	if (amount && !isPutInto(flowsheet, stream)) return flowsheet;
	const key = streamKey(stream);
	return {
		...flowsheet,
		streams: flowsheet.streams.map((listed) => {
			if (streamKey(listed) !== key) return listed;
			const { fixed: _, ...unfixed } = listed;
			return amount ? { ...unfixed, fixed: amount } : unfixed;
		}),
	};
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
