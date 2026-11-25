import {
	type Bundle,
	forgetUnmadeByproducts,
	type Item,
	type ItemId,
	isAmount,
	isItemId,
	makes,
} from "../bundle";
import { deflateRaw, fromBase64Url, inflateRaw, toBase64Url } from "./bytes";

/**
 * URL format version 1 (not frozen yet): the compact JSON form below,
 * compressed with raw DEFLATE (ADR-0005), written as base64url.
 *
 * Each Item ID is listed once, and Recipes and Flowsheets refer to Items by
 * their index in that list. Processes refer to Recipes by their index in
 * `recipes`.
 */
type Compact = {
	/**
	 * [Item ID, display name], followed by the index of the Recipe the player
	 * chose most recently to make the Item, when there is one.
	 */
	items: ([ItemId, string] | [ItemId, string, number])[];
	/** [Machine, Ingredients, Outputs], each Ingredient and Output [Item index, amount] */
	recipes: [string, [number, number][], [number, number][]][];
	/**
	 * [Targets, Processes], each Target [Item index, amount], each Process
	 * [Recipe index, Item index] or, when it sends Byproducts into Streams,
	 * [Recipe index, Item index, the Byproducts' Item indexes]
	 */
	flowsheets: [
		[number, number][],
		([number, number] | [number, number, number[]])[],
	][];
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
		items: bundle.items.map(({ id, name, chosenRecipe }) =>
			chosenRecipe === undefined ? [id, name] : [id, name, chosenRecipe],
		),
		recipes: bundle.recipes.map((recipe) => [
			recipe.machine,
			recipe.ingredients.map(({ item, amount }) => [indexOf(item), amount]),
			recipe.outputs.map(({ item, amount }) => [indexOf(item), amount]),
		]),
		flowsheets: bundle.flowsheets.map((flowsheet) => [
			flowsheet.targets.map(({ item, amount }) => [indexOf(item), amount]),
			flowsheet.processes.map(({ recipe, item, sentByproducts }) =>
				sentByproducts
					? [recipe, indexOf(item), sentByproducts.map(indexOf)]
					: [recipe, indexOf(item)],
			),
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

	const listed = asList(compact.items).map((entry) => {
		const [id, name, chosenRecipe] = asList(entry);
		return { id: asItemId(id), name: asText(name), chosenRecipe };
	});
	const ids = listed.map((item) => item.id);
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

	const items = listed.map(({ id, name, chosenRecipe }): Item => {
		if (chosenRecipe === undefined) return { id, name };
		const index = asListedRecipe(recipes, chosenRecipe);
		const recipe = recipes[index];
		// The app forgets a chosen Recipe that no longer makes its Item, so a URL
		// can only have one if a later app version edits Recipes another way.
		// Forgetting it here too keeps such a URL opening (ADR-0004).
		return recipe && makes(recipe, id)
			? { id, name, chosenRecipe: index }
			: { id, name };
	});

	const flowsheets = asList(compact.flowsheets).map((entry) => {
		const [targets, processes] = asList(entry);
		const flowsheet = {
			targets: asList(targets).map((target) => {
				const [item, amount] = asList(target);
				return { item: asListedItem(ids, item), amount: asAmount(amount) };
			}),
			processes: asList(processes).map((process) => {
				const [recipeIndex, itemIndex, sent] = asList(process);
				const recipe = asListedRecipe(recipes, recipeIndex);
				const item = asListedItem(ids, itemIndex);
				const sentByproducts =
					sent === undefined
						? []
						: asList(sent).map((index) => asListedItem(ids, index));
				if (sentByproducts.includes(item)) {
					fail("A Process sends the Item it was added for as a Byproduct");
				}
				if (new Set(sentByproducts).size !== sentByproducts.length) {
					fail("A Process sends a Byproduct twice");
				}
				// The app forgets a Byproduct its Recipe no longer makes, so a URL
				// can only have one if a later app version edits Recipes another
				// way. Forgetting it here too keeps such a URL opening (ADR-0004).
				return forgetUnmadeByproducts(
					{ recipe, item, sentByproducts },
					recipes[recipe] ?? fail("Expected the index of a listed Recipe"),
				);
			}),
		};
		// Each Item has one Stream for now, and one Process at most fills it.
		const expanded = flowsheet.processes.map((process) => process.item);
		if (new Set(expanded).size !== expanded.length) {
			fail("A Flowsheet expands an Item twice");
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

/** `index`, when it is the index of a Recipe in `recipes`. */
function asListedRecipe(recipes: unknown[], index: unknown): number {
	if (
		typeof index !== "number" ||
		!Number.isInteger(index) ||
		index < 0 ||
		index >= recipes.length
	) {
		fail("Expected the index of a listed Recipe");
	}
	return index;
}
