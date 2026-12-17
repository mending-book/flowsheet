import { describe, expect, it } from "vitest";
import type { Item, Tag } from "../bundle";
import { log, planks, planksTag, stick } from "../testing/woodworking";
import {
	type IngredientRow,
	leftOut,
	newItemIds,
	type OutputRow,
	type RecipeDraft,
	recipeFromDraft,
	rowItems,
	searchChoices,
} from "./recipeDraft";

const coal = "minecraft:coal";
const sawdust = "create:sawdust";

const items: Item[] = [
	{ id: log, name: "Oak Log", unit: "pieces" },
	{ id: planks, name: "Oak Planks", unit: "pieces" },
	{ id: stick, name: "Stick", unit: "pieces" },
	{ id: coal, name: "Coal", unit: "pieces" },
	{ id: sawdust, name: "Sawdust", unit: "pieces" },
];

/** An Ingredient row naming one of `items`. */
function ingredient(id: string, amount = ""): IngredientRow {
	return { item: { id }, amount };
}

/** An Output row naming one of `items`. */
function output(id: string, amount = "", chance = ""): OutputRow {
	return { item: { id }, amount, chance };
}

/** The Sawmill draft: 1 Oak Log → 6 Oak Planks, with whatever rows are given in place of those. */
function sawmill(change: Partial<RecipeDraft> = {}): RecipeDraft {
	return {
		machine: "Sawmill",
		ingredients: [ingredient(log, "1")],
		outputs: [output(planks, "6")],
		...change,
	};
}

