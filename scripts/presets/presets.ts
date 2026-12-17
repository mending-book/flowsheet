// Makes a Preset's file (#118, ADR-0013) from a game's Recipes and Tags. It
// runs in Node without the app, so it imports nothing from src/.

import { listTags } from "./tables.ts";

/** What a Preset is made from: one game's files, read as JSON. */
export interface Source {
	/** Recipe files by their ID, such as `minecraft:stick`. */
	recipes: Map<string, unknown>;
	/**
	 * Tag files by kind and by the Tag's ID without `#`, such as
	 * `minecraft:planks`. A Tag can have a file in several packs; they are
	 * listed in the order the game loads them.
	 */
	tags: Record<TagKind, Map<string, unknown[]>>;
	/** The namespaces of the game, such as `minecraft`. */
	namespaces: readonly string[];
	/** The Recipe, by its ID, to make each Item listed here with. */
	defaultRecipes: Readonly<Record<string, string>>;
	/**
	 * Whether the Preset may choose a Default Recipe for an Item whose first
	 * Recipe comes out odd, where `defaultRecipes` doesn't list it.
	 */
	choosesFor: (item: string) => boolean;
}

type TagKind = "item" | "fluid" | "block";

/**
 * A Preset's file in format 1, with its keys in the order the app writes
 * them. A key that is `undefined` is left out of the file.
 */
interface PresetFile {
	flowsheetPreset: 1;
	items: {
		id: string;
		name: string;
		unit?: "mB" | undefined;
		defaultRecipe?: number | undefined;
	}[];
	tags: {
		id: string;
		name: string;
		unit?: "mB" | undefined;
		items: string[];
	}[];
	recipes: {
		machine: string;
		ingredients: (({ item: string } | { tag: string }) & { amount: number })[];
		outputs: { item: string; amount: number; chance?: number }[];
	}[];
}

/** The Preset made of a Source: its file's text, and what is in it. */
export interface MadePreset {
	text: string;
	items: number;
	tags: number;
	recipes: number;
	/** The IDs of the Items its Recipes make. */
	makes: string[];
	/** The IDs of the game's Recipes that were left out, for each reason. */
	leftOut: Partial<Record<LeftOutReason, string[]>>;
}

/**
 * Why a game's Recipe isn't in the Preset: its Items aren't fixed, as for
 * dyeing armor; it is for a mod other than the game's; it has a Tag with no
 * Items, such as an ore of a mod that isn't there; it has a fluid with
 * components, such as a potion's, which an Item can't tell apart; it gives
 * back just what it takes, as clearing a Filter does; or it is exactly like
 * a Recipe before it.
 */
export type LeftOutReason =
	| "noFixedItems"
	| "otherMod"
	| "emptyTag"
	| "fluidComponents"
	| "itself"
	| "duplicate";

/** Thrown while a Recipe is made, when it is left out. */
class LeftOut extends Error {
	readonly reason: LeftOutReason;

	constructor(reason: LeftOutReason) {
		super(reason);
		this.reason = reason;
	}
}

/** A Recipe made of a game's Recipe, with its Items and Tags by ID. */
interface MadeRecipe {
	/** The ID of the game's Recipe. */
	id: string;
	machine: string;
	ingredients: { of: Choice; amount: number }[];
	outputs: { item: string; amount: number; chance?: number }[];
}

/** What an Ingredient takes: one Item, or any Item of a Tag. */
type Choice =
	| { item: string }
	| { tag: string; name: string; items: string[]; unit: "pieces" | "mB" };

/**
 * The Preset of the Recipes and Tags in `source`, in #118's file format:
 * Items by ID, Recipes by Machine and then by their first Output, and each
 * Item's Default Recipe where the first that makes it comes out odd. It
 * leaves out the Recipes a Preset can't hold, and stops on anything in the
 * game's files it doesn't know.
 */
