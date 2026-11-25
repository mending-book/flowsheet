import { type Bundle, type ItemId, isAmount, isItemId } from "../bundle";
import { deflateRaw, fromBase64Url, inflateRaw, toBase64Url } from "./bytes";

/**
 * URL format version 1 (not frozen yet): the compact JSON form below,
 * compressed with raw DEFLATE (ADR-0005), written as base64url.
 *
 * Each Item ID is listed once, and Recipes refer to Items by their index in
 * that list.
 */
type Compact = {
	/** [Item ID, display name] */
	items: [ItemId, string][];
	/** [Machine, Ingredients, Outputs], each Ingredient and Output [Item index, amount] */
	recipes: [string, [number, number][], [number, number][]][];
};

/** Writes `bundle` in format version 1, without the version. */
export async function encodeV1(bundle: Bundle): Promise<string> {
	const indexes = new Map(bundle.items.map((item, i) => [item.id, i]));
	const indexOf = (id: ItemId) => {
		const index = indexes.get(id);
		if (index === undefined) throw new Error(`The Bundle has no Item ${id}`);
		return index;
	};
	const compact: Compact = {
		items: bundle.items.map((item) => [item.id, item.name]),
		recipes: bundle.recipes.map((recipe) => [
			recipe.machine,
			recipe.ingredients.map(({ item, amount }) => [indexOf(item), amount]),
			recipe.outputs.map(({ item, amount }) => [indexOf(item), amount]),
		]),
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

	const items = asList(compact.items).map((entry) => {
		const [id, name] = asList(entry);
		return { id: asItemId(id), name: asText(name) };
	});
	const ids = items.map((item) => item.id);
	if (new Set(ids).size !== ids.length) fail("An Item ID is listed twice");

	/** The Ingredients or the Outputs of a Recipe: one or more [Item index, amount]. */
	const asIngredientsOrOutputs = (value: unknown) => {
		const list = asList(value).map((entry) => {
			const [index, amount] = asList(entry);
			return { item: asListedItem(ids, index), amount: asAmount(amount) };
		});
		if (list.length === 0) fail("A Recipe has no Ingredients or no Outputs");
		return list;
	};
	const recipes = asList(compact.recipes).map((entry) => {
		const [machine, ingredients, outputs] = asList(entry);
		return {
			machine: asText(machine),
			ingredients: asIngredientsOrOutputs(ingredients),
			outputs: asIngredientsOrOutputs(outputs),
		};
	});

	return { items, recipes };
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

/** The ID of the Item at `index` in `ids`. */
function asListedItem(ids: ItemId[], index: unknown): ItemId {
	const id = typeof index === "number" ? ids[index] : undefined;
	if (id === undefined) fail("Expected the index of a listed Item");
	return id;
}
