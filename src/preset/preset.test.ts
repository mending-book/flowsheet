import { describe, expect, it } from "vitest";
import { type Bundle, emptyFlowsheet } from "../bundle";
import { presetFileName, readPreset, writePreset } from "./preset";

const oakPlanks = "minecraft:oak_planks";
const lava = "minecraft:lava";
const stick = "minecraft:stick";
const obsidian = "minecraft:obsidian";
const planks = "#minecraft:planks";
const fuel = "#fuel";

/** Sticks from any Planks, and Obsidian from Lava with a chance of some of the Lava back, in a Bundle with a name and a Flowsheet. */
const factory: Bundle = {
	name: "Create factory",
	items: [
		{ id: oakPlanks, name: "Oak Planks", unit: "pieces" },
		{ id: lava, name: "", unit: "mB" },
		{ id: stick, name: "Stick", unit: "pieces", chosenRecipe: 0 },
		{ id: obsidian, name: "Obsidian", unit: "pieces" },
	],
	tags: [
		{ id: planks, name: "Planks", unit: "pieces", items: [oakPlanks] },
		{ id: fuel, name: "Fuel", unit: "mB", items: [] },
	],
	recipes: [
		{
			machine: "Crafting Table",
			ingredients: [{ tag: planks, amount: 2 }],
			outputs: [{ item: stick, amount: 4 }],
		},
		{
			machine: "Mixing (Heated)",
			ingredients: [{ item: lava, amount: 1000 }],
			outputs: [
				{ item: obsidian, amount: 1 },
				{ item: lava, amount: 250, chance: 12.5 },
			],
		},
	],
	flowsheets: [{ ...emptyFlowsheet, name: "Sticks" }],
};

/** What the file of `factory` holds in format 1. */
const factoryFile = {
	flowsheetPreset: 1,
	items: [
		{ id: "minecraft:oak_planks", name: "Oak Planks" },
		{ id: "minecraft:lava", name: "", unit: "mB" },
		{ id: "minecraft:stick", name: "Stick", defaultRecipe: 0 },
		{ id: "minecraft:obsidian", name: "Obsidian" },
	],
	tags: [
		{
			id: "#minecraft:planks",
			name: "Planks",
			items: ["minecraft:oak_planks"],
		},
		{ id: "#fuel", name: "Fuel", unit: "mB", items: [] },
	],
	recipes: [
		{
			machine: "Crafting Table",
			ingredients: [{ tag: "#minecraft:planks", amount: 2 }],
			outputs: [{ item: "minecraft:stick", amount: 4 }],
		},
		{
			machine: "Mixing (Heated)",
			ingredients: [{ item: "minecraft:lava", amount: 1000 }],
			outputs: [
				{ item: "minecraft:obsidian", amount: 1 },
				{ item: "minecraft:lava", amount: 250, chance: 12.5 },
			],
		},
	],
};

/** Changes a file before it is read. A file can hold anything, so nothing about it is known here. */
// biome-ignore lint/suspicious/noExplicitAny: see above
type Change = (file: any) => unknown;

/** The text of the file of `factory` after `change`. */
function changed(change: Change): string {
	const file = structuredClone(factoryFile);
	change(file);
	return JSON.stringify(file);
}

/** An Item as a file has it. */
const item = (id: string) => ({ id, name: "Extra" });

describe("writePreset", () => {
	it("writes the Items, Tags, and Recipes by ID, and nothing of the Bundle's name or Flowsheets", () => {
		expect(JSON.parse(writePreset(factory))).toEqual(factoryFile);
	});
});

