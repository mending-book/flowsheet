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

/**
 * What tells a Tag apart from every other Tag in its Bundle: a `#` and then
 * any text, such as `#minecraft:planks`. An Item's ID may be any text, one
 * like this too, so the ID alone never says that something is a Tag.
 */
export type TagId = string;

/** A named set of Items that can stand in for each other as an Ingredient (ADR-0014). */
export interface Tag {
	id: TagId;
	/** The name the player gave the Tag. Empty shows the ID instead. */
	name: string;
	/** How the Tag's amounts read. Its Items' units don't have to match it. */
	unit: Unit;
	/** Items of the Bundle, each once, in the order they were added. */
	items: ItemId[];
}

/** What an Ingredient is of: one Item, or a Tag, any of whose Items will do. */
export type ItemOrTag = { item: ItemId } | { tag: TagId };

export type Ingredient = ItemOrTag & { amount: number };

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
 * several Streams, told apart by their numbers, from 1. The player never sees
 * a number: a Stream shows only its Item's display name, and two Streams of
 * one Item are told apart by where they sit in the graph. A number never
 * changes, so when a Stream goes, the numbers of the others stay.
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
 * A connection an Ingredient draws through, which says which Ingredient it is
 * for: the one of `tag`, or without a `tag`, the one of the Stream's Item
 * itself. A Process can draw from one Stream twice, for an Item and for a Tag
 * that has it. A draw for a Tag carries nothing while the Stream's Item isn't
 * in the Tag.
 */