export function makePreset(source: Source): MadePreset {
	const game = new Game(source);
	const leftOut: MadePreset["leftOut"] = {};
	const leave = (reason: LeftOutReason, id: string) => {
		leftOut[reason] = [...(leftOut[reason] ?? []), id];
	};
	const recipes = [...source.recipes]
		.sort(([a], [b]) => compare(a, b))
		.flatMap(([id, json]) => {
			try {
				return [makeRecipe(id, asObject(json), game)];
			} catch (error) {
				if (!(error instanceof LeftOut)) throw error;
				leave(error.reason, id);
				return [];
			}
		});

	const itemIds = new Set<string>();
	const tagsById = new Map<string, Extract<Choice, { tag: string }>>();
	for (const { ingredients, outputs } of recipes) {
		for (const { of } of ingredients) {
			if ("item" in of) itemIds.add(of.item);
			else {
				const listed = tagsById.get(of.tag);
				if (listed && JSON.stringify(listed) !== JSON.stringify(of)) {
					throw new Error(`${of.tag} has two sets of Items`);
				}
				tagsById.set(of.tag, of);
				for (const item of of.items) itemIds.add(item);
			}
		}
		for (const { item } of outputs) itemIds.add(item);
	}
	const items = [...itemIds].sort(compare);
	const place = new Map(items.map((id, index) => [id, index]));
	const rank = (recipe: MadeRecipe) => [
		machineRank(recipe.machine),
		recipe.machine,
		place.get(recipe.outputs[0]?.item ?? "") ?? -1,
		recipe.id,
	];
	recipes.sort((a, b) => compareLists(rank(a), rank(b)));
	const seen = new Set<string>();
	const distinct = recipes.filter((recipe) => {
		const text = JSON.stringify(written(recipe));
		if (seen.has(text)) {
			leave("duplicate", recipe.id);
			return false;
		}
		seen.add(text);
		return true;
	});
	const defaultRecipes = chosenRecipes(distinct, source);

	const file: PresetFile = {
		flowsheetPreset: 1,
		items: items.map((id) => ({
			id,
			name: nameFromId(id),
			unit: writtenUnit(game.units.get(id)),
			defaultRecipe: defaultRecipes.get(id),
		})),
		tags: [...tagsById.values()]
			.sort((a, b) => compare(a.tag, b.tag))
			.map(({ tag, name, unit, items }) => ({
				id: tag,
				name,
				unit: writtenUnit(unit),
				items,
			})),
		recipes: distinct.map(written),
	};
	return {
		text: `${JSON.stringify(file, null, "\t")}\n`,
		items: file.items.length,
		tags: file.tags.length,
		recipes: file.recipes.length,
		makes: items.filter((id) =>
			distinct.some(({ outputs }) => outputs.some(({ item }) => item === id)),
		),
		leftOut,
	};
}

/** A unit as the file writes it: pieces, the unit an Item has unless it says. */
function writtenUnit(unit: "pieces" | "mB" | undefined): "mB" | undefined {
	return unit === "mB" ? "mB" : undefined;
}

/** The Machine of each of Minecraft's Recipe types that has one. */
const minecraftMachines: Record<string, string | undefined> = {
	"minecraft:crafting_shaped": "Crafting Table",
	"minecraft:crafting_shapeless": "Crafting Table",
	"minecraft:smelting": "Furnace",
	"minecraft:blasting": "Blast Furnace",
	"minecraft:smoking": "Smoker",
	"minecraft:campfire_cooking": "Campfire",
	"minecraft:stonecutting": "Stonecutter",
	"minecraft:smithing_transform": "Smithing Table",
};

/** A Recipe as the file has it. */
function written({
	machine,
	ingredients,
	outputs,
}: MadeRecipe): PresetFile["recipes"][number] {
	return {
		machine,
		ingredients: ingredients.map(({ of, amount }) => ({
			...("item" in of ? { item: of.item } : { tag: of.tag }),
			amount,
		})),
		outputs,
	};
}

/**
 * The index in `recipes` of each Item's Default Recipe where it isn't the
 * first Recipe that makes the Item: the one `source.defaultRecipes` names, or
 * for an Item that `source.choosesFor`, the first Recipe that neither takes
 * the Item nor takes something whose Default Recipe takes it, as Iron Ingots
 * from a Block of Iron do. One that makes the Item first goes before one that
 * makes it on the side.
 */
