import { Fraction } from "./fraction";

/**
 * What tells an Item apart from every other Item in its Bundle: its Minecraft
 * ID when the player knows it, such as `create:brass_ingot`, or any other
 * text, such as `raw_iron` (ADR-0009).
 */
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
 * A Stream the player wants, the Stream of `item` numbered `stream`, and how
 * much of its Item the Flowsheet is meant to produce into it for the player
 * to take out (ADR-0010): in total mode a whole number above 0, in rate mode
 * a rate above 0 per the Flowsheet's rate unit. Processes put into it as into
 * any Stream, and others may draw from it too. A rate is exact, so changing
 * the rate unit and back never changes it, even when the new unit can't write
 * it as a decimal (1 per minute is 1/60 per second).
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
	 * The Fixed amount the player set in place of the worked-out Runs. Missing
	 * while they are worked out.
	 */
	fixed?: ProcessFix;
}

/**
 * How the player fixed a Process: in total mode at its Runs, a whole number;
 * in rate mode at how much of its Output `output` it makes per the rate unit
 * (ADR-0007).
 */
export type ProcessFix =
	| { runs: Fraction }
	| { output: ItemId; rate: Fraction };

/**
 * A connection between the Process at index `process` of a Flowsheet and one
 * of its Streams, an edge of its graph. It carries the Stream's Item: an
 * Ingredient the Process draws from the Stream, or an Output it puts into it.
 * A connection whose Item the Recipe no longer has carries nothing.
 */