export interface Draw extends Connection {
	tag?: TagId;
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
 * Process draws from one or more Streams of its Item, or of any of its Tag's
 * Items, or from none, and is then gathered; each Output goes into one Stream
 * of its Item, or into none, and is then left over (ADR-0012). Two Streams of
 * the same Item never pass Items to each other. Every Stream has a connection
 * or a Target: one with neither is gone.
 */
export interface Flowsheet {
	/** The name the player gave the Flowsheet. Empty shows its place in the Bundle instead, such as "Flowsheet 2". */
	name: string;
	mode: Mode;
	/** The unit of rates in rate mode. A Flowsheet in total mode has one too, unused. */
	rateUnit: RateUnit;
	targets: Target[];
	/** In the order they came into the Flowsheet. */
	streams: FlowsheetStream[];
	processes: Process[];
	/** Each Stream an Ingredient of a Process draws from. */
	draws: Draw[];
	/** The Stream each Output of a Process goes into, if it goes into one. */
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
	/** The name the player gave the Bundle. Empty while the player hasn't named it. */
	name: string;
	items: Item[];
	/** Every Tag its Recipes use, and any other Tag the player added, in the order they were added. */
	tags: Tag[];
	recipes: Recipe[];
	flowsheets: Flowsheet[];
}

export const emptyBundle: Bundle = {
	name: "",
	items: [],
	tags: [],
	recipes: [],
	flowsheets: [],
};

/**
 * Names the Bundle `name`, without the spaces around it. A name of nothing
 * but spaces leaves it unnamed.
 */
export function renameBundle(bundle: Bundle, name: string): Bundle {
	return { ...bundle, name: name.trim() };
}

/**
 * Whether `id` can be an Item's ID: any text with more than spaces in it
 * (ADR-0009). The Minecraft ID when the player knows it, such as
 * `minecraft:iron_ingot`, or any other, such as `raw_iron`.
 */
export function isItemId(id: string): boolean {
	return id.trim() !== "";
}

/** Whether `name` can be the display name of an Item or a Tag: any text with more than spaces in it. */
export function isItemName(name: string): boolean {
	return name.trim() !== "";
}

/** Whether `id` can be a Tag's ID: a `#`, then any text with more than spaces in it. */
export function isTagId(id: string): boolean {
	return id.startsWith("#") && id.slice(1).trim() !== "";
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

/** What the player sees for an Item or a Tag: its display name, or its ID when the name is empty. */
export function displayName({ id, name }: Item | Tag): string {
	return name.trim() || id;
}

/**
 * An Item or a Tag as the player sees it where they are listed for choosing:
 * its display name and its ID, such as "Oak Planks (minecraft:oak_planks)",
 * so those of the same name differ. Its ID alone when the name is empty or is
 * the ID.
 */
export function nameAndId(of: Item | Tag): string {
	const name = displayName(of);
	return name === of.id ? name : `${name} (${of.id})`;
}

/**
 * Those of `listed`, Items or Tags, whose display name or ID has `search` in
 * it, ignoring case and the spaces around it, first those whose name or ID is
 * the search. All of them while the search is empty.
 */
export function searchByNameOrId<T extends Item | Tag>(
	listed: T[],
	search: string,
): T[] {
	const searched = search.trim().toLowerCase();
	if (searched === "") return listed;
	const texts = (each: T) =>
		[displayName(each), each.id].map((text) => text.toLowerCase());
	const isSearched = (each: T) => texts(each).includes(searched);
	return [
		...listed.filter(isSearched),
		...listed.filter(
			(each) =>
				!isSearched(each) &&
				texts(each).some((text) => text.includes(searched)),
		),
	];
}

/**
 * What `search` finds among the Bundle's Items and Tags (`searchByNameOrId`):
 * first the Items, then the Tags, even a Tag whose name or ID is the search.
 */
export function searchItemsAndTags(
	{ items, tags }: Pick<Bundle, "items" | "tags">,
	search: string,
): ({ item: Item } | { tag: Tag })[] {
	return [
		...searchByNameOrId(items, search).map((item) => ({ item })),
		...searchByNameOrId(tags, search).map((tag) => ({ tag })),
	];
}

/**
 * Whether the Bundle has nothing in it to keep: no Items, no Tags, and no
 * Flowsheet. Every Recipe makes a listed Item, so a Bundle without Items has
 * none.
 */
export function isBlank(bundle: Bundle): boolean {
	return (
		bundle.items.length === 0 &&
		bundle.tags.length === 0 &&
		bundle.flowsheets.length === 0
	);
}

export function addRecipe(bundle: Bundle, recipe: Recipe): Bundle {
	return withRecipes(bundle, [...bundle.recipes, recipe]);
}

/**
 * Puts `recipe` in place of the Recipe at `index`. Each Process that uses it
 * connects an Ingredient or Output the Recipe gains as when the Process was
 * added: the Ingredient to the first Stream of its Item or of its Tag's Items,
 * or gathered when there is none; the Output into no Stream, so it is left
 * over (ADR-0012). An Ingredient the Recipe had already stays as it was,
 * gathered or not. A connection for an Ingredient or Output the Recipe no
 * longer has stays, carrying nothing, and carries again once the Recipe has it
 * again. A Process fixed by an
 * Output the Recipe no longer makes is unfixed.
 */
export function replaceRecipe(
	bundle: Bundle,
	index: number,
	recipe: Recipe,
): Bundle {
	const old = bundle.recipes[index];
	const gained = ingredientsOf(recipe).filter(
		(ingredient) => !old || !hasIngredient(old, ingredient),
	);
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
						? connectIngredients(connected, bundle.tags, p, gained, {})
						: connected,
				flowsheet,
			);
			return withoutVainFixes(gainedConnected, replaced.recipes);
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
 * Deletes the Item `id` with what uses it: every Recipe that makes or uses it
 * itself, as `deleteRecipe` does, and then, in each Flowsheet, its Targets and
 * every connection to a Stream of it, even one that carries nothing, as when
 * the player removes them. It leaves its Tags, and the Recipes that use those
 * stay. The other Items stay listed, even those only the deleted Recipes used.
 */
export function deleteItem(bundle: Bundle, id: ItemId): Bundle {
	const recipesUsing = bundle.recipes.flatMap((recipe, index) =>
		usedItems([recipe]).has(id) ? [index] : [],
	);
	const deleted = withoutRecipes(bundle, recipesUsing);
	return {
		...deleted,
		items: deleted.items.filter((item) => item.id !== id),
		tags: deleted.tags.map((tag) => ({
			...tag,
			items: tag.items.filter((item) => item !== id),
		})),
		flowsheets: deleted.flowsheets.map(
			(flowsheet) =>
				changeConnections(flowsheet, (kept) => withoutItem(kept, id)).flowsheet,
		),
	};
}

/**
 * Deletes the Tag `id` with what uses it: every Recipe that uses it, as
 * `deleteRecipe` does, and then, in each Flowsheet, every draw for it, which
 * carries nothing by then, as when the player removes them. Its Items stay.
 */
export function deleteTag(bundle: Bundle, id: TagId): Bundle {
	const deleted = withoutRecipes(
		bundle,
		recipesWithIngredient(bundle, { tag: id }),
	);
	return {
		...deleted,
		tags: deleted.tags.filter((tag) => tag.id !== id),
		flowsheets: deleted.flowsheets.map(
			(flowsheet) =>
				changeConnections(flowsheet, (kept) =>
					withoutLooseStreams({
						...kept,
						draws: kept.draws.filter(({ tag }) => tag !== id),
					}),
				).flowsheet,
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
export function idFromName(items: Pick<Item, "id">[], name: string): ItemId {
	const made = idText(name);
	return made === "" ? "" : unusedId(items, made);
}

/** `name` as a made ID has it: in lower case, with `_` for each space. */
function idText(name: string): string {
	return name.trim().toLowerCase().replace(/\s/g, "_");
}

/** `made`, or when one of `listed` has that ID already, `made` followed by `_2`, `_3`, and so on. */
function unusedId(listed: { id: string }[], made: string): string {
	const taken = new Set(listed.map(({ id }) => id));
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
 * it: its Tags, its Recipes, and in each Flowsheet its Targets, Streams,
 * connections, and the Processes fixed by it. The Item keeps its place, its
 * display name, its unit, and its Default Recipe. Nothing changes when `to`
 * can't be its ID (`itemIdProblem`).
 */
export function changeItemId(bundle: Bundle, from: ItemId, to: ItemId): Bundle {
	if (from === to || itemIdProblem(bundle.items, to, from)) return bundle;
	const withNewId = <T extends ItemOrTag>(use: T): T =>
		"item" in use && use.item === from ? { ...use, item: to } : use;
	return {
		...bundle,
		items: bundle.items.map((item) =>
			item.id === from ? { ...item, id: to } : item,
		),
		tags: bundle.tags.map((tag) => ({
			...tag,
			items: tag.items.map((item) => (item === from ? to : item)),
		})),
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

/** A Tag the player adds: its display name, its unit, and the ID the player typed, if any. */
export type NewTag = Pick<Tag, "name" | "unit"> & { id?: TagId };

/**
 * Adds `tag` to the Bundle's Tags, with no Items in it and, when it has no
 * ID, one made from its name (`tagIdFromName`). Nothing changes when its name
 * is empty, or when that can't be its ID (`tagIdProblem`).
 */
export function addTag(bundle: Bundle, tag: NewTag): Bundle {
	const id = tag.id ?? tagIdFromName(bundle.tags, tag.name);
	if (!isItemName(tag.name) || tagIdProblem(bundle.tags, id)) return bundle;
	return {
		...bundle,
		tags: [...bundle.tags, { id, name: tag.name, unit: tag.unit, items: [] }],
	};
}

/**
 * Why some text can't be a Tag's ID: it isn't one at all (`isTagId`), or
 * another Tag has it.
 */
export type TagIdProblem = "invalid" | "taken";

/**
 * Why `id` can't be the ID of a Tag among `tags`, if given the one whose ID
 * is `current`. Null when it can be. An Item may have the same ID.
 */
export function tagIdProblem(
	tags: Tag[],
	id: TagId,
	current?: TagId,
): TagIdProblem | null {
	if (!isTagId(id)) return "invalid";
	return id !== current && tags.some((tag) => tag.id === id) ? "taken" : null;
}

/**
 * The ID a new Tag named `name` gets when the player types none: a `#`, then
 * the ID an Item of that name would get (`idFromName`), such as `#oak_logs`
 * for Oak Logs. When that is a Tag's ID already, as for a name such as
 * `#minecraft:logs`, it gets no second `#`. Empty when the name is.
 */
export function tagIdFromName(tags: Pick<Tag, "id">[], name: string): TagId {
	const made = idText(name);
	if (made === "") return "";
	return unusedId(tags, isTagId(made) ? made : `#${made}`);
}

/**
 * The Tag's ID the player means by `typed`: without the spaces around it, and
 * with a `#` in front when they left it out. It can still be one that no Tag
 * can have (`tagIdProblem`).
 */
export function toTagId(typed: string): TagId {
	const id = typed.trim();
	return id.startsWith("#") ? id : `#${id}`;
}

/** `bundle` with the Tag `id` changed by `change`. */
function changeTag(
	bundle: Bundle,
	id: TagId,
	change: (tag: Tag) => Tag,
): Bundle {
	return {
		...bundle,
		tags: bundle.tags.map((tag) => (tag.id === id ? change(tag) : tag)),
	};
}

/**
 * Changes a Tag's display name. Another Tag can have the same name. Nothing
 * changes when the name is empty.
 */
export function renameTag(bundle: Bundle, id: TagId, name: string): Bundle {
	if (!isItemName(name)) return bundle;
	return changeTag(bundle, id, (tag) => ({ ...tag, name }));
}

/**
 * Changes the ID of the Tag `from` to `to` everywhere the Bundle refers to
 * it: its Ingredients, and in each Flowsheet the draws for it. The Tag keeps
 * its place, its display name, its unit, and its Items. Nothing changes when
 * `to` can't be its ID (`tagIdProblem`).
 */
export function changeTagId(bundle: Bundle, from: TagId, to: TagId): Bundle {
	if (from === to || tagIdProblem(bundle.tags, to, from)) return bundle;
	const withNewId = <T extends ItemOrTag>(use: T): T =>
		"tag" in use && use.tag === from ? { ...use, tag: to } : use;
	return {
		...changeTag(bundle, from, (tag) => ({ ...tag, id: to })),
		recipes: bundle.recipes.map((recipe) => ({
			...recipe,
			ingredients: recipe.ingredients.map(withNewId),
		})),
		flowsheets: bundle.flowsheets.map((flowsheet) => ({
			...flowsheet,
			draws: flowsheet.draws.map(withNewId),
		})),
	};
}

/** Changes how a Tag's amounts read. They keep their numbers, and its Items their own units. */
export function setTagUnit(bundle: Bundle, id: TagId, unit: Unit): Bundle {
	return changeTag(bundle, id, (tag) => ({ ...tag, unit }));
}

/**
 * Puts `item` in the Tag `id`, after the Items it has. Nothing changes when
 * the Tag has it already, or the Bundle doesn't. A draw for the Tag from a
 * Stream of the Item, which stayed when the Item was taken out, carries again.
 */
export function addItemToTag(bundle: Bundle, id: TagId, item: ItemId): Bundle {
	if (!bundle.items.some((listed) => listed.id === item)) return bundle;
	return changeTag(bundle, id, (tag) =>
		tag.items.includes(item) ? tag : { ...tag, items: [...tag.items, item] },
	);
}

/**
 * Takes `item` out of the Tag `id`, which stays even with no Items left. The
 * Item stays in the Bundle, and a draw for the Tag from a Stream of it stays
 * too, carrying nothing.
 */
export function removeItemFromTag(
	bundle: Bundle,
	id: TagId,
	item: ItemId,
): Bundle {
	return changeTag(bundle, id, (tag) => ({
		...tag,
		items: tag.items.filter((other) => other !== item),
	}));
}

/**
 * The Items `recipes` use themselves, as Ingredients or Outputs, in the order
 * they're first used. The Items of a Tag they use aren't among them.
 */
export function usedItems(recipes: Recipe[]): Set<ItemId> {
	return new Set(
		recipes
			.flatMap((recipe) => [...recipe.ingredients, ...recipe.outputs])
			.flatMap((use) => ("item" in use ? [use.item] : [])),
	);
}

/** The Tags `recipes` use, in the order they're first used. */
function usedTags(recipes: Recipe[]): Set<TagId> {
	return new Set(
		recipes
			.flatMap(({ ingredients }) => ingredients)
			.flatMap((use) => ("tag" in use ? [use.tag] : [])),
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
 * The indexes of the Recipes that can use `item`, each once: first those that
 * have the Item itself as an Ingredient, then those that have only a Tag that
 * has it.
 */
export function recipesUsing(bundle: Bundle, item: ItemId): number[] {
	const direct = recipesWithIngredient(bundle, { item });
	const tags = new Set(tagsOf(bundle, item).map(({ id }) => id));
	const throughTag = bundle.recipes.flatMap((recipe, index) =>
		recipe.ingredients.some((use) => "tag" in use && tags.has(use.tag))
			? [index]
			: [],
	);
	return [...new Set([...direct, ...throughTag])];
}

/** The Tags `item` is in, in the Bundle's order. */
export function tagsOf(bundle: Bundle, item: ItemId): Tag[] {
	return bundle.tags.filter((tag) => tag.items.includes(item));
}

/** The indexes of the Recipes that have an Ingredient of `of`, each once. */
function recipesWithIngredient(bundle: Bundle, of: ItemOrTag): number[] {
	return bundle.recipes.flatMap((recipe, index) =>
		hasIngredient(recipe, of) ? [index] : [],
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
 * The Items the player can make in `flowsheet` for an Ingredient of `of`, or
 * into a Stream of it: the Item itself, or for a Tag among `tags` any of its
 * Items, those that have a Stream in the Flowsheet first, each group in the
 * Tag's order. None for an empty Tag.
 */
export function itemsToMake(
	tags: Tag[],
	flowsheet: Flowsheet,
	of: ItemOrTag,
): ItemId[] {
	const items = itemsOf(tags, of);
	const streamed = new Set(flowsheet.streams.map(({ item }) => item));
	return [
		...items.filter((item) => streamed.has(item)),
		...items.filter((item) => !streamed.has(item)),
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

/** What the player sets a new Flowsheet up with. */
export interface FlowsheetSetup {
	/** Empty for its place in the Bundle, such as "Flowsheet 2". */
	name: string;
	mode: Mode;
	rateUnit: RateUnit;
	/** Each Target's Item and amount, in the Flowsheet's mode. */
	targets: { item: ItemId; amount: Fraction }[];
}

/**
 * Adds a Flowsheet set up as `setup` after the Bundle's others, with the Items
 * new to the Bundle that its Targets name (`newItems`). It keeps its mode
 * (ADR-0007). Each of its Targets is a new Stream of its Item (`addTarget`).
 */
export function addFlowsheet(
	bundle: Bundle,
	setup: FlowsheetSetup,
	newItems: NewItem[] = [],
): Bundle {
	const { targets, ...kept } = setup;
	const flowsheet = targets.reduce(
		(flowsheet, { item, amount }) => addTarget(flowsheet, item, amount),
		{ ...emptyFlowsheet, ...kept },
	);
	const added = newItems.reduce(addItem, bundle);
	return { ...added, flowsheets: [...added.flowsheets, flowsheet] };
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

/** Changes the Flowsheet at `index`. Nothing changes when the Bundle has none there. */
export function changeFlowsheet(
	bundle: Bundle,
	index: number,
	change: (flowsheet: Flowsheet) => Flowsheet,
): Bundle {
	return {
		...bundle,
		flowsheets: bundle.flowsheets.map((flowsheet, i) =>
			i === index ? change(flowsheet) : flowsheet,
		),
	};
}

/**
 * Adds a new Stream of `item` as a Target of `amount`. It never makes one of
 * the Item's existing Streams wanted, so those and their connections stay as
 * they are.
 */
export function addTarget(
	flowsheet: Flowsheet,
	item: ItemId,
	amount: Fraction,
): Flowsheet {
	const target = { item, stream: newStream(flowsheet.streams, item), amount };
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
 * into `stream` and leaves every other Output in no Stream, so it is left
 * over (ADR-0012). Each Ingredient draws from the Stream of its Item numbered
 * in `draws`, or else from its Item's first Stream, or is gathered when the
 * Item has none. One that is a Tag draws from the first Stream, in the
 * Flowsheet's order, of any of the Tag's Items, or is gathered when they have
 * none. The Recipe becomes the Item's Default Recipe. Nothing changes when the
 * Recipe doesn't make the Item.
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
		return putOutput(
			connectIngredients(
				added,
				bundle.tags,
				process,
				ingredientsOf(used),
				draws,
			),
			process,
			stream,
		);
	});
	return setDefaultRecipe(expanded, stream.item, recipe);
}

/**
 * Puts the Output of `stream`'s Item of the Process at `process`, which goes
 * into no Stream yet, into `stream`. The Stream is added when it is new.
 */
function putOutput(
	flowsheet: Flowsheet,
	process: number,
	stream: Stream,
): Flowsheet {
	const put: Connection = { process, ...stream };
	return withStreams({ ...flowsheet, puts: [...flowsheet.puts, put] }, [put]);
}

/** The Ingredient of an Item or a Tag of the Process at index `process`. */
export type ProcessIngredient = ItemOrTag & { process: number };

/**
 * An Ingredient of the Process at index `process`, and the Item `item` for
 * it: the Ingredient is the one of `tag`, `item` being one of the Tag's
 * Items, or without a `tag`, the one of `item` itself.
 */
export interface IngredientItem {
	process: number;
	item: ItemId;
	tag?: TagId;
}

/**
 * Where an Input enters a Flowsheet: into a Stream, or at an Ingredient that
 * draws from no Stream (ADR-0010).
 */
export type InputPlace = Stream | ProcessIngredient;

/** The Output of `item` of the Process at index `process`. */
export interface ProcessOutput {
	process: number;
	item: ItemId;
}

/** Whether `place` is at an Ingredient rather than into a Stream. */
export function isAtIngredient<Place extends InputPlace | MakingPlace>(
	place: Place,
): place is Extract<Place, { process: number }> {
	return "process" in place;
}

/**
 * Whether `ingredient`, of a Process in `flowsheet`, one of the Bundle's, is
 * gathered: no draw carries anything to it.
 */
export function isGathered(
	{ recipes, tags }: Bundle,
	flowsheet: Flowsheet,
	ingredient: ProcessIngredient,
): boolean {
	const recipe = recipes[flowsheet.processes[ingredient.process]?.recipe ?? -1];
	return (
		!!recipe &&
		hasIngredient(recipe, ingredient) &&
		!isDrawn(tags, flowsheet, ingredient)
	);
}

/** Whether a draw of `flowsheet` is for `ingredient` and, for a Tag, from a Stream of one of its Items. */
function isDrawn(
	tags: Tag[],
	{ draws }: Flowsheet,
	ingredient: ProcessIngredient,
): boolean {
	return draws.some(
		(draw) => isFor(draw, ingredient) && isOfItsTag(tags, draw),
	);
}

/**
 * Makes `ingredient.item` for that Ingredient, gathered in the Flowsheet at
 * `index`, with the Recipe at index `recipe` (ADR-0010): adds a Process of it
 * that puts the Output it is made for into a new Stream that only
 * `ingredient` draws from, and leaves every other Output in no Stream
 * (ADR-0012). Other Ingredients that gather the same Item or Tag keep
 * gathering. The new Process's own Ingredients draw as in `expandItem`. The
 * Recipe becomes the Item's Default Recipe. Nothing changes when the Recipe
 * doesn't make the Item, the Ingredient's Tag doesn't have it, or the
 * Ingredient isn't gathered.
 */
export function expandIngredient(
	bundle: Bundle,
	index: number,
	ingredient: IngredientItem,
	recipe: number,
	draws: Record<ItemId, number>,
): Bundle {
	const used = bundle.recipes[recipe];
	const gathering = bundle.flowsheets[index];
	if (
		!used ||
		!makes(used, ingredient.item) ||
		!gathering ||
		!isOfItsTag(bundle.tags, ingredient) ||
		!isGathered(bundle, gathering, ingredient)
	) {
		return bundle;
	}
	const expanded = changeFlowsheet(bundle, index, (flowsheet) => {
		const process = flowsheet.processes.length;
		// Its own Ingredients first, so one of the Item it makes doesn't draw
		// from the Stream that is only `ingredient`'s.
		const added = connectIngredients(
			{ ...flowsheet, processes: [...flowsheet.processes, { recipe }] },
			bundle.tags,
			process,
			ingredientsOf(used),
			draws,
		);
		const { item } = ingredient;
		// Its Output goes into no Stream yet, so they connect through a new one.
		return connectThroughStream(added, { process, item }, ingredient);
	});
	return setDefaultRecipe(expanded, ingredient.item, recipe);
}

/**
 * Makes `ingredient.item` for that Ingredient, in the Flowsheet at `index`,
 * with the Recipe at index `recipe`, in place of the Streams it draws from: it
 * stops drawing from them (`gatherIngredient`), which removes every Process
 * that then leads to no Target, as `changeConnections` does, and is then made
 * as `expandIngredient` makes a gathered Ingredient, its new Process's own
 * Ingredients drawing from the first Streams they can. Nothing changes when
 * the Recipe doesn't make the Item, or the Ingredient's Tag doesn't have it.
 */
export function remakeIngredient(
	bundle: Bundle,
	index: number,
	ingredient: IngredientItem,
	recipe: number,
): Bundle {
	const used = bundle.recipes[recipe];
	const flowsheet = bundle.flowsheets[index];
	if (
		!used ||
		!makes(used, ingredient.item) ||
		!isOfItsTag(bundle.tags, ingredient) ||
		!flowsheet
	) {
		return bundle;
	}
	const { flowsheet: gathered, removed } = changeConnections(
		flowsheet,
		(flowsheet) => gatherIngredient(bundle.tags, flowsheet, ingredient),
	);
	// Removing what fed only it never removes its own Process, which still
	// leads where it led.
	const process =
		ingredient.process - removed.filter((i) => i < ingredient.process).length;
	return expandIngredient(
		changeFlowsheet(bundle, index, () => gathered),
		index,
		{ ...ingredient, process },
		recipe,
		{},
	);
}

/**
 * Where the player makes an Item in a Flowsheet: into a Stream, or at an
 * Ingredient of it or of a Tag that has it, in place of the Streams that
 * draws from, if any.
 */
export type MakingPlace = Stream | IngredientItem;

/**
 * Adds the Items and the Tags new to the Bundle that a Recipe the player
 * wrote names (`addItem`, `addTag`). Add them before the Recipe, which would
 * otherwise list them without names.
 */
export function addNewItemsAndTags(
	bundle: Bundle,
	newItems: NewItem[],
	newTags: NewTag[],
): Bundle {
	return newTags.reduce(addTag, newItems.reduce(addItem, bundle));
}

/**
 * Adds `recipe`, which the player wrote to make the Item at `place` in the
 * Flowsheet at `index`, as the Bundle's last Recipe with the new Items and
 * Tags it names (`addNewItemsAndTags`), and makes the Item with it there, as
 * when the player picks a Recipe that makes it: into the Stream `place`
 * (`expandItem`), or at the Ingredient `place` in place of the Streams it
 * draws from, if any (`remakeIngredient`). When `recipe` doesn't make the
 * Item, it is only added.
 */
export function makeWithNewRecipe(
	bundle: Bundle,
	index: number,
	place: MakingPlace,
	recipe: Recipe,
	newItems: NewItem[],
	newTags: NewTag[] = [],
): Bundle {
	const added = addRecipe(
		addNewItemsAndTags(bundle, newItems, newTags),
		recipe,
	);
	const newRecipe = added.recipes.length - 1;
	return isAtIngredient(place)
		? remakeIngredient(added, index, place, newRecipe)
		: expandItem(added, index, place, newRecipe, {});
}

/**
 * Names what an Ingredient is of in text, unlike any other Item or Tag, even
 * when an Item has a Tag's ID. A draw, or an Item for an Ingredient, counts as
 * the Ingredient it is for.
 */
export function ingredientKey(of: ItemOrTag): string {
	return "tag" in of ? `tag ${of.tag}` : `item ${of.item}`;
}

/** The Item or Tag that `of` is of, as `ingredientKey` tells it, without what else `of` says. */
export function itemOrTag(of: ItemOrTag): ItemOrTag {
	return "tag" in of ? { tag: of.tag } : { item: of.item };
}

/** What the Ingredients of `recipe` are of, each once, in order. */
export function ingredientsOf(recipe: Recipe): ItemOrTag[] {
	return uniqueItemsOrTags(recipe.ingredients);
}

/** What each of `list` is of, each once, in order. */
export function uniqueItemsOrTags(list: ItemOrTag[]): ItemOrTag[] {
	const byKey = new Map(list.map((of) => [ingredientKey(of), itemOrTag(of)]));
	return [...byKey.values()];
}

/** Whether `recipe` has an Ingredient of `of`: of that Item itself, or of that Tag. */
export function hasIngredient(recipe: Recipe, of: ItemOrTag): boolean {
	const key = ingredientKey(of);
	return recipe.ingredients.some(
		(ingredient) => ingredientKey(ingredient) === key,
	);
}

/** Whether `draw` is for `ingredient`, whether or not it carries anything. */
export function isFor(draw: Draw, ingredient: ProcessIngredient): boolean {
	return (
		draw.process === ingredient.process &&
		ingredientKey(draw) === ingredientKey(ingredient)
	);
}

/** The Items that will do for an Ingredient of `of`: the Item itself, or every Item of the Tag, in its order. */
export function itemsOf(tags: Tag[], of: ItemOrTag): ItemId[] {
	return "tag" in of
		? (tags.find(({ id }) => id === of.tag)?.items ?? [])
		: [of.item];
}

/**
 * Whether `item` can be used for the Ingredient it is for: an Item always for
 * one of itself, but for one of a Tag only while the Tag has it.
 */
function isOfItsTag(
	tags: Tag[],
	{ item, tag }: { item: ItemId; tag?: TagId },
): boolean {
	return tag === undefined || itemsOf(tags, { tag }).includes(item);
}

/** The Items `recipe` has as Outputs, each once, in order. */
export function outputItems(recipe: Recipe): ItemId[] {
	return [...new Set(recipe.outputs.map(({ item }) => item))];
}

/**
 * Connects each of `ingredients`, Ingredients of the Process at `process`,
 * that nothing is drawn for yet: to the Stream of its Item numbered in
 * `draws`, or else to its Item's first Stream; for a Tag among `tags`, to the
 * first Stream, in the Flowsheet's order, of any of its Items. With no such
 * Stream, the Ingredient stays gathered.
 */
function connectIngredients(
	flowsheet: Flowsheet,
	tags: Tag[],
	process: number,
	ingredients: ItemOrTag[],
	draws: Record<ItemId, number>,
): Flowsheet {
	const streamFor = (
		streams: Stream[],
		ingredient: ItemOrTag,
	): Stream | undefined => {
		if ("tag" in ingredient) {
			return streams.find(({ item }) =>
				isOfItsTag(tags, { item, tag: ingredient.tag }),
			);
		}
		const { item } = ingredient;
		const picked = draws[item];
		return picked === undefined
			? streamsOfItem(streams, item)[0]
			: { item, stream: picked };
	};
	let connected = flowsheet;
	for (const itemOrTag of ingredients) {
		const ingredient = { process, ...itemOrTag };
		if (isDrawn(tags, connected, ingredient)) continue;
		const from = streamFor(connected.streams, itemOrTag);
		if (!from) continue;
		const { item, stream } = from;
		connected = addDraw(connected, { ...ingredient, item, stream });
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
 * `stream`, instead of the Stream it went into before, if any. That Stream
 * goes when nothing else connects to it.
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
 * Makes the Ingredient `draw` is for draw from `draw`'s Stream too, after the
 * Streams it draws from already. The Stream is added when it is new.
 */
export function addDraw(flowsheet: Flowsheet, draw: Draw): Flowsheet {
	if (flowsheet.draws.some((connection) => isSame(connection, draw))) {
		return flowsheet;
	}
	return withStreams({ ...flowsheet, draws: [...flowsheet.draws, draw] }, [
		draw,
	]);
}

/**
 * Connects `output` straight to `ingredient` through the Stream the Output
 * goes into, or else through a new Stream of its Item that the Output then
 * goes into, so it is no longer left over. The Ingredient draws from that
 * Stream too, after any Streams it draws from already; a gathered one is no
 * longer gathered. No Output moves. Nothing changes when `ingredient` is for
 * another Item than the Output's.
 */
export function connectThroughStream(
	flowsheet: Flowsheet,
	output: ProcessOutput,
	ingredient: IngredientItem,
): Flowsheet {
	const { item } = output;
	if (ingredient.item !== item) return flowsheet;
	const into = outputStream(flowsheet, output.process, item);
	const stream = into ?? { item, stream: newStream(flowsheet.streams, item) };
	const put = into ? flowsheet : putOutput(flowsheet, output.process, stream);
	return addDraw(put, { ...ingredient, ...stream });
}

/**
 * Makes `ingredient` draw from no Stream, so it is gathered (ADR-0010). A
 * Stream nothing connects to any more goes, unless it is a Target's. A draw
 * from a Stream whose Item has left the Ingredient's Tag carries nothing to it,
 * and stays. Returns `flowsheet` itself when the Ingredient is gathered
 * already. `tags` are the Bundle's.
 */
export function gatherIngredient(
	tags: Tag[],
	flowsheet: Flowsheet,
	ingredient: ProcessIngredient,
): Flowsheet {
	const draws = flowsheet.draws.filter(
		(draw) => !isFor(draw, ingredient) || !isOfItsTag(tags, draw),
	);
	return draws.length === flowsheet.draws.length
		? flowsheet
		: withoutLooseStreams({ ...flowsheet, draws });
}

/** Which of a Flowsheet's connections: the Streams Ingredients draw from, or those Outputs go into. */
export type Way = "draws" | "puts";

/**
 * Whether `connection`, which goes `way`, carries anything between its Stream
 * and its Process, whose Recipe is `recipe`: the Recipe has the Ingredient it
 * is for, and a Tag's still has the Stream's Item, or it has the Output. One
 * that carries nothing shows as invalid.
 */
export function carries(
	tags: Tag[],
	recipe: Recipe,
	way: Way,
	connection: Draw,
): boolean {
	return way === "puts"
		? makes(recipe, connection.item)
		: hasIngredient(recipe, connection) && isOfItsTag(tags, connection);
}

/**
 * Removes `connection`, one of the Flowsheet's `way`: a Stream an Ingredient
 * draws from, or the Stream an Output goes into. An Ingredient that no longer
 * draws from any Stream is gathered (ADR-0010), and an Output that goes into
 * no Stream is left over (ADR-0012). A Stream nothing connects to any more
 * goes, unless it is a Target's.
 */
export function disconnect(
	flowsheet: Flowsheet,
	way: Way,
	connection: Draw,
): Flowsheet {
	const kept = flowsheet[way].filter((other) => !isSame(other, connection));
	return withoutLooseStreams({ ...flowsheet, [way]: kept });
}

/** Whether `a` and `b` connect the same Process and Stream, for the same Ingredient when they are draws. */
export function isSame(a: Draw, b: Draw): boolean {
	return isFor(a, b) && streamKey(a) === streamKey(b);
}

/** A change to a Flowsheet. */
export type FlowsheetChange = (flowsheet: Flowsheet) => Flowsheet;

/**
 * Changes `flowsheet` by `change`, which keeps its Processes in their places,
 * and then removes every Process that led to a Target before the change and
 * no longer does. A Stream that a remaining Process still puts into stays,
 * and what nothing draws from it is a Leftover. `removed` lists the indexes of
 * the Processes that go, in order.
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
function streamsOfItem(streams: Stream[], item: ItemId): Stream[] {
	return streams
		.filter((stream) => stream.item === item)
		.sort((a, b) => a.stream - b.stream);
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
	const leading = processesLeadingToTargets(flowsheet, [index]);
	return withoutProcesses(
		flowsheet,
		[...flowsheet.processes.keys()].filter((i) => !leading.has(i)),
	);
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
	const reconnected = <C extends Connection>(connections: C[]) =>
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
 * Puts `recipes` in the Bundle. An Item or a Tag they use that isn't listed
 * yet is added with an empty display name, counted in pieces, the Tag with no
 * Items. Those they no longer use stay listed. An Item whose chosen Recipe no
 * longer makes it forgets that choice.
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
	const knownTags = new Set(bundle.tags.map((tag) => tag.id));
	const newTags = [...usedTags(recipes)]
		.filter((id) => !knownTags.has(id))
		.map((id): Tag => ({ id, name: "", unit: "pieces", items: [] }));
	return { ...bundle, items, tags: [...bundle.tags, ...newTags], recipes };
}
