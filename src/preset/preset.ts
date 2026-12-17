import {
	type Bundle,
	type Ingredient,
	type Item,
	type ItemId,
	type ItemOrTag,
	isAmount,
	isChance,
	isItemId,
	isTagId,
	itemOrTag,
	makes,
	type Output,
	type Recipe,
	type Tag,
	type TagId,
	type Unit,
} from "../bundle";

/** What a Preset has of a Bundle (ADR-0013). */
export type Preset = Pick<Bundle, "items" | "tags" | "recipes">;

/** The number of the format the app writes a Preset's file in. */
const currentFormat = 1;

/**
 * A Preset's file in format 1. People and scripts write it too, so it names
 * Items and Tags by their ID, and leaves out each key that is `undefined`
 * here. A later format gets a new number, and the app keeps reading this one.
 */
interface PresetFile {
	flowsheetPreset: typeof currentFormat;
	items: {
		id: ItemId;
		name: string;
		unit: WrittenUnit;
		/** The index in `recipes` of the Recipe the player chose for the Item, if any. */
		defaultRecipe: number | undefined;
	}[];
	tags: { id: TagId; name: string; unit: WrittenUnit; items: ItemId[] }[];
	recipes: {
		machine: string;
		ingredients: (({ item: ItemId } | { tag: TagId }) & { amount: number })[];
		outputs: { item: ItemId; amount: number; chance: number | undefined }[];
	}[];
}

/** A unit as the file has it: nothing for pieces. */
type WrittenUnit = Exclude<Unit, "pieces"> | undefined;

/** The text of a Preset's file with the Items, Tags, and Recipes of `preset`, which can be a whole Bundle. */
export function writePreset({ items, tags, recipes }: Preset): string {
	const file: PresetFile = {
		flowsheetPreset: currentFormat,
		items: items.map(({ id, name, unit, chosenRecipe }) => ({
			id,
			name,
			unit: writtenUnit(unit),
			defaultRecipe: chosenRecipe,
		})),
		tags: tags.map(({ id, name, unit, items }) => ({
			id,
			name,
			unit: writtenUnit(unit),
			items,
		})),
		recipes: recipes.map(({ machine, ingredients, outputs }) => ({
			machine,
			ingredients: ingredients.map((ingredient) => ({
				...itemOrTag(ingredient),
				amount: ingredient.amount,
			})),
			outputs: outputs.map(({ item, amount, chance }) => ({
				item,
				amount,
				chance,
			})),
		})),
	};
	return `${JSON.stringify(file, null, "\t")}\n`;
}

function writtenUnit(unit: Unit): WrittenUnit {
	return unit === "pieces" ? undefined : unit;
}

/** What a Preset's file holds, or why it can't be used. */
export type ReadPreset =
	| { preset: Preset }
	| {
			/** `newerFormat` when a later version of the app may read it. */
			problem: "notPreset" | "newerFormat";
			/** What is wrong with the file, in English, for whoever made it. */
			reason: string;
	  };

/**
 * Reads the text of a Preset's file. It can come from a stranger, so every
 * value is checked as a URL's is. Keys the format doesn't have are ignored.
 */
export function readPreset(text: string): ReadPreset {
	try {
		const file = asObject(JSON.parse(text));
		const format = file.flowsheetPreset;
		if (Number.isInteger(format) && Number(format) > currentFormat) {
			return {
				problem: "newerFormat",
				reason: `Format ${format} is newer than ${currentFormat}`,
			};
		}
		if (format !== currentFormat) fail("flowsheetPreset isn't a format number");
		return { preset: readFormat1(file) };
	} catch (error) {
		return { problem: "notPreset", reason: String(error) };
	}
}

/** Reads what a file in format 1 holds. Throws when a value in it is wrong. */
function readFormat1(file: Record<string, unknown>): Preset {
	const itemEntries = asList(file.items).map(asObject);
	const tagEntries = asList(file.tags).map(asObject);
	const itemIds = asIds(itemEntries, isItemId);
	const tagIds = asIds(tagEntries, isTagId);

	const recipes = asList(file.recipes).map((entry): Recipe => {
		const { machine, ingredients, outputs } = asObject(entry);
		const recipe = {
			machine: asText(machine),
			ingredients: asList(ingredients).map((entry): Ingredient => {
				const { item, tag, amount } = asObject(entry);
				if (item !== undefined && tag !== undefined) {
					fail("An Ingredient is of both an Item and a Tag");
				}
				const of: ItemOrTag =
					tag === undefined
						? { item: asListed(itemIds, item) }
						: { tag: asListed(tagIds, tag) };
				return { ...of, amount: asAmount(amount) };
			}),
			outputs: asList(outputs).map((entry): Output => {
				const { item, amount, chance } = asObject(entry);
				const output = {
					item: asListed(itemIds, item),
					amount: asAmount(amount),
				};
				return chance === undefined
					? output
					: { ...output, chance: asChance(chance) };
			}),
		};
		if (recipe.outputs.length === 0) fail("A Recipe has no Outputs");
		return recipe;
	});

	const items = itemEntries.map((entry): Item => {
		const { defaultRecipe } = entry;
		const item = asNamed(entry);
		if (defaultRecipe === undefined) return item;
		const recipe = recipes[Number(defaultRecipe)];
		if (typeof defaultRecipe !== "number" || !recipe) {
			fail("Expected the index of a Recipe in defaultRecipe");
		}
		// Forgotten when it doesn't make the Item, as when a URL is opened.
		return makes(recipe, item.id)
			? { ...item, chosenRecipe: defaultRecipe }
			: item;
	});
	const tags = tagEntries.map((entry): Tag => {
		const items = asList(entry.items).map((id) => asListed(itemIds, id));
		if (new Set(items).size !== items.length) fail("A Tag has an Item twice");
		return { ...asNamed(entry), items };
	});
	return { items, tags, recipes };
}

function fail(reason: string): never {
	throw new Error(reason);
}

function asObject(value: unknown): Record<string, unknown> {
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

/** The IDs of `entries`, each once, that `isId` accepts. */
function asIds(
	entries: Record<string, unknown>[],
	isId: (id: string) => boolean,
): Set<string> {
	const ids = entries.map(({ id }) => asText(id));
	if (!ids.every(isId)) fail("Expected an ID");
	const distinct = new Set(ids);
	if (distinct.size !== ids.length) fail("An ID is listed twice");
	return distinct;
}

/** `value`, when it is one of the listed `ids`. */
function asListed(ids: Set<string>, value: unknown): string {
	const id = asText(value);
	if (!ids.has(id)) fail(`${id} isn't listed`);
	return id;
}

/** What an Item and a Tag both have: an ID, a name, and a unit, pieces when it is left out. */
function asNamed({
	id,
	name,
	unit = "pieces",
}: Record<string, unknown>): Pick<Item & Tag, "id" | "name" | "unit"> {
	if (unit !== "pieces" && unit !== "mB")
		fail("Expected the unit pieces or mB");
	return { id: asText(id), name: asText(name), unit };
}

/**
 * The name of the file `bundle` is saved as a Preset in: the Bundle's name
 * without the characters some systems can't have in a file's name, or
 * `preset.json` when that leaves nothing.
 */
export function presetFileName({ name }: Bundle): string {
	const allowed = name.replace(/[\\/:*?"<>|\p{Cc}]/gu, "").trim();
	return `${allowed || "preset"}.json`;
}