function chosenRecipes(
	recipes: MadeRecipe[],
	source: Source,
): Map<string, number> {
	const makers = new Map<string, number[]>();
	recipes.forEach((recipe, index) => {
		for (const { item } of recipe.outputs) {
			const listed = makers.get(item) ?? [];
			if (!listed.includes(index)) makers.set(item, [...listed, index]);
		}
	});
	const defaults = new Map(
		[...makers].map(([item, [first]]) => [item, first ?? -1]),
	);

	const listed = new Set(Object.keys(source.defaultRecipes));
	for (const [item, id] of Object.entries(source.defaultRecipes)) {
		const index = recipes.findIndex((recipe) => recipe.id === id);
		if (index === -1)
			throw new Error(`The Default Recipe ${id} isn't in the Preset`);
		if (!makers.get(item)?.includes(index))
			throw new Error(`The Default Recipe ${id} doesn't make ${item}`);
		defaults.set(item, index);
	}

	// Loops are judged by the Recipes before any of these choices, so that of
	// two Items made from each other, as Cut Andesite Bricks and their Slabs,
	// each moves to another Recipe where it has one, whichever comes first.
	const before = new Map(defaults);
	const takes = (recipe: MadeRecipe | undefined, item: string) =>
		recipe?.ingredients.some(({ of }) => "item" in of && of.item === item) ??
		false;
	const loops = (recipe: MadeRecipe, item: string) =>
		takes(recipe, item) ||
		recipe.ingredients.some(
			({ of }) =>
				"item" in of && takes(recipes[before.get(of.item) ?? -1], item),
		);
	for (const item of makers.keys()) {
		if (listed.has(item) || !source.choosesFor(item)) continue;
		const candidates = makers.get(item) ?? [];
		const fine = candidates.filter((index) => {
			const recipe = recipes[index];
			return recipe !== undefined && !loops(recipe, item);
		});
		const first = fine.find(
			(index) => recipes[index]?.outputs[0]?.item === item,
		);
		defaults.set(item, first ?? fine[0] ?? candidates[0] ?? -1);
	}
	return new Map(
		[...defaults].filter(([item, index]) => makers.get(item)?.[0] !== index),
	);
}

/**
 * Where a Machine's Recipes go: the Crafting Table's first and the Furnace's
 * next, so that an Item's Default Recipe, the first that makes it, is mostly
 * the one a player would pick; then the others by name.
 */
function machineRank(machine: string): number {
	return machine === "Crafting Table" ? 0 : machine === "Furnace" ? 1 : 2;
}

/**
 * The Machine of a Recipe: Minecraft's by its type, and Create's named after
 * its type, with the heat it needs, as "Mixing (Heated)".
 */
function machineOf(json: Record<string, unknown>): string | undefined {
	const type = asText(json.type);
	if (!type.startsWith("create:")) return minecraftMachines[type];
	const heat = json.heat_requirement;
	return heat === undefined
		? nameFromId(type)
		: `${nameFromId(type)} (${nameFromId(asText(heat))})`;
}

