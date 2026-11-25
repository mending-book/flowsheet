import {
	type Bundle,
	forgetUnmadeByproducts,
	type Item,
	type ItemId,
	isAmount,
	isChance,
	isItemId,
	type Mode,
	makes,
	modes,
	type Output,
	type RateUnit,
	rateUnits,
	type Unit,
} from "../bundle";
import { Fraction } from "../fraction";
import { deflateRaw, fromBase64Url, inflateRaw, toBase64Url } from "./bytes";

/**
 * URL format version 1 (not frozen yet): the compact JSON form below,
 * compressed with raw DEFLATE (ADR-0005), written as base64url.
 *
 * Each Item ID is listed once, and Recipes and Flowsheets refer to Items by
 * their index in that list. Processes refer to Recipes by their index in
 * `recipes`. Amounts that can be fractions are written as `Fraction.toString`
 * writes them, in lowest terms, such as `"3"` or `"7/2"`.
 */
type Compact = {
	/**
	 * [Item ID, display name, unit, chosen Recipe]: the unit "mB" for an Item
	 * counted in mB, and the index of the Recipe the player chose most recently
	 * to make the Item. Entries at the end that the Item lacks are left off, and
	 * one it lacks before an entry it has is null: pieces, or no choice.
	 */
	items: (
		| [ItemId, string]
		| [ItemId, string, "mB"]
		| [ItemId, string, "mB" | null, number]
	)[];
	/**
	 * [Machine, Ingredients, Outputs, time per Run in seconds], each Ingredient
	 * [Item index, amount] and each Output [Item index, amount], with a third
	 * entry for a Chance Output: its chance in percent. A Recipe without a time
	 * per Run leaves it out.
	 */
	recipes: (
		| [string, [number, number][], CompactOutput[]]
		| [string, [number, number][], CompactOutput[], string]
	)[];
	/**
	 * [name, Targets, Processes, mode, rate unit], each Target [Item index,
	 * amount] and each Process [Recipe index, Item index, the Item indexes of
	 * the Byproducts it sends into Streams, its own time per Run in seconds].
	 * A Process leaves out its own time per Run when it has none, and then the
	 * Byproducts too when it sends none.
	 */
	flowsheets: [
		string,
		[number, string][],
		(
			| [number, number]
			| [number, number, number[]]
			| [number, number, number[], string]
		)[],
		Mode,
		RateUnit,
	][];
};

/** An Output: [Item index, amount], or [Item index, amount, chance in percent]. */
type CompactOutput = [number, number] | [number, number, number];