describe("recipeFromDraft", () => {
	it("saves the Machine and each row's Item and amount", () => {
		expect(recipeFromDraft(items, sawmill())).toEqual({
			recipe: {
				machine: "Sawmill",
				ingredients: [{ item: log, amount: 1 }],
				outputs: [{ item: planks, amount: 6 }],
			},
			newItems: [],
		});
	});

	it("keeps an Ingredient that is a Tag, with the amount the player changes", () => {
		const draft = sawmill({
			ingredients: [
				ingredient(coal, "1"),
				{ item: { tag: planksTag.id }, amount: "3" },
				{ item: { tag: planksTag.id }, amount: "0" },
			],
		});
		expect(recipeFromDraft(items, draft)).toEqual({
			recipe: {
				machine: "Sawmill",
				ingredients: [
					{ item: coal, amount: 1 },
					{ tag: planksTag.id, amount: 3 },
				],
				outputs: [{ item: planks, amount: 6 }],
			},
			newItems: [],
		});
	});

	it("takes an empty amount as 1", () => {
		const draft = sawmill({
			ingredients: [ingredient(log, " ")],
			outputs: [output(planks, "")],
		});
		expect(recipeFromDraft(items, draft)).toMatchObject({
			recipe: {
				ingredients: [{ item: log, amount: 1 }],
				outputs: [{ item: planks, amount: 1 }],
			},
		});
	});

	it("leaves out a row whose amount is 0", () => {
		const draft = sawmill({
			ingredients: [ingredient(log, "1"), ingredient(coal, "0")],
			outputs: [output(planks, "6"), output(sawdust, "00")],
		});
		expect(recipeFromDraft(items, draft)).toMatchObject({
			recipe: {
				ingredients: [{ item: log, amount: 1 }],
				outputs: [{ item: planks, amount: 6 }],
			},
		});
	});

	it.each(["1.5", "-2", "x", "1e3"])(
		"says which row's amount %s isn't a whole number, 1 or more",
		(amount) => {
			const draft = sawmill({
				ingredients: [ingredient(log, "1"), ingredient(coal, amount)],
				outputs: [output(sawdust, amount), output(planks, "6")],
			});
			expect(recipeFromDraft(items, draft)).toEqual({
				problems: [
					{ problem: "amount", rows: "ingredients", index: 1 },
					{ problem: "amount", rows: "outputs", index: 0 },
				],
			});
		},
	);

	it("makes an Output with a chance below 100% a Chance Output, and one of 100% or none an Output", () => {
		const draft = sawmill({
			outputs: [
				output(planks, "6", ""),
				output(sawdust, "1", "12.5"),
				output(stick, "1", "100"),
			],
		});
		expect(recipeFromDraft(items, draft)).toMatchObject({
			recipe: {
				outputs: [
					{ item: planks, amount: 6 },
					{ item: sawdust, amount: 1, chance: 12.5 },
					{ item: stick, amount: 1 },
				],
			},
		});
	});

	it("leaves out an Output whose chance is 0%", () => {
		const draft = sawmill({
			outputs: [output(planks, "6"), output(sawdust, "1", "0")],
		});
		expect(recipeFromDraft(items, draft)).toMatchObject({
			recipe: { outputs: [{ item: planks, amount: 6 }] },
		});
	});

	it.each(["150", "-5", "x", "25%"])(
		"says which Output's chance %s isn't from 0 to 100%",
		(chance) => {
			const draft = sawmill({
				outputs: [output(planks, "6"), output(sawdust, "1", chance)],
			});
			expect(recipeFromDraft(items, draft)).toEqual({
				problems: [{ problem: "chance", index: 1 }],
			});
		},
	);

	it("leaves out a row with no Item, whatever else it has", () => {
		const draft = sawmill({
			ingredients: [{ item: null, amount: "x" }, ingredient(log, "1")],
			outputs: [
				output(planks, "6"),
				{ item: null, amount: "1", chance: "150" },
				{ item: { newName: "  " }, amount: "1", chance: "" },
			],
		});
		expect(recipeFromDraft(items, draft)).toEqual({
			recipe: {
				machine: "Sawmill",
				ingredients: [{ item: log, amount: 1 }],
				outputs: [{ item: planks, amount: 6 }],
			},
			newItems: [],
		});
	});

	it("adds a new Item a row names, with an ID made from its name", () => {
		const draft = sawmill({
			ingredients: [{ item: { newName: " Bamboo " }, amount: "2" }],
		});
		expect(recipeFromDraft(items, draft)).toEqual({
			recipe: {
				machine: "Sawmill",
				ingredients: [{ item: "bamboo", amount: 2 }],
				outputs: [{ item: planks, amount: 6 }],
			},
			newItems: [{ id: "bamboo", name: "Bamboo", unit: "pieces" }],
		});
	});

	it("adds one new Item for rows that name it alike", () => {
		const draft = sawmill({
			ingredients: [{ item: { newName: "Bamboo" }, amount: "2" }],
			outputs: [{ item: { newName: "bamboo" }, amount: "1", chance: "50" }],
		});
		expect(recipeFromDraft(items, draft)).toMatchObject({
			recipe: {
				ingredients: [{ item: "bamboo", amount: 2 }],
				outputs: [{ item: "bamboo", amount: 1, chance: 50 }],
			},
			newItems: [{ id: "bamboo", name: "Bamboo", unit: "pieces" }],
		});
	});

	it("gives new Items IDs no other Item has", () => {
		const withBamboo: Item[] = [
			...items,
			{ id: "bamboo", name: "Bamboo", unit: "pieces" },
		];
		const draft = sawmill({
			ingredients: [
				{ item: { newName: "Bamboo" }, amount: "" },
				{ item: { newName: "Bamboo 2" }, amount: "" },
			],
		});
		expect(recipeFromDraft(withBamboo, draft)).toMatchObject({
			recipe: {
				ingredients: [
					{ item: "bamboo_2", amount: 1 },
					{ item: "bamboo_2_2", amount: 1 },
				],
			},
			newItems: [
				{ id: "bamboo_2", name: "Bamboo" },
				{ id: "bamboo_2_2", name: "Bamboo 2" },
			],
		});
	});

	it("doesn't add a new Item only a left-out row names", () => {
		const draft = sawmill({
			ingredients: [
				ingredient(log, "1"),
				{ item: { newName: "Bamboo" }, amount: "0" },
			],
		});
		expect(recipeFromDraft(items, draft)).toMatchObject({ newItems: [] });
	});

	it("saves a Recipe without Ingredients once every Ingredient row is left out", () => {
		const draft: RecipeDraft = {
			machine: "Cobblestone Generator",
			ingredients: [{ item: null, amount: "" }, ingredient(coal, "0")],
			outputs: [output(log, "")],
		};
		expect(recipeFromDraft(items, draft)).toEqual({
			recipe: {
				machine: "Cobblestone Generator",
				ingredients: [],
				outputs: [{ item: log, amount: 1 }],
			},
			newItems: [],
		});
	});

	it("needs an Output once rows are left out", () => {
		const draft = sawmill({
			outputs: [output(planks, "0"), { item: null, amount: "", chance: "" }],
		});
		expect(recipeFromDraft(items, draft)).toEqual({
			problems: [{ problem: "output" }],
		});
	});

	it("doesn't ask for an Output when an Output has a problem to fix", () => {
		const draft = sawmill({ outputs: [output(planks, "x")] });
		expect(recipeFromDraft(items, draft)).toEqual({
			problems: [{ problem: "amount", rows: "outputs", index: 0 }],
		});
	});

	it("needs a Machine", () => {
		expect(recipeFromDraft(items, sawmill({ machine: "  " }))).toEqual({
			problems: [{ problem: "machine" }],
		});
	});
});

describe("newItemIds", () => {
	it("gives a name no row has yet the ID it would get next", () => {
		const draft = sawmill({
			ingredients: [{ item: { newName: "Raw Iron" }, amount: "" }],
		});
		const idOf = newItemIds(
			[...items, { id: "bamboo", name: "", unit: "pieces" }],
			rowItems(draft),
		);
		expect(idOf("raw iron")).toBe("raw_iron");
		expect(idOf("Bamboo")).toBe("bamboo_2");
		expect(idOf("Raw Iron 2")).toBe("raw_iron_2");
	});
});