function makeRecipe(
	id: string,
	json: Record<string, unknown>,
	game: Game,
): MadeRecipe {
	const conditions = asList(json["neoforge:conditions"] ?? []);
	if (
		id.split(/[:/]/).includes("compat") ||
		!conditions.every((c) => game.holds(c))
	) {
		throw new LeftOut("otherMod");
	}
	if (json.result === undefined && json.results === undefined) {
		throw new LeftOut("noFixedItems");
	}
	let machine = machineOf(json);
	if (!machine) throw new Error(`${id}: unknown type ${String(json.type)}`);

	const ingredients: MadeRecipe["ingredients"] = [];
	const add = (json: unknown, times = 1) => {
		const { of, amount } = game.ingredient(json);
		const same = ingredients.find((listed) => key(listed.of) === key(of));
		if (same) same.amount += amount * times;
		else ingredients.push({ of, amount: amount * times });
	};
	if (json.type === "create:sequenced_assembly") {
		add(json.ingredient);
		const loops = json.loops === undefined ? 1 : asWhole(json.loops);
		for (const step of asList(json.sequence).map(asObject)) {
			// The first Ingredient of each step is the half-made Item.
			const [, ...added] = asList(step.ingredients);
			if (step.keep_held_item !== true)
				for (const one of added) add(one, loops);
		}
		return {
			id,
			machine,
			ingredients,
			outputs: weighted(asList(json.results), game),
		};
	}
	if (json.pattern === undefined) {
		const { ingredients: listed, ingredient, template, base, addition } = json;
		const single = [ingredient, template, base, addition].filter(
			(one) => one !== undefined,
		);
		let used = listed === undefined ? single : asList(listed);
		if (json.keep_held_item === true) {
			// The Deployer holds the second Ingredient and keeps it: it is part of the Machine.
			const [onto, held, ...rest] = used;
			machine = `${machine} (${game.name(held)})`;
			used = [onto, ...rest];
		}
		for (const one of used) add(one);
	} else {
		const keys = asObject(json.key);
		for (const symbol of asList(json.pattern).map(asText).join("")) {
			if (symbol !== " ") add(keys[symbol]);
		}
	}

	const results =
		json.results === undefined ? [json.result] : asList(json.results);
	const outputs = results.map((result) => game.output(result));
	if (machine === "Crafting Table") giveBack(id, ingredients, outputs, game);
	if (givesBackWhatItTakes(ingredients, outputs)) throw new LeftOut("itself");
	return { id, machine, ingredients, outputs };
}

/** Whether a Recipe's Outputs are surely its Ingredients, as when crafting clears a Filter. */
function givesBackWhatItTakes(
	ingredients: MadeRecipe["ingredients"],
	outputs: MadeRecipe["outputs"],
): boolean {
	const taken = ingredients.map(({ of, amount }) =>
		"item" in of ? `${amount} ${of.item}` : "",
	);
	const given = outputs.map(({ item, amount, chance }) =>
		chance === undefined ? `${amount} ${item}` : "",
	);
	return (
		JSON.stringify(taken.sort()) === JSON.stringify(given.sort()) &&
		!taken.includes("")
	);
}

/** What crafting leaves of an Item it uses, which the game's files don't say. */
const containers: Record<string, string | undefined> = {
	"minecraft:water_bucket": "minecraft:bucket",
	"minecraft:lava_bucket": "minecraft:bucket",
	"minecraft:milk_bucket": "minecraft:bucket",
	"minecraft:honey_bottle": "minecraft:glass_bottle",
	"minecraft:dragon_breath": "minecraft:glass_bottle",
};

/** Adds to the `outputs` of a crafting Recipe the containers its `ingredients` leave. */
function giveBack(
	id: string,
	ingredients: MadeRecipe["ingredients"],
	outputs: MadeRecipe["outputs"],
	game: Game,
): void {
	for (const { of, amount } of ingredients) {
		if (!("item" in of)) {
			if (of.items.some((item) => containers[item])) {
				throw new Error(`${id}: ${of.tag} has an Item that leaves a container`);
			}
			continue;
		}
		const container = containers[of.item];
		if (!container) continue;
		const same = outputs.find(
			(output) => output.item === container && output.chance === undefined,
		);
		if (same) same.amount += amount;
		else outputs.push(game.output({ id: container, count: amount }));
	}
}

/**
 * The Outputs of a Sequenced Assembly, which makes one of its results each
 * time: each result's `chance` is its weight, 1 when it has none.
 */
function weighted(results: unknown[], game: Game): MadeRecipe["outputs"] {
	const weights = results.map((result) =>
		asNumber(asObject(result).chance ?? 1),
	);
	const total = weights.reduce((sum, weight) => sum + weight, 0);
	return results.map((result, index) => {
		const { chance: _, ...certain } = asObject(result);
		const output = game.output(certain);
		return results.length === 1
			? output
			: { ...output, chance: percent((weights[index] ?? 0) / total) };
	});
}