/** Writes `bundle` in format version 1, without the version. */
export async function encodeV1(bundle: Bundle): Promise<string> {
	const indexes = new Map(bundle.items.map((item, i) => [item.id, i]));
	const indexOf = (id: ItemId) => {
		const index = indexes.get(id);
		if (index === undefined) throw new Error(`The Bundle has no Item ${id}`);
		return index;
	};
	const compact: Compact = {
		items: bundle.items.map(
			({ id, name, unit, chosenRecipe }): Compact["items"][number] => {
				const mB = unit === "mB" ? "mB" : null;
				if (chosenRecipe !== undefined) return [id, name, mB, chosenRecipe];
				return mB ? [id, name, mB] : [id, name];
			},
		),
		recipes: bundle.recipes.map((recipe) => {
			const ingredients = recipe.ingredients.map(
				({ item, amount }): [number, number] => [indexOf(item), amount],
			);
			const outputs = recipe.outputs.map(
				({ item, amount, chance }): CompactOutput =>
					chance === undefined
						? [indexOf(item), amount]
						: [indexOf(item), amount, chance],
			);
			return recipe.timePerRun
				? [recipe.machine, ingredients, outputs, `${recipe.timePerRun}`]
				: [recipe.machine, ingredients, outputs];
		}),
		flowsheets: bundle.flowsheets.map((flowsheet) => [
			flowsheet.name,
			flowsheet.targets.map(({ item, amount }) => [indexOf(item), `${amount}`]),
			flowsheet.processes.map(
				({ recipe, item, sentByproducts, timePerRun }) => {
					const sent = (sentByproducts ?? []).map(indexOf);
					if (timePerRun) {
						return [recipe, indexOf(item), sent, `${timePerRun}`];
					}
					return sentByproducts
						? [recipe, indexOf(item), sent]
						: [recipe, indexOf(item)];
				},
			),
			flowsheet.mode,
			flowsheet.rateUnit,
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
		const [id, name, unit, chosenRecipe] = asList(entry);
		return {
			id: asItemId(id),
			name: asText(name),
			unit: asUnit(unit),
			chosenRecipe,
		};
	});
	const ids = listed.map((item) => item.id);
	if (new Set(ids).size !== ids.length) fail("An Item ID is listed twice");

	/** An Ingredient, or an Output without its chance: [Item index, amount]. */
	const asItemAmount = (entry: unknown) => {
		const [index, amount] = asList(entry);
		return { item: asListedItem(ids, index), amount: asAmount(amount) };
	};
	/** An Output: [Item index, amount], or [Item index, amount, chance]. */
	const asOutput = (entry: unknown): Output => {
		const [, , chance] = asList(entry);
		const output = asItemAmount(entry);
		return chance === undefined
			? output
			: { ...output, chance: asChance(chance) };
	};
	/** The Ingredients or the Outputs of a Recipe: one or more of `asEntry`. */
	const asOneOrMore = <T>(value: unknown, asEntry: (entry: unknown) => T) => {
		const list = asList(value).map(asEntry);
		if (list.length === 0) fail("A Recipe has no Ingredients or no Outputs");
		return list;
	};
	const recipes = asList(compact.recipes).map((entry) => {
		const [machine, ingredients, outputs, timePerRun] = asList(entry);
		return {
			machine: asText(machine),
			ingredients: asOneOrMore(ingredients, asItemAmount),
			outputs: asOneOrMore(outputs, asOutput),
			...asOptionalTimePerRun(timePerRun),
		};
	});

	const items = listed.map(({ id, name, unit, chosenRecipe }): Item => {
		if (chosenRecipe === undefined || chosenRecipe === null) {
			return { id, name, unit };
		}
		const index = asListedRecipe(recipes, chosenRecipe);
		const recipe = recipes[index];
		// The app forgets a chosen Recipe that no longer makes its Item, so a URL
		// can only have one if a later app version edits Recipes another way.
		// Forgetting it here too keeps such a URL opening (ADR-0004).
		return recipe && makes(recipe, id)
			? { id, name, unit, chosenRecipe: index }
			: { id, name, unit };
	});

	const flowsheets = asList(compact.flowsheets).map((entry) => {
		const [name, targets, processes, mode, rateUnit] = asList(entry);
		const flowsheet = {
			name: asText(name),
			mode: asOneOf(mode, modes),
			rateUnit: asOneOf(rateUnit, rateUnits),
			targets: asList(targets).map((target) => {
				const [item, amount] = asList(target);
				return { item: asListedItem(ids, item), amount: asPositive(amount) };
			}),
			processes: asList(processes).map((process) => {
				const [recipeIndex, itemIndex, sent, timePerRun] = asList(process);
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
				return {
					...forgetUnmadeByproducts(
						{ recipe, item, sentByproducts },
						recipes[recipe] ?? fail("Expected the index of a listed Recipe"),
					),
					...asOptionalTimePerRun(timePerRun),
				};
			}),
		};
		if (
			flowsheet.mode === "total" &&
			!flowsheet.targets.every(({ amount }) => amount.isWhole())
		) {
			fail("A Target in total mode isn't a whole number");
		}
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

function asOneOf<T extends string>(value: unknown, options: readonly T[]): T {
	const found = options.find((option) => option === value);
	if (found === undefined) fail(`Expected one of ${options.join(", ")}`);
	return found;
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

function asChance(value: unknown): number {
	if (typeof value !== "number" || !isChance(value)) {
		fail("Expected a chance above 0 and below 100");
	}
	return value;
}

/** An Item's unit: absent or null for pieces, or "mB". */
function asUnit(value: unknown): Unit {
	if (value === undefined || value === null) return "pieces";
	if (value !== "mB") fail("Expected the unit mB");
	return value;
}

/** A number above 0, written as `Fraction.toString` writes it. */
function asPositive(value: unknown): Fraction {
	const fraction = Fraction.parse(asText(value));
	if (!fraction?.isPositive()) fail("Expected a fraction above 0");
	return fraction;
}

/** The time per Run a Recipe or a Process lists last, when it lists one. */
function asOptionalTimePerRun(value: unknown): { timePerRun?: Fraction } {
	return value === undefined ? {} : { timePerRun: asPositive(value) };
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