describe("leftOut", () => {
	it("says why a row is left out of the saved Recipe", () => {
		expect(leftOut(ingredient(coal, "0"))).toBe("amount");
		expect(leftOut(output(sawdust, "1", "0"))).toBe("chance");
		expect(leftOut(output(sawdust, "0", "0"))).toBe("amount");
		expect(leftOut({ item: null, amount: "0" })).toBe("item");
		expect(leftOut(output(sawdust, "1", "25"))).toBeNull();
		expect(leftOut(ingredient(coal, "x"))).toBeNull();
	});
});

describe("searchChoices among Items", () => {
	const ids = (search: string) =>
		searchChoices(items, search).found.map(({ id }) => id);

	it("lists every Item while the search is empty, offering no new Item", () => {
		expect(searchChoices(items, " ")).toMatchObject({
			found: items,
			offersNew: false,
		});
	});

	it("lists the Items whose name or ID has the search in it, ignoring case", () => {
		expect(ids("plank")).toEqual([planks]);
		expect(ids("OAK_")).toEqual([log, planks]);
		expect(ids("oak ")).toEqual([log, planks]);
		expect(ids("create:")).toEqual([sawdust]);
	});

	it("offers a new Item unless an Item's name or ID is the search, ignoring case", () => {
		expect(searchChoices(items, "Bamboo").offersNew).toBe(true);
		expect(searchChoices(items, "Oak").offersNew).toBe(true);
		expect(searchChoices(items, " stick ").offersNew).toBe(false);
		expect(searchChoices(items, "MINECRAFT:STICK").offersNew).toBe(false);
	});

	it("lists first the Items whose name or ID is the search, so Enter chooses them", () => {
		const withSlab: Item[] = [
			{ id: "minecraft:oak_slab", name: "Oak Log Slab", unit: "pieces" },
			...items,
		];
		const listed = (search: string) =>
			searchChoices(withSlab, search).found.map(({ id }) => id);
		expect(listed("oak log")).toEqual([log, "minecraft:oak_slab"]);
		expect(listed("minecraft:oak_log")).toEqual([log]);
		expect(listed("oak")).toEqual(["minecraft:oak_slab", log, planks]);
	});

	it("matches an Item with no name by its ID", () => {
		const unnamed: Item[] = [{ id: "raw_iron", name: "", unit: "pieces" }];
		expect(searchChoices(unnamed, "raw_iron")).toMatchObject({
			found: unnamed,
			offersNew: false,
		});
	});

	it("leaves out the Items a Tag has already, and still offers no new Item by the name or ID of one", () => {
		const inTag = [planks, stick];

		expect(searchChoices(items, "oak", inTag)).toMatchObject({
			found: [items[0]],
			offersNew: true,
		});
		expect(searchChoices(items, "Oak Planks", inTag)).toMatchObject({
			found: [],
			offersNew: false,
		});
		expect(searchChoices(items, " ", inTag).found.map(({ id }) => id)).toEqual([
			log,
			coal,
			sawdust,
		]);
	});
});

describe("what Enter chooses in a list to choose from", () => {
	const onEnter = (search: string, except?: string[]) =>
		searchChoices(items, search, except).onEnter;

	it("is the first one found, or a new one by that name when the search finds none", () => {
		expect(onEnter("oak")).toEqual({ id: log });
		expect(onEnter(" Bamboo ")).toEqual({ newName: "Bamboo" });
	});

	it("is nothing while the search is empty", () => {
		expect(onEnter(" ")).toBeNull();
	});

	it("is nothing when the search finds only those left out, so part of an ID doesn't add a new one by mistake", () => {
		expect(onEnter("minecraft:oak_pl", [planks])).toBeNull();
		expect(onEnter("Oak Planks", [planks])).toBeNull();
		expect(onEnter("oak", [log])).toEqual({ id: planks });
	});
});

describe("searchChoices among Tags", () => {
	const logsTag: Tag = {
		id: "#minecraft:logs",
		name: "Logs",
		unit: "pieces",
		items: [log],
	};
	const tags = [planksTag, logsTag];

	it("lists the Tags the Item isn't in that the search finds, by name or ID", () => {
		expect(searchChoices(tags, "", [])).toMatchObject({
			found: tags,
			offersNew: false,
		});
		expect(searchChoices(tags, "minecraft", [logsTag.id]).found).toEqual([
			planksTag,
		]);
	});

	it("offers a new Tag unless a Tag's name or ID is the search, even a Tag the Item is in", () => {
		expect(searchChoices(tags, "Log", []).offersNew).toBe(true);
		expect(searchChoices(tags, "logs", []).offersNew).toBe(false);
		expect(searchChoices(tags, " #MINECRAFT:LOGS ", [])).toMatchObject({
			found: [logsTag],
			offersNew: false,
		});
		expect(searchChoices(tags, "logs", [logsTag.id])).toMatchObject({
			found: [],
			offersNew: false,
		});
	});
});