export interface Connection extends Stream {
	process: number;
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
 * A production plan, stored as the graph the player builds (ADR-0006,
 * ADR-0010): Streams and Processes are its nodes, `draws` and `puts` its
 * edges, and Targets are the Streams the player wants. Any number of
 * Processes can put into a Stream and draw from it. Each Ingredient of a
 * Process draws from one or more Streams of its Item, or from none, and is
 * then gathered; each Output goes into one Stream of its Item. Two Streams of
 * the same Item never pass Items to each other. Every Stream has a connection
 * or a Target: one with neither is gone.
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

/**
 * Whether `id` can be an Item's ID: any text with more than spaces in it
 * (ADR-0009). The Minecraft ID when the player knows it, such as
 * `minecraft:iron_ingot`, or any other, such as `raw_iron`.
 */
export function isItemId(id: string): boolean {
	return id.trim() !== "";
}

/** Whether `name` can be an Item's display name: any text with more than spaces in it. */
export function isItemName(name: string): boolean {
	return name.trim() !== "";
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

/** The percentage in `text` the player typed, such as 12.5, or NaN when it has anything else. */
export function parseChance(text: string): number {
	return /^(\d+\.?\d*|\.\d+)$/.test(text.trim()) ? Number(text) : Number.NaN;
}

/** What the player sees for an Item: its display name, or its ID when the name is empty. */
export function displayName(item: Item): string {
	return item.name.trim() || item.id;
}

/**
 * An Item as the player sees it where Items are listed for choosing: its
 * display name and its ID, such as "Oak Planks (minecraft:oak_planks)", so
 * Items of the same name differ. Its ID alone when the name is empty or is
 * the ID.
 */
export function nameAndId(item: Item): string {
	const name = displayName(item);
	return name === item.id ? name : `${name} (${item.id})`;
}

/**
 * The Items whose display name or ID has `search` in it, ignoring case and the
 * spaces around it, first those whose name or ID is the search. Every Item
 * while the search is empty.
 */
export function searchItems(items: Item[], search: string): Item[] {
	const searched = search.trim().toLowerCase();
	if (searched === "") return items;
	const texts = (item: Item) =>
		[displayName(item), item.id].map((text) => text.toLowerCase());
	const isSearched = (item: Item) => texts(item).includes(searched);
	return [
		...items.filter(isSearched),
		...items.filter(
			(item) =>
				!isSearched(item) &&
				texts(item).some((text) => text.includes(searched)),
		),
	];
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
 * added: the Ingredient to its Item's first Stream, or gathered when the Item
 * has none; the Output into a new Stream. An Ingredient the Recipe had
 * already stays as it was, gathered or not. A connection whose Item the
 * Recipe no longer has stays, carrying nothing, and carries again once the
 * Recipe has the Item again. A Process fixed by an Output the Recipe no
 * longer makes is unfixed.
 */
export function replaceRecipe(
	bundle: Bundle,
	index: number,
	recipe: Recipe,
): Bundle {
	const had = new Set(
		bundle.recipes[index] ? ingredientItems(bundle.recipes[index]) : [],
	);
	const gained = ingredientItems(recipe).filter((item) => !had.has(item));
	const replaced = withRecipes(
		bundle,
		bundle.recipes.map((old, i) => (i === index ? recipe : old)),
	);
	return {
		...replaced,
		flowsheets: replaced.flowsheets.map((flowsheet) => {
			const gainedConnected = flowsheet.processes.reduce(
				(connected, process, p) =>
					process.recipe === index
						? connectIngredients(connected, p, gained, {})
						: connected,
				flowsheet,
			);
			return withoutVainFixes(
				connectUnconnected(gainedConnected, replaced.recipes),
				replaced.recipes,
			);
		}),
	};
}

/**
 * Deletes the Recipe at `index` and, in each Flowsheet, the Processes that use
 * it, as when the player removes them: with every Process that then leads to
 * no Target. Processes keep using the same Recipes, now at their new indexes.
 * The Recipe's Items stay listed.
 */
export function deleteRecipe(bundle: Bundle, index: number): Bundle {
	return withoutRecipes(bundle, [index]);
}

/**
 * Deletes the Item `id` with what uses it: every Recipe that makes or uses it,
 * as `deleteRecipe` does, and then, in each Flowsheet, its Targets and every
 * connection to a Stream of it, even one that carries nothing, as when the
 * player removes them. The other Items stay listed, even those only the
 * deleted Recipes used.
 */
export function deleteItem(bundle: Bundle, id: ItemId): Bundle {
	const recipesUsing = bundle.recipes.flatMap((recipe, index) =>
		usedItems([recipe]).has(id) ? [index] : [],
	);
	const deleted = withoutRecipes(bundle, recipesUsing);
	return {
		...deleted,
		items: deleted.items.filter((item) => item.id !== id),
		flowsheets: deleted.flowsheets.map(
			(flowsheet) =>
				changeConnections(flowsheet, (kept) => withoutItem(kept, id)).flowsheet,
		),
	};
}

/**
 * `bundle` without the Recipes at `gone` and, in each Flowsheet, their
 * Processes, with every Process that then leads to no Target. Processes and
 * Default Recipes keep the same Recipes, now at their new indexes.
 */
function withoutRecipes(bundle: Bundle, gone: number[]): Bundle {
	/** The new index of the Recipe at `old`, any but a deleted one. */
	const moved = (old: number) =>
		old - gone.filter((index) => index < old).length;
	const deleted = withRecipes(
		{
			...bundle,
			items: bundle.items.map((listed) =>
				listed.chosenRecipe === undefined
					? listed
					: withChosenRecipe(
							listed,
							gone.includes(listed.chosenRecipe)
								? undefined
								: moved(listed.chosenRecipe),
						),
			),
		},
		bundle.recipes.filter((_, i) => !gone.includes(i)),
	);
	return {
		...deleted,
		flowsheets: bundle.flowsheets.map((flowsheet) => {
			const kept = withoutProcessesOf(flowsheet, gone);
			return {
				...kept,
				processes: kept.processes.map((process) => ({
					...process,
					recipe: moved(process.recipe),
				})),
			};
		}),
	};
}

/**
 * An Item the player adds: its display name, its unit, and the ID the player
 * typed, if any.
 */
export type NewItem = Pick<Item, "name" | "unit"> & { id?: ItemId };

/**
 * Adds `item` to the Bundle's Items, with an ID made from its name when it has
 * none (`idFromName`). Nothing changes when its name is empty, or when that
 * can't be its ID (`itemIdProblem`).
 */
export function addItem(bundle: Bundle, item: NewItem): Bundle {
	const id = item.id ?? idFromName(bundle.items, item.name);
	if (!isItemName(item.name) || itemIdProblem(bundle.items, id)) return bundle;
	return {
		...bundle,
		items: [...bundle.items, { id, name: item.name, unit: item.unit }],
	};
}

/** Why some text can't be an Item's ID: it is empty, or another Item has it. */
export type ItemIdProblem = "empty" | "taken";

/**
 * Why `id` can't be the ID of an Item among `items`, if given the one whose ID
 * is `current`: it is "empty", or another Item has it. Null when it can be.
 */
export function itemIdProblem(
	items: Item[],
	id: ItemId,
	current?: ItemId,
): ItemIdProblem | null {
	if (!isItemId(id)) return "empty";
	return id !== current && items.some((item) => item.id === id)
		? "taken"
		: null;
}

/**
 * The ID a new Item named `name` gets when the player types none: the name in
 * lower case with `_` for each space, such as `raw_iron` for Raw Iron,
 * followed by `_2`, `_3`, and so on when one of `items` has that ID already.
 * Empty when the name is.
 */
export function idFromName(items: Item[], name: string): ItemId {
	const made = name.trim().toLowerCase().replace(/\s/g, "_");
	if (made === "") return "";
	const taken = new Set(items.map(({ id }) => id));
	if (!taken.has(made)) return made;
	let number = 2;
	while (taken.has(`${made}_${number}`)) number++;
	return `${made}_${number}`;
}

/**
 * Changes an Item's display name. Another Item can have the same name. Nothing
 * changes when the name is empty.
 */
export function renameItem(bundle: Bundle, id: ItemId, name: string): Bundle {
	if (!isItemName(name)) return bundle;
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === id ? { ...item, name } : item,
		),
	};
}

/**
 * Changes the ID of the Item `from` to `to` everywhere the Bundle refers to
 * it: its Recipes, and in each Flowsheet its Targets, Streams, connections,
 * and the Processes fixed by it. The Item keeps its place, its display name,
 * its unit, and its Default Recipe. Nothing changes when `to` can't be its ID
 * (`itemIdProblem`).
 */
export function changeItemId(bundle: Bundle, from: ItemId, to: ItemId): Bundle {
	if (from === to || itemIdProblem(bundle.items, to, from)) return bundle;
	const withNewId = <T extends { item: ItemId }>(use: T): T =>
		use.item === from ? { ...use, item: to } : use;
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === from ? { ...item, id: to } : item,
		),
		recipes: bundle.recipes.map((recipe) => ({
			...recipe,
			ingredients: recipe.ingredients.map(withNewId),
			outputs: recipe.outputs.map(withNewId),
		})),
		flowsheets: bundle.flowsheets.map((flowsheet) => ({
			...flowsheet,
			targets: flowsheet.targets.map(withNewId),
			streams: flowsheet.streams.map(withNewId),
			processes: flowsheet.processes.map((process) =>
				process.fixed &&
				"output" in process.fixed &&
				process.fixed.output === from
					? { ...process, fixed: { ...process.fixed, output: to } }
					: process,
			),
			draws: flowsheet.draws.map(withNewId),
			puts: flowsheet.puts.map(withNewId),
		})),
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

/** The indexes of the Recipes that have `item` as an Ingredient, each once. */
export function recipesUsing(bundle: Bundle, item: ItemId): number[] {
	return bundle.recipes.flatMap((recipe, index) =>
		ingredientItems(recipe).includes(item) ? [index] : [],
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
 * The indexes of the Recipes that make `item`, to make it with: its Default
 * Recipe first, then the others in the Bundle's order.
 */
export function recipeChoices(bundle: Bundle, item: ItemId): number[] {
	const chosen = defaultRecipe(bundle, item);
	if (chosen === undefined) return [];
	return [
		chosen,
		...recipesMaking(bundle, item).filter((index) => index !== chosen),
	];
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
 * Removes every Target of `stream`, so the player no longer wants it. It
 * stays a Stream while something connects to it. Processes stay, until
 * `changeConnections` removes those that then lead to no Target.
 */
export function removeTargetsOf(
	flowsheet: Flowsheet,
	stream: Stream,
): Flowsheet {
	const key = streamKey(stream);
	return withoutLooseStreams({
		...flowsheet,
		targets: flowsheet.targets.filter((target) => streamKey(target) !== key),
	});
}

/**
 * Makes the Input of `stream`, in the Flowsheet at `index`, with the Recipe at
 * index `recipe`: adds a Process of it that puts the Output it is made for
 * into `stream` and every other Output into a new Stream of its Item. Each
 * Ingredient draws from the Stream of its Item numbered in `draws`, or else
 * from its Item's first Stream, or is gathered when the Item has none. The
 * Recipe becomes the Item's Default Recipe. Nothing changes when the Recipe
 * doesn't make the Item.
 */
export function expandItem(
	bundle: Bundle,
	index: number,
	stream: Stream,
	recipe: number,
	draws: Record<ItemId, number>,
): Bundle {
	const used = bundle.recipes[recipe];
	if (!used || !makes(used, stream.item)) return bundle;
	const expanded = changeFlowsheet(bundle, index, (flowsheet) => {
		const process = flowsheet.processes.length;
		const added = withStreams(
			{ ...flowsheet, processes: [...flowsheet.processes, { recipe }] },
			[stream],
		);
		return connectOutputs(
			connectIngredients(added, process, ingredientItems(used), draws),
			process,
			used,
			{ [stream.item]: stream.stream },
		);
	});
	return setDefaultRecipe(expanded, stream.item, recipe);
}

/** The Ingredient of `item` of the Process at index `process`. */
export interface ProcessIngredient {
	process: number;
	item: ItemId;
}

/**
 * Where an Input enters a Flowsheet: into a Stream, or at an Ingredient that
 * draws from no Stream (ADR-0010).
 */
export type InputPlace = Stream | ProcessIngredient;

/** Whether `input` is gathered at an Ingredient rather than into a Stream. */
export function isAtIngredient(input: InputPlace): input is ProcessIngredient {
	return "process" in input;
}

/**
 * Whether the Ingredient of `ingredient.item` of a Process in `flowsheet`,
 * whose Recipe is among `recipes`, draws from no Stream, so it is gathered.
 */
export function isGathered(
	flowsheet: Flowsheet,
	recipes: Recipe[],
	{ process, item }: ProcessIngredient,
): boolean {
	const recipe = recipes[flowsheet.processes[process]?.recipe ?? -1];
	return (
		!!recipe &&
		carries(recipe, "draws", item) &&
		!connects(flowsheet.draws, process, item)
	);
}

/**
 * Makes `ingredient`, gathered in the Flowsheet at `index`, with the Recipe
 * at index `recipe` (ADR-0010): adds a Process of it that puts the Output it
 * is made for into a new Stream that only `ingredient` draws from, and every
 * other Output into a new Stream of its Item. Other Ingredients that gather
 * the same Item keep gathering. The new Process's own Ingredients draw as in
 * `expandItem`. The Recipe becomes the Item's Default Recipe. Nothing changes
 * when the Recipe doesn't make the Item, or the Ingredient isn't gathered.
 */
export function expandIngredient(
	bundle: Bundle,
	index: number,
	ingredient: ProcessIngredient,
	recipe: number,
	draws: Record<ItemId, number>,
): Bundle {
	const used = bundle.recipes[recipe];
	const gathering = flowsheetsOf(bundle)[index];
	if (
		!used ||
		!makes(used, ingredient.item) ||
		!gathering ||
		!isGathered(gathering, bundle.recipes, ingredient)
	) {
		return bundle;
	}
	const expanded = changeFlowsheet(bundle, index, (flowsheet) => {
		const process = flowsheet.processes.length;
		// Its own Ingredients first, so one of the Item it makes doesn't draw
		// from the Stream that is only `ingredient`'s.
		const added = connectIngredients(
			{ ...flowsheet, processes: [...flowsheet.processes, { recipe }] },
			process,
			ingredientItems(used),
			draws,
		);
		const { item } = ingredient;
		const stream = newStream(added.streams, item);
		const draw = { process: ingredient.process, item, stream };
		return connectOutputs(
			withStreams({ ...added, draws: [...added.draws, draw] }, [draw]),
			process,
			used,
			{ [item]: stream },
		);
	});
	return setDefaultRecipe(expanded, ingredient.item, recipe);
}

/**
 * Makes `ingredient`, in the Flowsheet at `index`, with the Recipe at index
 * `recipe`, in place of the Streams it draws from: it stops drawing from them
 * (`gatherIngredient`), which removes every Process that then leads to no
 * Target, as `changeConnections` does, and is then made as `expandIngredient`
 * makes a gathered Ingredient, its new Process's own Ingredients drawing from
 * their Items' first Streams. `removed` lists the indexes the Processes that
 * go had, so the player can confirm them first. Nothing changes when the
 * Recipe doesn't make the Item.
 */
export function remakeIngredient(
	bundle: Bundle,
	index: number,
	ingredient: ProcessIngredient,
	recipe: number,
): { bundle: Bundle; removed: number[] } {
	const used = bundle.recipes[recipe];
	const flowsheet = flowsheetsOf(bundle)[index];
	if (!used || !makes(used, ingredient.item) || !flowsheet) {
		return { bundle, removed: [] };
	}
	const { flowsheet: gathered, removed } = changeConnections(
		flowsheet,
		(flowsheet) => gatherIngredient(flowsheet, ingredient),
	);
	// Removing what fed only it never removes its own Process, which still
	// leads where it led.
	const process =
		ingredient.process - removed.filter((i) => i < ingredient.process).length;
	return {
		bundle: expandIngredient(
			changeFlowsheet(bundle, index, () => gathered),
			index,
			{ process, item: ingredient.item },
			recipe,
			{},
		),
		removed,
	};
}

/**
 * Where the player makes an Item in a Flowsheet: into a Stream, or at an
 * Ingredient, in place of the Streams it draws from, if any.
 */
export type MakingPlace = Stream | ProcessIngredient;

/**
 * Adds `recipe` as the Bundle's last Recipe, with the Items new to the Bundle
 * that it names (`newItems`).
 */
export function addRecipeWithItems(
	bundle: Bundle,
	recipe: Recipe,
	newItems: NewItem[],
): Bundle {
	return addRecipe(newItems.reduce(addItem, bundle), recipe);
}

/**
 * Adds `recipe`, which the player wrote to make the Item at `place` in the
 * Flowsheet at `index`, with the new Items it names (`addRecipeWithItems`),
 * and makes the Item with it there, as when the player picks a Recipe that
 * makes it: into the Stream `place` (`expandItem`), or at the Ingredient
 * `place` in place of the Streams it draws from, if any
 * (`remakeIngredient`). When `recipe` doesn't make the Item, it is only
 * added. `removed` lists the indexes the Processes that go had, so the player
 * can confirm them first.
 */
export function makeWithNewRecipe(
	bundle: Bundle,
	index: number,
	place: MakingPlace,
	recipe: Recipe,
	newItems: NewItem[],
): { bundle: Bundle; removed: number[] } {
	const added = addRecipeWithItems(bundle, recipe, newItems);
	const newRecipe = added.recipes.length - 1;
	return isAtIngredient(place)
		? remakeIngredient(added, index, place, newRecipe)
		: { bundle: expandItem(added, index, place, newRecipe, {}), removed: [] };
}

/**
 * Connects each Output of each Process that no connection carries yet into a
 * new Stream of its Item, as when the Process was added: what a Process does
 * when its Recipe gains an Output. An Ingredient that draws from no Stream is
 * gathered, so it stays as it is. `recipes` are the Bundle's. Returns
 * `flowsheet` itself when every Output is connected already.
 */
export function connectUnconnected(
	flowsheet: Flowsheet,
	recipes: Recipe[],
): Flowsheet {
	return flowsheet.processes.reduce((connected, process, index) => {
		const recipe = recipes[process.recipe];
		return recipe ? connectOutputs(connected, index, recipe, {}) : connected;
	}, flowsheet);
}

/** The Items `recipe` has as Ingredients, each once, in order. */
export function ingredientItems(recipe: Recipe): ItemId[] {
	return [...new Set(recipe.ingredients.map(({ item }) => item))];
}

/** The Items `recipe` has as Outputs, each once, in order. */
export function outputItems(recipe: Recipe): ItemId[] {
	return [...new Set(recipe.outputs.map(({ item }) => item))];
}

/** Whether `connections` has one between the Process at `process` and a Stream of `item`. */
export function connects(
	connections: Connection[],
	process: number,
	item: ItemId,
): boolean {
	return connections.some(
		(connection) => connection.process === process && connection.item === item,
	);
}

/**
 * Connects each Ingredient of the Process at `process` whose Item is in
 * `items` and that draws from no Stream yet: to the Stream of its Item
 * numbered in `draws`, or else to its Item's first Stream. When the Item has
 * no Stream, the Ingredient stays gathered.
 */
function connectIngredients(
	flowsheet: Flowsheet,
	process: number,
	items: ItemId[],
	draws: Record<ItemId, number>,
): Flowsheet {
	let connected = flowsheet;
	for (const item of items) {
		if (connects(connected.draws, process, item)) continue;
		const stream =
			draws[item] ?? streamsOfItem(connected.streams, item)[0]?.stream;
		if (stream === undefined) continue;
		connected = withStreams(
			{ ...connected, draws: [...connected.draws, { process, item, stream }] },
			[{ item, stream }],
		);
	}
	return connected;
}

/**
 * Connects each Output of the Process at `process`, whose Recipe is `recipe`,
 * that goes into no Stream yet: into the Stream of its Item numbered in
 * `puts`, or else into a new Stream of its Item.
 */
function connectOutputs(
	flowsheet: Flowsheet,
	process: number,
	recipe: Recipe,
	puts: Record<ItemId, number>,
): Flowsheet {
	let connected = flowsheet;
	for (const item of outputItems(recipe)) {
		if (connects(connected.puts, process, item)) continue;
		const stream = puts[item] ?? newStream(connected.streams, item);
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

/**
 * Makes `ingredient` draw from no Stream, so it is gathered (ADR-0010). A
 * Stream nothing connects to any more goes, unless it is a Target's. Returns
 * `flowsheet` itself when the Ingredient is gathered already.
 */
export function gatherIngredient(
	flowsheet: Flowsheet,
	{ process, item }: ProcessIngredient,
): Flowsheet {
	const draws = flowsheet.draws.filter(
		(draw) => draw.process !== process || draw.item !== item,
	);
	return draws.length === flowsheet.draws.length
		? flowsheet
		: withoutLooseStreams({ ...flowsheet, draws });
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
 * Removes `connection`, one of the Flowsheet's `way`: a Stream an Ingredient
 * draws from, or a connection to an Ingredient or Output its Process's Recipe
 * no longer has. An Ingredient that no longer draws from any Stream is
 * gathered (ADR-0010). An Output keeps the Stream it goes into, so removing
 * that changes nothing. `recipes` are the Bundle's. A Stream nothing connects
 * to any more goes, unless it is a Target's.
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

/**
 * `flowsheet` without the Processes of the Recipes at `recipes`, as when the
 * player removes them: with every Process that then leads to no Target. A
 * Stream nothing connects to any more goes.
 */
function withoutProcessesOf(
	flowsheet: Flowsheet,
	recipes: number[],
): Flowsheet {
	const gone = flowsheet.processes.flatMap((process, index) =>
		recipes.includes(process.recipe) ? [index] : [],
	);
	if (gone.length === 0) return flowsheet;
	const leading = processesLeadingToTargets(flowsheet, gone);
	return withoutProcesses(
		flowsheet,
		[...flowsheet.processes.keys()].filter((i) => !leading.has(i)),
	);
}

/**
 * `flowsheet` without the Targets of `item` and every connection to a Stream
 * of it, so those Streams go. Its Processes stay in their places.
 */
function withoutItem(flowsheet: Flowsheet, item: ItemId): Flowsheet {
	const isOther = (stream: Stream) => stream.item !== item;
	return withoutLooseStreams({
		...flowsheet,
		targets: flowsheet.targets.filter(isOther),
		draws: flowsheet.draws.filter(isOther),
		puts: flowsheet.puts.filter(isOther),
	});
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
 * then no longer leads to any Target, like folding a branch back up. Its
 * Streams stay, and gather what they then lack (ADR-0010), except a Stream
 * nothing connects to any more that isn't a Target's, which goes.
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
	const leading = processesLeadingToTargets(flowsheet, [index]);
	return [...flowsheet.processes.keys()].filter((i) => !leading.has(i));
}

/**
 * The indexes of the Processes that lead to a Target, leaving out those at
 * `without`. A Process leads to a Target when a Target takes from a
 * Stream it puts into, or when a Process that leads to a Target draws from
 * one.
 */
function processesLeadingToTargets(
	flowsheet: Flowsheet,
	without: number[] = [],
): Set<number> {
	const leading = new Set<number>();
	const reached = new Set<string>();
	const reach = (stream: Stream) => {
		const key = streamKey(stream);
		if (reached.has(key)) return;
		reached.add(key);
		for (const { process, ...into } of flowsheet.puts) {
			if (without.includes(process) || leading.has(process)) continue;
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
 * Changes the rate unit. In rate mode each Target, fixed Stream, and fixed
 * Process keeps its rate, so its amount changes with the unit: 30 per minute
 * becomes 0.5 per second.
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
		processes: flowsheet.processes.map((process) =>
			process.fixed && "rate" in process.fixed
				? {
						...process,
						fixed: { ...process.fixed, rate: process.fixed.rate.times(factor) },
					}
				: process,
		),
	};
}

/**
 * `flowsheet` with each Process unfixed whose fix no longer fits it, as when
 * its Recipe no longer makes the Output it is fixed by; itself when every
 * fix fits.
 */
function withoutVainFixes(flowsheet: Flowsheet, recipes: Recipe[]): Flowsheet {
	const isFixedInVain = (process: Process) => {
		const recipe = recipes[process.recipe];
		return (
			!!process.fixed &&
			!!recipe &&
			!fixFits(flowsheet.mode, process.fixed, recipe)
		);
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
 * Whether a Process of `recipe` in a Flowsheet in `mode` can be fixed as
 * `fix` says: at its Runs, a whole number, in total mode; at the rate of an
 * Output the Recipe makes in rate mode.
 */
export function fixFits(mode: Mode, fix: ProcessFix, recipe: Recipe): boolean {
	return "runs" in fix
		? mode === "total" && fix.runs.isWhole()
		: mode === "rate" && makes(recipe, fix.output);
}

/**
 * Fixes the Process at `index` as `fix` says: at its Runs in total mode, at
 * the rate of one of its Outputs in rate mode. With null, unfixes it, so its
 * Runs are worked out again. A fix that doesn't fit the Process, such as an
 * Output its Recipe doesn't make, changes nothing. `recipes` are the Bundle's.
 */
export function fixProcess(
	flowsheet: Flowsheet,
	index: number,
	fix: ProcessFix | null,
	recipes: Recipe[],
): Flowsheet {
	return changeProcess(flowsheet, index, (process) => {
		const { fixed: _, ...unfixed } = process;
		if (!fix) return unfixed;
		const recipe = recipes[process.recipe];
		if (!recipe || !fixFits(flowsheet.mode, fix, recipe)) return process;
		return { ...unfixed, fixed: fix };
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