function key(of: Choice): string {
	return "item" in of ? `item ${of.item}` : `tag ${of.tag}`;
}

/**
 * The game's Tags, with the Tags inside them opened up, and how each Item the
 * Recipes and Tags name is counted.
 */
class Game {
	readonly #source: Source;
	/** Each Item met so far: a fluid in mB, anything else in pieces. */
	readonly units = new Map<string, "pieces" | "mB">();

	constructor(source: Source) {
		this.#source = source;
	}

	/** What an Ingredient written as `json` in a Recipe takes, and how much. */
	ingredient(json: unknown): { of: Choice; amount: number } {
		if (Array.isArray(json)) return { of: this.#list(json), amount: 1 };
		const ingredient = asObject(json);
		const { type, item, tag, fluid, amount } = ingredient;
		switch (type) {
			case undefined:
				return {
					of:
						item === undefined
							? this.#tag("item", asText(tag))
							: { item: this.#met(asText(item), "pieces") },
					amount: 1,
				};
			case "neoforge:block_tag":
				return { of: this.#tag("block", asText(tag)), amount: 1 };
			case "neoforge:single":
				return {
					of: { item: this.#met(asText(fluid), "mB") },
					amount: asWhole(amount),
				};
			case "neoforge:tag":
				return { of: this.#tag("fluid", asText(tag)), amount: asWhole(amount) };
			case "neoforge:components":
				throw new LeftOut("fluidComponents");
			default:
				throw new Error(`Unknown Ingredient ${JSON.stringify(ingredient)}`);
		}
	}

	/** The name of what an Ingredient written as `json` takes. */
	name(json: unknown): string {
		const { of } = this.ingredient(json);
		return "item" in of ? nameFromId(of.item) : of.name;
	}

	/**
	 * What a list of Items and Tags as an Ingredient takes: its one Item, or
	 * any Item of the Tag that `listTags` has for it.
	 */
	#list(json: unknown[]): Choice {
		const items = [
			...new Set(
				json.flatMap((entry) => {
					const of = this.ingredient(entry).of;
					return "item" in of ? [of.item] : of.items;
				}),
			),
		].sort(compare);
		const [only] = items;
		if (items.length === 1 && only) return { item: only };
		const key = items.join(" ");
		const listed = listTags.find(
			(tag) => [...tag.items].sort(compare).join(" ") === key,
		);
		if (!listed) throw new Error(`No Tag in listTags for the list ${key}`);
		return { tag: listed.id, name: listed.name, items, unit: "pieces" };
	}

	/** What a Tag as an Ingredient takes: its one Item, or any of its Items. */
	#tag(kind: TagKind, tag: string): Choice {
		const unit = kind === "fluid" ? "mB" : "pieces";
		const items = this.items(kind, tag).map((id) => this.#met(id, unit));
		const [only] = items;
		if (!only) throw new LeftOut("emptyTag");
		return items.length === 1
			? { item: only }
			: { tag: `#${tag}`, name: nameFromId(tag), items, unit };
	}

	/** Whether a NeoForge condition written as `json` holds in the game. */
	holds(json: unknown): boolean {
		const condition = asObject(json);
		switch (condition.type) {
			case "neoforge:mod_loaded":
				return this.#source.namespaces.includes(asText(condition.modid));
			case "neoforge:not":
				return !this.holds(condition.value);
			case "neoforge:tag_empty":
				return this.items("item", asText(condition.tag)).length === 0;
			default:
				throw new Error(`Unknown condition ${JSON.stringify(condition)}`);
		}
	}

	/** An Output written as `json` in a Recipe: an Item with a count, or a fluid with an amount. */
	output(json: unknown): MadeRecipe["outputs"][number] {
		const { id, count = 1, amount, chance } = asObject(json);
		const fluid = amount !== undefined;
		const output = {
			item: this.#met(asText(id), fluid ? "mB" : "pieces"),
			amount: asWhole(fluid ? amount : count),
		};
		return chance === undefined
			? output
			: { ...output, chance: percent(asNumber(chance)) };
	}

	/** `id`, after checking that it is counted as `unit` everywhere. */
	#met(id: string, unit: "pieces" | "mB"): string {
		const known = this.units.get(id);
		if (known && known !== unit)
			throw new Error(`${id} is in pieces and in mB`);
		this.units.set(id, unit);
		return id;
	}

	/** The IDs of the Tag's Items, each once, sorted. */
	items(kind: TagKind, tag: string, seen = new Set<string>()): string[] {
		if (seen.has(tag)) return [];
		seen.add(tag);
		const files = this.#source.tags[kind].get(tag) ?? [];
		const values = files.flatMap((file) => asList(asObject(file).values));
		const ids = values.flatMap((value) => {
			const optional = typeof value === "object";
			const id = optional ? asText(asObject(value).id) : asText(value);
			// What a mod that isn't there adds when it is there.
			if (
				optional &&
				asObject(value).required === false &&
				!this.#isInGame(id)
			) {
				return [];
			}
			if (id.startsWith("#")) return this.items(kind, id.slice(1), seen);
			// Water spreading, not water to take.
			if (kind === "fluid" && id.split(":")[1]?.startsWith("flowing_"))
				return [];
			return [id];
		});
		return [...new Set(ids)].sort(compare);
	}

	/** Whether the Item or Tag `id` is of one of the game's namespaces. */
	#isInGame(id: string): boolean {
		const namespace = id.replace(/^#/, "").split(":")[0] ?? "";
		return this.#source.namespaces.includes(namespace);
	}
}

/** Words a name leaves in lower case, unless one starts it. */
const smallWords = new Set(["and", "or", "of", "the", "for", "to"]);

/**
 * The name of an Item, a Tag, or a Machine made from its ID: the path's words
 * with capitals, the last folder first, as `minecraft:oak_planks` → "Oak
 * Planks", `minecraft:heart_of_the_sea` → "Heart of the Sea", and
 * `#c:glass_blocks/colorless` → "Colorless Glass Blocks".
 */
function nameFromId(id: string): string {
	const path = id.replace(/^#/, "").split(":").pop() ?? "";
	const words = path.split("/").reverse().join("_").split("_");
	return words
		.filter((word) => word !== "")
		.map((word, index) =>
			index > 0 && smallWords.has(word)
				? word
				: word.charAt(0).toUpperCase() + word.slice(1),
		)
		.join(" ");
}

/** A chance from 0 to 1 as a percentage with at most 4 decimals, as the app takes it. */
function percent(chance: number): number {
	const rounded = Math.round(chance * 1_000_000) / 10_000;
	if (rounded <= 0 || rounded >= 100)
		throw new Error(`Chance out of range: ${chance}`);
	return rounded;
}

/** Compares text by its characters' codes, the same on every machine. */
export function compare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

/** Compares lists of numbers and text by their first difference. */
function compareLists(a: (number | string)[], b: (number | string)[]): number {
	for (let index = 0; index < Math.min(a.length, b.length); index++) {
		const [x, y] = [a[index], b[index]];
		if (x === y || x === undefined || y === undefined) continue;
		return typeof x === "number" && typeof y === "number"
			? x - y
			: compare(String(x), String(y));
	}
	return a.length - b.length;
}

function asObject(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		throw new Error(`Expected an object: ${JSON.stringify(value)}`);
	}
	return value as Record<string, unknown>;
}

function asList(value: unknown): unknown[] {
	if (!Array.isArray(value))
		throw new Error(`Expected a list: ${JSON.stringify(value)}`);
	return value;
}

function asNumber(value: unknown): number {
	if (typeof value !== "number")
		throw new Error(`Expected a number: ${JSON.stringify(value)}`);
	return value;
}

function asWhole(value: unknown): number {
	const number = asNumber(value);
	if (!Number.isSafeInteger(number) || number <= 0) {
		throw new Error(`Expected a whole number above 0: ${number}`);
	}
	return number;
}

function asText(value: unknown): string {
	if (typeof value !== "string")
		throw new Error(`Expected text: ${JSON.stringify(value)}`);
	return value;
}