describe("readPreset", () => {
	it("gives the same Items, Tags, and Recipes as were written", () => {
		const { items, tags, recipes } = factory;
		expect(readPreset(writePreset(factory))).toEqual({
			preset: { items, tags, recipes },
		});
	});

	it("reads format 1 as it was first written, whatever the app writes now", () => {
		expect(
			readPreset(`{
				"flowsheetPreset": 1,
				"items": [
					{ "id": "minecraft:oak_planks", "name": "Oak Planks" },
					{ "id": "minecraft:lava", "name": "Lava", "unit": "mB" },
					{ "id": "minecraft:stick", "name": "Stick", "defaultRecipe": 0 }
				],
				"tags": [
					{ "id": "#minecraft:planks", "name": "Planks", "items": ["minecraft:oak_planks"] }
				],
				"recipes": [
					{
						"machine": "Crafting Table",
						"ingredients": [{ "tag": "#minecraft:planks", "amount": 2 }],
						"outputs": [{ "item": "minecraft:stick", "amount": 4 }]
					}
				]
			}`),
		).toEqual({
			preset: {
				items: [
					{ id: oakPlanks, name: "Oak Planks", unit: "pieces" },
					{ id: lava, name: "Lava", unit: "mB" },
					{ id: stick, name: "Stick", unit: "pieces", chosenRecipe: 0 },
				],
				tags: [
					{ id: planks, name: "Planks", unit: "pieces", items: [oakPlanks] },
				],
				recipes: [
					{
						machine: "Crafting Table",
						ingredients: [{ tag: planks, amount: 2 }],
						outputs: [{ item: stick, amount: 4 }],
					},
				],
			},
		});
	});

	it("ignores keys it doesn't know, and takes pieces written out", () => {
		const { items, tags, recipes } = factory;
		const file = changed((file) => {
			file.author = "Steve";
			file.items[0].unit = "pieces";
			file.items[0].color = "brown";
			file.tags[0].unit = "pieces";
			file.tags[0].replace = false;
			file.recipes[0].shaped = true;
			file.recipes[0].ingredients[0].chance = 50;
			file.recipes[0].outputs[0].tag = "#sticks";
		});
		expect(readPreset(file)).toEqual({ preset: { items, tags, recipes } });
	});

	it("forgets the player's choice of a Recipe that doesn't make the Item, as opening a URL does", () => {
		const { items, tags, recipes } = factory;
		const file = changed((file) => {
			file.items[0].defaultRecipe = 1;
		});
		expect(readPreset(file)).toEqual({ preset: { items, tags, recipes } });
	});

	it("tells a newer format apart, whatever else the file has", () => {
		expect(readPreset('{"flowsheetPreset": 2}')).toMatchObject({
			problem: "newerFormat",
		});
	});

	it.each([
		["nothing", ""],
		["text that isn't JSON", "<!doctype html>"],
		["JSON that is cut off", writePreset(factory).slice(0, -10)],
		["JSON that isn't an object", "null"],
		["a list", "[]"],
		["an object of something else", '{"name":"flowsheet"}'],
	])("refuses %s", (_, text) => {
		expect(readPreset(text)).toMatchObject({ problem: "notPreset" });
	});

	it.each<[string, Change]>([
		["no format number", (file) => delete file.flowsheetPreset],
		["a format number of 0", (file) => (file.flowsheetPreset = 0)],
		["a format number between two", (file) => (file.flowsheetPreset = 1.5)],
		["a format number in text", (file) => (file.flowsheetPreset = "1")],
		["no Items", (file) => delete file.items],
		["no Tags", (file) => delete file.tags],
		["no Recipes", (file) => delete file.recipes],
		["Items that aren't a list", (file) => (file.items = {})],
		["an Item that isn't an object", (file) => file.items.push(stick)],
		["an Item without an ID", (file) => file.items.push({ name: "Extra" })],
		[
			"an Item ID that isn't text",
			(file) => file.items.push({ ...item(stick), id: 7 }),
		],
		["an Item ID of only spaces", (file) => file.items.push(item(" "))],
		["an Item ID listed twice", (file) => file.items.push(item(stick))],
		["an Item without a name", (file) => delete file.items[0].name],
		["an Item name that isn't text", (file) => (file.items[0].name = 7)],
		["an unknown unit of an Item", (file) => (file.items[0].unit = "B")],
		["an empty unit of an Item", (file) => (file.items[0].unit = null)],
		[
			"a Default Recipe not listed",
			(file) => (file.items[2].defaultRecipe = 2),
		],
		[
			"a Default Recipe before the first",
			(file) => (file.items[2].defaultRecipe = -1),
		],
		[
			"a Default Recipe that isn't a number",
			(file) => (file.items[2].defaultRecipe = "0"),
		],
		["a Tag that isn't an object", (file) => file.tags.push(null)],
		["a Tag ID without its #", (file) => (file.tags[1].id = "fuel")],
		["a Tag ID of only a #", (file) => (file.tags[1].id = "#")],
		["a Tag ID listed twice", (file) => (file.tags[1].id = planks)],
		["a Tag name that isn't text", (file) => (file.tags[0].name = null)],
		["an unknown unit of a Tag", (file) => (file.tags[0].unit = "MB")],
		["a Tag without a list of Items", (file) => delete file.tags[1].items],
		["a Tag with an Item not listed", (file) => file.tags[0].items.push("a")],
		["a Tag with an Item twice", (file) => file.tags[0].items.push(oakPlanks)],
		["a Recipe that isn't an object", (file) => file.recipes.push("Stick")],
		["a Machine that isn't text", (file) => (file.recipes[0].machine = 7)],
		["a Recipe without a Machine", (file) => delete file.recipes[0].machine],
		[
			"a Recipe without a list of Ingredients",
			(file) => delete file.recipes[0].ingredients,
		],
		[
			"a Recipe without a list of Outputs",
			(file) => delete file.recipes[0].outputs,
		],
		["a Recipe without Outputs", (file) => (file.recipes[0].outputs = [])],
		[
			"an Ingredient of nothing",
			(file) => delete file.recipes[0].ingredients[0].tag,
		],
		[
			"an Ingredient of both an Item and a Tag",
			(file) => (file.recipes[0].ingredients[0].item = oakPlanks),
		],
		[
			"an Ingredient of an Item not listed",
			(file) => (file.recipes[1].ingredients[0].item = "minecraft:water"),
		],
		[
			"an Ingredient of a Tag not listed",
			(file) => (file.recipes[0].ingredients[0].tag = "#minecraft:logs"),
		],
		[
			"an Ingredient of a Tag given as an Item",
			(file) => (file.recipes[1].ingredients[0].item = planks),
		],
		[
			"an Ingredient without an amount",
			(file) => delete file.recipes[0].ingredients[0].amount,
		],
		[
			"an Ingredient's amount of 0",
			(file) => (file.recipes[0].ingredients[0].amount = 0),
		],
		[
			"an Output of an Item not listed",
			(file) => (file.recipes[0].outputs[0].item = "minecraft:water"),
		],
		[
			"an Output's amount that isn't whole",
			(file) => (file.recipes[0].outputs[0].amount = 0.5),
		],
		[
			"an Output's amount in text",
			(file) => (file.recipes[0].outputs[0].amount = "4"),
		],
		["a chance of 0", (file) => (file.recipes[1].outputs[1].chance = 0)],
		["a chance of 100", (file) => (file.recipes[1].outputs[1].chance = 100)],
		["a chance in text", (file) => (file.recipes[1].outputs[1].chance = "50")],
		["a chance of null", (file) => (file.recipes[1].outputs[1].chance = null)],
	])("refuses %s", (_, change) => {
		expect(readPreset(changed(change))).toMatchObject({ problem: "notPreset" });
	});
});

describe("presetFileName", () => {
	it("names the file after the Bundle", () => {
		expect(presetFileName(factory)).toBe("Create factory.json");
	});

	it("leaves out characters file names can't have", () => {
		const name = 'Iron: <"raw"/\\|?*>\n\u007f v1.2';
		expect(presetFileName({ ...factory, name })).toBe("Iron raw v1.2.json");
	});

	it.each(["", "  ", "???", "? / ?"])(
		"is preset.json for a Bundle named '%s', which leaves no name",
		(name) => {
			expect(presetFileName({ ...factory, name })).toBe("preset.json");
		},
	);
});
