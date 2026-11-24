import type { Bundle } from "../bundle";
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
	items: [string, string][];
	/** [Machine, Ingredients, Outputs], each Ingredient and Output [Item index, amount] */
	recipes: [string, [number, number][], [number, number][]][];
};

export async function encodeV1(bundle: Bundle): Promise<string> {
	const index = new Map(bundle.items.map((item, i) => [item.id, i]));
	const indexOf = (id: string) => {
		const i = index.get(id);
		if (i === undefined) throw new Error(`The Bundle has no Item ${id}`);
		return i;
	};
	const compact: Compact = {
		items: bundle.items.map((item) => [item.id, item.name]),
		recipes: bundle.recipes.map((recipe) => [
			recipe.machine,
			recipe.ingredients.map((ingredient) => [
				indexOf(ingredient.item),
				ingredient.amount,
			]),
			recipe.outputs.map((output) => [indexOf(output.item), output.amount]),
		]),
	};
	const json = new TextEncoder().encode(JSON.stringify(compact));
	return toBase64Url(await deflateRaw(json));
}

/** Throws when `payload` isn't a version-1 Bundle. */
export async function decodeV1(payload: string): Promise<Bundle> {
	const bytes = await inflateRaw(fromBase64Url(payload));
	const compact = record(
		JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
	);

	const items = list(compact.items).map((entry) => {
		const [id, name] = list(entry);
		return { id: text(id), name: text(name) };
	});
	const ids = items.map((item) => item.id);
	if (ids.some((id) => id === "")) fail("An Item has an empty ID");
	if (new Set(ids).size !== ids.length) fail("An Item ID is listed twice");

	const amounts = (value: unknown) => {
		const entries = list(value).map((entry) => {
			const [index, amount] = list(entry);
			return { item: idAt(ids, index), amount: wholeAboveZero(amount) };
		});
		if (entries.length === 0) fail("A Recipe has no Ingredients or no Outputs");
		return entries;
	};
	const recipes = list(compact.recipes).map((entry) => {
		const [machine, ingredients, outputs] = list(entry);
		return {
			machine: text(machine),
			ingredients: amounts(ingredients),
			outputs: amounts(outputs),
		};
	});

	return { items, recipes };
}

function fail(reason: string): never {
	throw new Error(reason);
}

function record(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		fail("Expected an object");
	}
	return value as Record<string, unknown>;
}

function list(value: unknown): unknown[] {
	if (!Array.isArray(value)) fail("Expected a list");
	return value;
}

function text(value: unknown): string {
	if (typeof value !== "string") fail("Expected text");
	return value;
}

function wholeAboveZero(value: unknown): number {
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
		fail("Expected a whole number above 0");
	}
	return value;
}

function idAt(ids: string[], index: unknown): string {
	const id = typeof index === "number" ? ids[index] : undefined;
	if (id === undefined) fail("Expected the index of a listed Item");
	return id;
}
