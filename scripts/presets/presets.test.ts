import { describe, expect, it } from "vitest";
import { readPreset, writePreset } from "../../src/preset/preset.ts";
import { makePreset, type Source } from "./presets.ts";

// Miniature recipes and Tags written by hand in the games' formats. No file
// of either game is in this repository (#120).

/** The kinds of Tag files, each by the Tag's ID without `#`, as lists of the values in each file. */
type TagValues = Partial<
	Record<"item" | "fluid" | "block", Record<string, unknown[]>>
>;

/** A Source with `recipes` by their ID, the Tags in `tags`, and Minecraft alone unless `more` says otherwise. */
function source(
	recipes: Record<string, unknown>,
	tags: TagValues = {},
	more: Partial<Source> = {},
): Source {
	const files = (values: Record<string, unknown[]> = {}) =>
		new Map(
			Object.entries(values).map(([id, list]) => [id, [{ values: list }]]),
		);
	return {
		recipes: new Map(Object.entries(recipes)),
		tags: {
			item: files(tags.item),
			fluid: files(tags.fluid),
			block: files(tags.block),
		},
		namespaces: ["minecraft"],
		defaultRecipes: {},
		choosesFor: () => true,
		...more,
	};
}

/** The file `makePreset` makes of `from`, after checking that the app reads it and would write it the same. */
function made(from: Source) {
	const { text } = makePreset(from);
	const read = readPreset(text);
	if (!("preset" in read)) throw new Error(read.reason);
	expect(writePreset(read.preset)).toBe(text);
	return JSON.parse(text);
}

const planks = {
	"minecraft:planks": ["minecraft:oak_planks", "minecraft:spruce_planks"],
};

const stick = {
	type: "minecraft:crafting_shaped",
	category: "misc",
	key: { "#": { tag: "minecraft:planks" } },
	pattern: ["#", "#"],
	result: { count: 4, id: "minecraft:stick" },
};

describe("makePreset", () => {
	it("makes a Preset the app reads, with names from the IDs and a Recipe's Tag", () => {
		expect(
			made(source({ "minecraft:stick": stick }, { item: planks })),
		).toEqual({
			flowsheetPreset: 1,
			items: [
				{ id: "minecraft:oak_planks", name: "Oak Planks" },
				{ id: "minecraft:spruce_planks", name: "Spruce Planks" },
				{ id: "minecraft:stick", name: "Stick" },
			],
			tags: [
				{
					id: "#minecraft:planks",
					name: "Planks",
					items: ["minecraft:oak_planks", "minecraft:spruce_planks"],
				},
			],
			recipes: [
				{
					machine: "Crafting Table",
					ingredients: [{ tag: "#minecraft:planks", amount: 2 }],
					outputs: [{ item: "minecraft:stick", amount: 4 }],
				},
			],
		});
	});

	it("sorts the Recipes by Machine, Crafting Table and Furnace first, then by their first Output's place among the Items", () => {
		const one = (type: string, from: string, to: string) => ({
			type,
			ingredient: { item: from },
			result: { id: to },
		});
		const crafting = (from: string, to: string) => ({
			type: "minecraft:crafting_shapeless",
			ingredients: [{ item: from }],
			result: { id: to },
		});
		const recipes = {
			"minecraft:a": one(
				"minecraft:stonecutting",
				"minecraft:stone",
				"minecraft:stone_slab",
			),
			"minecraft:b": one(
				"minecraft:smelting",
				"minecraft:cobblestone",
				"minecraft:stone",
			),
			"minecraft:c": one(
				"minecraft:blasting",
				"minecraft:raw_iron",
				"minecraft:iron_ingot",
			),
			"minecraft:d": crafting("minecraft:stone", "minecraft:stone_button"),
			"minecraft:e": crafting("minecraft:iron_block", "minecraft:iron_ingot"),
		};
		const file = made(source(recipes));
		expect(
			file.recipes.map(
				({
					machine,
					outputs,
				}: {
					machine: string;
					outputs: { item: string }[];
				}) => [machine, outputs[0]?.item],
			),
		).toEqual([
			["Crafting Table", "minecraft:iron_ingot"],
			["Crafting Table", "minecraft:stone_button"],
			["Furnace", "minecraft:stone"],
			["Blast Furnace", "minecraft:iron_ingot"],
			["Stonecutter", "minecraft:stone_slab"],
		]);
		const reversed = source(
			Object.fromEntries(Object.entries(recipes).reverse()),
		);
		expect(makePreset(reversed).text).toBe(makePreset(source(recipes)).text);
	});

	describe("Default Recipes", () => {
		const recipes = {
			"minecraft:iron_ingot_from_iron_block": {
				type: "minecraft:crafting_shapeless",
				ingredients: [{ item: "minecraft:iron_block" }],
				result: { count: 9, id: "minecraft:iron_ingot" },
			},
			"minecraft:iron_ingot_from_smelting_raw_iron": {
				type: "minecraft:smelting",
				ingredient: { item: "minecraft:raw_iron" },
				result: { id: "minecraft:iron_ingot" },
			},
			"minecraft:stick": stick,
			"minecraft:stick_from_bamboo_item": {
				type: "minecraft:crafting_shaped",
				key: { "#": { item: "minecraft:bamboo" } },
				pattern: ["#", "#"],
				result: { count: 1, id: "minecraft:stick" },
			},
		};

		it("sets the Recipes the table chooses, and leaves the first that makes an Item", () => {
			const file = made(
				source(
					recipes,
					{ item: planks },
					{
						defaultRecipes: {
							"minecraft:iron_ingot":
								"minecraft:iron_ingot_from_smelting_raw_iron",
						},
					},
				),
			);
			expect(file.items).toContainEqual({
				id: "minecraft:iron_ingot",
				name: "Iron Ingot",
				defaultRecipe: 3,
			});
			expect(file.recipes[3]).toMatchObject({
				machine: "Furnace",
				ingredients: [{ item: "minecraft:raw_iron" }],
			});
			expect(file.items).toContainEqual({
				id: "minecraft:stick",
				name: "Stick",
			});
			expect(file.recipes[1]).toMatchObject({
				ingredients: [{ tag: "#minecraft:planks" }],
			});
		});

		const crafting = (
			ingredients: Record<string, number>,
			result: string,
			count = 1,
		) => ({
			type: "minecraft:crafting_shapeless",
			ingredients: Object.entries(ingredients).flatMap(([item, n]) =>
				Array(n).fill({ item }),
			),
			result: { count, id: result },
		});
		const iron = {
			"minecraft:iron_block": crafting(
				{ "minecraft:iron_ingot": 9 },
				"minecraft:iron_block",
			),
			"minecraft:iron_ingot_from_iron_block": crafting(
				{ "minecraft:iron_block": 1 },
				"minecraft:iron_ingot",
				9,
			),
			"minecraft:iron_ingot_from_nuggets": crafting(
				{ "minecraft:iron_nugget": 9 },
				"minecraft:iron_ingot",
			),
			"minecraft:iron_nugget": crafting(
				{ "minecraft:iron_ingot": 1 },
				"minecraft:iron_nugget",
				9,
			),
			"minecraft:iron_ingot_from_smelting_raw_iron":
				recipes["minecraft:iron_ingot_from_smelting_raw_iron"],
		};

		it("chooses the next Recipe for an Item whose first one takes what it is made of", () => {
			const file = made(source(iron));
			expect(file.recipes[4]).toMatchObject({ machine: "Furnace" });
			expect(file.items).toEqual([
				{ id: "minecraft:iron_block", name: "Iron Block" },
				{ id: "minecraft:iron_ingot", name: "Iron Ingot", defaultRecipe: 4 },
				{ id: "minecraft:iron_nugget", name: "Iron Nugget" },
				{ id: "minecraft:raw_iron", name: "Raw Iron" },
			]);
		});

		it("moves both of two Items made from each other off that loop", () => {
			const bricks = "create:cut_andesite_bricks";
			const slab = "create:cut_andesite_brick_slab";
			const cutting = (count: number, result: string) => ({
				type: "minecraft:stonecutting",
				ingredient: { item: "minecraft:andesite" },
				result: { count, id: result },
			});
			const file = made(
				source(
					{
						"create:crafting/cut_andesite_bricks_from_slabs": crafting(
							{ [slab]: 2 },
							bricks,
						),
						"create:crafting/cut_andesite_brick_slab": crafting(
							{ [bricks]: 3 },
							slab,
							6,
						),
						"create:stonecutting/cut_andesite_bricks": cutting(1, bricks),
						"create:stonecutting/cut_andesite_brick_slab": cutting(2, slab),
					},
					{},
					{ namespaces: ["minecraft", "create"] },
				),
			);
			expect(file.recipes[3]).toMatchObject({
				machine: "Stonecutter",
				outputs: [{ item: bricks }],
			});
			expect(file.items).toContainEqual({
				id: bricks,
				name: "Cut Andesite Bricks",
				defaultRecipe: 3,
			});
			expect(file.items).toContainEqual({
				id: slab,
				name: "Cut Andesite Brick Slab",
				defaultRecipe: 2,
			});
		});

		const tea = {
			"create:emptying/builders_tea": {
				type: "create:emptying",
				ingredients: [{ item: "create:builders_tea" }],
				results: [
					{ id: "minecraft:glass_bottle" },
					{ amount: 250, id: "create:tea" },
				],
			},
			"create:mixing/tea": {
				type: "create:mixing",
				heat_requirement: "heated",
				ingredients: [
					{ type: "neoforge:single", amount: 250, fluid: "minecraft:water" },
				],
				results: [{ amount: 500, id: "create:tea" }],
			},
		};

		it("chooses a Recipe that makes the Item first over one that makes it on the side", () => {
			const file = made(
				source(tea, {}, { namespaces: ["minecraft", "create"] }),
			);
			expect(file.items).toContainEqual({
				id: "create:tea",
				name: "Tea",
				unit: "mB",
				defaultRecipe: 1,
			});
		});

		it("chooses only for the Items the Source lets it", () => {
			const file = made(
				source(
					tea,
					{},
					{
						namespaces: ["minecraft", "create"],
						choosesFor: (id) => id !== "create:tea",
					},
				),
			);
			expect(file.items).toContainEqual({
				id: "create:tea",
				name: "Tea",
				unit: "mB",
			});
		});

		it("stops on a choice whose Recipe isn't there or doesn't make the Item", () => {
			const choosing = (defaultRecipes: Record<string, string>) => () =>
				makePreset(source(recipes, { item: planks }, { defaultRecipes }));
			expect(
				choosing({
					"minecraft:iron_ingot": "minecraft:iron_ingot_from_nuggets",
				}),
			).toThrow("minecraft:iron_ingot_from_nuggets");
			expect(choosing({ "minecraft:iron_ingot": "minecraft:stick" })).toThrow(
				"minecraft:stick",
			);
		});
	});

	it("leaves small words lower case in names, but for the first", () => {
		const conduit = {
			type: "minecraft:crafting_shaped",
			key: {
				"#": { item: "minecraft:nautilus_shell" },
				X: { item: "minecraft:heart_of_the_sea" },
			},
			pattern: ["###", "#X#", "###"],
			result: { count: 1, id: "minecraft:conduit" },
		};
		const file = made(source({ "minecraft:conduit": conduit }));
		expect(file.items.map(({ name }: { name: string }) => name)).toEqual([
			"Conduit",
			"Heart of the Sea",
			"Nautilus Shell",
		]);
	});

	it("gives back the Bucket or Glass Bottle that crafting leaves", () => {
		const recipes = {
			"minecraft:cake": {
				type: "minecraft:crafting_shaped",
				key: {
					A: { item: "minecraft:milk_bucket" },
					B: { item: "minecraft:sugar" },
					C: { item: "minecraft:wheat" },
					E: { item: "minecraft:egg" },
				},
				pattern: ["AAA", "BEB", "CCC"],
				result: { count: 1, id: "minecraft:cake" },
			},
			"minecraft:sugar_from_honey_bottle": {
				type: "minecraft:crafting_shapeless",
				ingredients: [{ item: "minecraft:honey_bottle" }],
				result: { count: 3, id: "minecraft:sugar" },
			},
		};
		const file = made(source(recipes));
		expect(
			file.recipes.map(({ outputs }: { outputs: unknown }) => outputs),
		).toEqual([
			[
				{ item: "minecraft:cake", amount: 1 },
				{ item: "minecraft:bucket", amount: 3 },
			],
			[
				{ item: "minecraft:sugar", amount: 3 },
				{ item: "minecraft:glass_bottle", amount: 1 },
			],
		]);
	});

	it("takes a Tag with one Item as that Item", () => {
		const nugget = {
			type: "minecraft:crafting_shapeless",
			ingredients: [{ tag: "c:ingots/zinc" }],
			result: { count: 9, id: "create:zinc_nugget" },
		};
		const file = made(
			source(
				{ "create:crafting/zinc_nugget": nugget },
				{ item: { "c:ingots/zinc": ["create:zinc_ingot"] } },
			),
		);
		expect(file.tags).toEqual([]);
		expect(file.recipes).toEqual([
			{
				machine: "Crafting Table",
				ingredients: [{ item: "create:zinc_ingot", amount: 1 }],
				outputs: [{ item: "create:zinc_nugget", amount: 9 }],
			},
		]);
	});

	it("names Minecraft's Machines, with cooking, cutting, and smithing Recipes", () => {
		const cooking = (type: string, from: string, to: string) => ({
			type,
			category: "misc",
			cookingtime: 100,
			experience: 0.35,
			ingredient: { item: from },
			result: { id: to },
		});
		const recipes = {
			"minecraft:iron_ingot_from_smelting_raw_iron": cooking(
				"minecraft:smelting",
				"minecraft:raw_iron",
				"minecraft:iron_ingot",
			),
			"minecraft:iron_ingot_from_blasting_raw_iron": cooking(
				"minecraft:blasting",
				"minecraft:raw_iron",
				"minecraft:iron_ingot",
			),
			"minecraft:cooked_beef_from_smoking": cooking(
				"minecraft:smoking",
				"minecraft:beef",
				"minecraft:cooked_beef",
			),
			"minecraft:cooked_beef_from_campfire_cooking": cooking(
				"minecraft:campfire_cooking",
				"minecraft:beef",
				"minecraft:cooked_beef",
			),
			"minecraft:stone_slab_from_stone_stonecutting": {
				type: "minecraft:stonecutting",
				ingredient: { item: "minecraft:stone" },
				result: { count: 2, id: "minecraft:stone_slab" },
			},
			"minecraft:netherite_sword_smithing": {
				type: "minecraft:smithing_transform",
				addition: { tag: "minecraft:netherite_tool_materials" },
				base: { item: "minecraft:diamond_sword" },
				result: { count: 1, id: "minecraft:netherite_sword" },
				template: { item: "minecraft:netherite_upgrade_smithing_template" },
			},
		};
		const tags = {
			item: {
				"minecraft:netherite_tool_materials": ["minecraft:netherite_ingot"],
			},
		};
		const file = made(source(recipes, tags));
		const byMachine = Object.fromEntries(
			file.recipes.map((recipe: { machine: string }) => [
				recipe.machine,
				recipe,
			]),
		);
		const one = (item: string) => [{ item, amount: 1 }];
		expect(byMachine).toEqual({
			Furnace: {
				machine: "Furnace",
				ingredients: one("minecraft:raw_iron"),
				outputs: one("minecraft:iron_ingot"),
			},
			"Blast Furnace": {
				machine: "Blast Furnace",
				ingredients: one("minecraft:raw_iron"),
				outputs: one("minecraft:iron_ingot"),
			},
			Smoker: {
				machine: "Smoker",
				ingredients: one("minecraft:beef"),
				outputs: one("minecraft:cooked_beef"),
			},
			Campfire: {
				machine: "Campfire",
				ingredients: one("minecraft:beef"),
				outputs: one("minecraft:cooked_beef"),
			},
			Stonecutter: {
				machine: "Stonecutter",
				ingredients: one("minecraft:stone"),
				outputs: [{ item: "minecraft:stone_slab", amount: 2 }],
			},
			"Smithing Table": {
				machine: "Smithing Table",
				ingredients: [
					{ item: "minecraft:netherite_upgrade_smithing_template", amount: 1 },
					{ item: "minecraft:diamond_sword", amount: 1 },
					{ item: "minecraft:netherite_ingot", amount: 1 },
				],
				outputs: one("minecraft:netherite_sword"),
			},
		});
	});

	it("names a Create Machine after the Recipe's type and heat, with chances in percent and fluids in mB", () => {
		const recipes = {
			"create:milling/wheat": {
				type: "create:milling",
				ingredients: [{ item: "minecraft:wheat" }],
				processing_time: 150,
				results: [
					{ id: "create:wheat_flour" },
					{ chance: 0.25, count: 2, id: "create:wheat_flour" },
					{ chance: 0.1, id: "minecraft:wheat_seeds" },
				],
			},
			"create:mixing/brass_ingot": {
				type: "create:mixing",
				heat_requirement: "heated",
				ingredients: [
					{ item: "minecraft:copper_ingot" },
					{ item: "create:zinc_ingot" },
				],
				results: [{ count: 2, id: "create:brass_ingot" }],
			},
			"create:mixing/lava_from_cobble": {
				type: "create:mixing",
				heat_requirement: "superheated",
				ingredients: [{ item: "minecraft:cobblestone" }],
				results: [{ amount: 50, id: "minecraft:lava" }],
			},
		};
		const file = made(
			source(recipes, {}, { namespaces: ["minecraft", "create"] }),
		);
		expect(file.recipes).toEqual([
			{
				machine: "Milling",
				ingredients: [{ item: "minecraft:wheat", amount: 1 }],
				outputs: [
					{ item: "create:wheat_flour", amount: 1 },
					{ item: "create:wheat_flour", amount: 2, chance: 25 },
					{ item: "minecraft:wheat_seeds", amount: 1, chance: 10 },
				],
			},
			{
				machine: "Mixing (Heated)",
				ingredients: [
					{ item: "minecraft:copper_ingot", amount: 1 },
					{ item: "create:zinc_ingot", amount: 1 },
				],
				outputs: [{ item: "create:brass_ingot", amount: 2 }],
			},
			{
				machine: "Mixing (Superheated)",
				ingredients: [{ item: "minecraft:cobblestone", amount: 1 }],
				outputs: [{ item: "minecraft:lava", amount: 50 }],
			},
		]);
		expect(file.items).toContainEqual({
			id: "minecraft:lava",
			name: "Lava",
			unit: "mB",
		});
	});

	it("opens up Tags inside Tags, with optional entries only from the game's namespaces", () => {
		const pane = {
			type: "minecraft:crafting_shaped",
			key: { "#": { tag: "c:glass_blocks/colorless" } },
			pattern: ["###", "###"],
			result: { count: 16, id: "create:framed_glass_pane" },
		};
		const glass = {
			"c:glass_blocks/colorless": [
				"minecraft:glass",
				"#create:windows",
				{ id: "quark:dirty_glass", required: false },
				{ id: "#forge:glass", required: false },
			],
			"create:windows": [
				"create:framed_glass",
				{ id: "create:tiled_glass", required: false },
			],
		};
		const file = made(
			source(
				{ "create:crafting/framed_glass_pane": pane },
				{ item: glass },
				{ namespaces: ["minecraft", "create", "c"] },
			),
		);
		expect(file.tags).toEqual([
			{
				id: "#c:glass_blocks/colorless",
				name: "Colorless Glass Blocks",
				items: ["create:framed_glass", "create:tiled_glass", "minecraft:glass"],
			},
		]);
		expect(file.recipes[0].ingredients).toEqual([
			{ tag: "#c:glass_blocks/colorless", amount: 6 },
		]);
	});

	it("puts a held Item that Deploying keeps into the Machine, not the Ingredients", () => {
		const deploying = (
			onto: string,
			held: unknown,
			result: string,
			keep?: boolean,
		) => ({
			type: "create:deploying",
			ingredients: [{ item: onto }, held],
			...(keep === undefined ? {} : { keep_held_item: keep }),
			results: [{ id: result }],
		});
		const recipes = {
			"create:deploying/cogwheel": deploying(
				"create:shaft",
				{ item: "minecraft:oak_planks" },
				"create:cogwheel",
			),
			"create:deploying/stripped_oak_log": deploying(
				"minecraft:oak_log",
				{ tag: "minecraft:axes" },
				"minecraft:stripped_oak_log",
				true,
			),
			"create:deploying/waxed_copper_block": deploying(
				"minecraft:copper_block",
				{ item: "minecraft:honeycomb_block" },
				"minecraft:waxed_copper_block",
				true,
			),
		};
		const axes = {
			"minecraft:axes": ["minecraft:iron_axe", "minecraft:stone_axe"],
		};
		const file = made(
			source(recipes, { item: axes }, { namespaces: ["minecraft", "create"] }),
		);
		expect(file.recipes).toEqual([
			{
				machine: "Deploying",
				ingredients: [
					{ item: "create:shaft", amount: 1 },
					{ item: "minecraft:oak_planks", amount: 1 },
				],
				outputs: [{ item: "create:cogwheel", amount: 1 }],
			},
			{
				machine: "Deploying (Axes)",
				ingredients: [{ item: "minecraft:oak_log", amount: 1 }],
				outputs: [{ item: "minecraft:stripped_oak_log", amount: 1 }],
			},
			{
				machine: "Deploying (Honeycomb Block)",
				ingredients: [{ item: "minecraft:copper_block", amount: 1 }],
				outputs: [{ item: "minecraft:waxed_copper_block", amount: 1 }],
			},
		]);
		expect(file.tags).toEqual([]);
		expect(file.items.map(({ id }: { id: string }) => id)).not.toContain(
			"minecraft:honeycomb_block",
		);
	});

	it("makes one Recipe of a Sequenced Assembly: what each step adds once per loop, and the results' chances as weights", () => {
		const step = (type: string, half: string, added: unknown[]) => ({
			type,
			ingredients: [{ item: half }, ...added],
			results: [{ id: half }],
		});
		const half = "create:incomplete_precision_mechanism";
		const mechanism = {
			type: "create:sequenced_assembly",
			ingredient: { tag: "c:plates/gold" },
			loops: 5,
			results: [
				{ chance: 120.0, id: "create:precision_mechanism" },
				{ chance: 8.0, id: "create:golden_sheet" },
				{ chance: 8.0, id: "create:andesite_alloy" },
				{ chance: 5.0, id: "create:cogwheel" },
				{ chance: 3.0, id: "minecraft:gold_nugget" },
				{ chance: 2.0, id: "create:shaft" },
				{ chance: 2.0, id: "create:crushed_raw_gold" },
				{ id: "minecraft:iron_ingot" },
				{ id: "minecraft:clock" },
			],
			sequence: [
				step("create:deploying", half, [{ item: "create:cogwheel" }]),
				step("create:deploying", half, [{ item: "create:large_cogwheel" }]),
				step("create:deploying", half, [{ tag: "c:nuggets/iron" }]),
			],
			transitional_item: { id: half },
		};
		const sheet = "create:unprocessed_obsidian_sheet";
		const sturdySheet = {
			type: "create:sequenced_assembly",
			ingredient: { tag: "c:dusts/obsidian" },
			results: [{ id: "create:sturdy_sheet" }],
			sequence: [
				step("create:filling", sheet, [
					{ type: "neoforge:single", amount: 500, fluid: "minecraft:lava" },
				]),
				step("create:pressing", sheet, []),
				step("create:pressing", sheet, []),
			],
			transitional_item: { id: sheet },
		};
		const tags = {
			item: {
				"c:plates/gold": ["create:golden_sheet"],
				"c:nuggets/iron": ["minecraft:iron_nugget"],
				"c:dusts/obsidian": ["create:powdered_obsidian"],
			},
		};
		const file = made(
			source(
				{
					"create:sequenced_assembly/precision_mechanism": mechanism,
					"create:sequenced_assembly/sturdy_sheet": sturdySheet,
				},
				tags,
				{ namespaces: ["minecraft", "create", "c"] },
			),
		);
		expect(file.recipes).toEqual([
			{
				machine: "Sequenced Assembly",
				ingredients: [
					{ item: "create:golden_sheet", amount: 1 },
					{ item: "create:cogwheel", amount: 5 },
					{ item: "create:large_cogwheel", amount: 5 },
					{ item: "minecraft:iron_nugget", amount: 5 },
				],
				outputs: [
					{ item: "create:precision_mechanism", amount: 1, chance: 80 },
					{ item: "create:golden_sheet", amount: 1, chance: 5.3333 },
					{ item: "create:andesite_alloy", amount: 1, chance: 5.3333 },
					{ item: "create:cogwheel", amount: 1, chance: 3.3333 },
					{ item: "minecraft:gold_nugget", amount: 1, chance: 2 },
					{ item: "create:shaft", amount: 1, chance: 1.3333 },
					{ item: "create:crushed_raw_gold", amount: 1, chance: 1.3333 },
					{ item: "minecraft:iron_ingot", amount: 1, chance: 0.6667 },
					{ item: "minecraft:clock", amount: 1, chance: 0.6667 },
				],
			},
			{
				machine: "Sequenced Assembly",
				ingredients: [
					{ item: "create:powdered_obsidian", amount: 1 },
					{ item: "minecraft:lava", amount: 500 },
				],
				outputs: [{ item: "create:sturdy_sheet", amount: 1 }],
			},
		]);
		const ids = file.items.map(({ id }: { id: string }) => id);
		expect(ids).not.toContain(half);
		expect(ids).not.toContain(sheet);
	});

	it("takes fluids in mB, and fluid Tags without the flowing fluids", () => {
		const water = {
			type: "neoforge:single",
			amount: 250,
			fluid: "minecraft:water",
		};
		const recipes = {
			"create:mixing/tea": {
				type: "create:mixing",
				ingredients: [
					water,
					{ type: "neoforge:tag", amount: 250, tag: "c:milk" },
					{ tag: "minecraft:leaves" },
				],
				results: [{ amount: 500, id: "create:tea" }],
			},
			"create:mixing/mud_by_mixing": {
				type: "create:mixing",
				ingredients: [
					{ type: "neoforge:block_tag", tag: "minecraft:convertable_to_mud" },
					water,
				],
				results: [{ id: "minecraft:mud" }],
			},
			"create:mixing/punch": {
				type: "create:mixing",
				ingredients: [{ type: "neoforge:tag", amount: 500, tag: "c:juice" }],
				results: [{ amount: 1000, id: "create:punch" }],
			},
			"create:filling/glowstone": {
				type: "create:filling",
				ingredients: [
					{ item: "minecraft:redstone" },
					{
						type: "neoforge:components",
						amount: 25,
						components: {
							"minecraft:potion_contents": { potion: "minecraft:night_vision" },
						},
						fluids: "create:potion",
					},
				],
				results: [{ id: "minecraft:glowstone_dust" }],
			},
		};
		const tags = {
			item: {
				"minecraft:leaves": ["minecraft:oak_leaves", "minecraft:spruce_leaves"],
			},
			block: {
				"minecraft:convertable_to_mud": [
					"minecraft:dirt",
					"minecraft:coarse_dirt",
				],
			},
			fluid: {
				"c:milk": [
					{ id: "minecraft:milk", required: false },
					{ id: "minecraft:flowing_milk", required: false },
					{ id: "#forge:milk", required: false },
				],
				"c:juice": [
					"create:apple_juice",
					"create:flowing_apple_juice",
					"create:berry_juice",
				],
			},
		};
		const from = source(recipes, tags, {
			namespaces: ["minecraft", "create", "c"],
		});
		expect(makePreset(from).leftOut).toEqual({
			fluidComponents: ["create:filling/glowstone"],
		});
		const file = made(from);
		expect(
			file.recipes.map(
				({ ingredients }: { ingredients: unknown }) => ingredients,
			),
		).toEqual([
			[{ tag: "#c:juice", amount: 500 }],
			[
				{ item: "minecraft:water", amount: 250 },
				{ item: "minecraft:milk", amount: 250 },
				{ tag: "#minecraft:leaves", amount: 1 },
			],
			[
				{ tag: "#minecraft:convertable_to_mud", amount: 1 },
				{ item: "minecraft:water", amount: 250 },
			],
		]);
		expect(file.tags).toContainEqual({
			id: "#c:juice",
			name: "Juice",
			unit: "mB",
			items: ["create:apple_juice", "create:berry_juice"],
		});
		for (const fluid of [
			"minecraft:water",
			"minecraft:milk",
			"create:tea",
			"create:punch",
		]) {
			expect(file.items).toContainEqual({
				id: fluid,
				name: expect.any(String),
				unit: "mB",
			});
		}
	});

	it("takes a list of Items, or of Tags, as the Tag the table has for it", () => {
		const recipes = {
			"minecraft:torch": {
				type: "minecraft:crafting_shaped",
				key: {
					"#": { item: "minecraft:stick" },
					X: [{ item: "minecraft:coal" }, { item: "minecraft:charcoal" }],
				},
				pattern: ["X", "#"],
				result: { count: 4, id: "minecraft:torch" },
			},
			"create:crafting/nugget_track": {
				type: "minecraft:crafting_shapeless",
				ingredients: [
					[{ tag: "c:nuggets/iron" }, { tag: "c:nuggets/zinc" }],
					{ item: "minecraft:rail" },
				],
				result: { id: "create:track" },
			},
		};
		const nuggets = {
			"c:nuggets/iron": ["minecraft:iron_nugget"],
			"c:nuggets/zinc": ["create:zinc_nugget"],
		};
		const file = made(
			source(
				recipes,
				{ item: nuggets },
				{ namespaces: ["minecraft", "create", "c"] },
			),
		);
		expect(file.tags).toEqual([
			{
				id: "#iron_or_zinc_nuggets",
				name: "Iron or Zinc Nuggets",
				items: ["create:zinc_nugget", "minecraft:iron_nugget"],
			},
			{
				id: "#minecraft:coals",
				name: "Coals",
				items: ["minecraft:charcoal", "minecraft:coal"],
			},
		]);
		expect(
			file.recipes.map(
				({ ingredients }: { ingredients: unknown }) => ingredients,
			),
		).toEqual([
			[
				{ tag: "#iron_or_zinc_nuggets", amount: 1 },
				{ item: "minecraft:rail", amount: 1 },
			],
			[
				{ tag: "#minecraft:coals", amount: 1 },
				{ item: "minecraft:stick", amount: 1 },
			],
		]);
	});

	it("stops on a list of Items that the table doesn't have", () => {
		const snack = {
			type: "minecraft:crafting_shapeless",
			ingredients: [[{ item: "minecraft:apple" }, { item: "minecraft:bread" }]],
			result: { id: "minecraft:cookie" },
		};
		expect(() => makePreset(source({ "minecraft:snack": snack }))).toThrow(
			"minecraft:apple minecraft:bread",
		);
	});

	it("leaves out Recipes without fixed Items, for other mods, or with a Tag that has no Items, and names them", () => {
		const crushing = (ingredient: unknown, more = {}) => ({
			...more,
			type: "create:crushing",
			ingredients: [ingredient],
			results: [{ chance: 0.25, id: "minecraft:quartz" }],
		});
		const recipes = {
			"minecraft:armor_dye": {
				type: "minecraft:crafting_special_armordye",
				category: "misc",
			},
			"minecraft:bolt_armor_trim": {
				type: "minecraft:smithing_trim",
				addition: { tag: "minecraft:trim_materials" },
				base: { tag: "minecraft:trimmable_armor" },
				template: { item: "minecraft:bolt_armor_trim_smithing_template" },
			},
			"create:crushing/compat/thermal/tin_ore": crushing({
				item: "thermal:tin_ore",
			}),
			"create:crushing/tin_ore": crushing(
				{ item: "thermal:tin_ore" },
				{
					"neoforge:conditions": [
						{ type: "neoforge:mod_loaded", modid: "thermal" },
					],
				},
			),
			"create:crushing/raw_tin": crushing({ tag: "c:raw_materials/tin" }),
			"create:crushing/diorite": crushing(
				{ item: "minecraft:diorite" },
				{
					"neoforge:conditions": [
						{
							type: "neoforge:not",
							value: {
								type: "neoforge:mod_loaded",
								modid: "exnihilosequentia",
							},
						},
					],
				},
			),
		};
		const preset = makePreset(
			source(
				recipes,
				{},
				{ namespaces: ["minecraft", "create", "c", "neoforge"] },
			),
		);
		expect(preset).toMatchObject({
			items: 2,
			tags: 0,
			recipes: 1,
			leftOut: {
				noFixedItems: ["minecraft:armor_dye", "minecraft:bolt_armor_trim"],
				otherMod: [
					"create:crushing/compat/thermal/tin_ore",
					"create:crushing/tin_ore",
				],
				emptyTag: ["create:crushing/raw_tin"],
			},
		});
		expect(JSON.parse(preset.text).recipes).toEqual([
			{
				machine: "Crushing",
				ingredients: [{ item: "minecraft:diorite", amount: 1 }],
				outputs: [{ item: "minecraft:quartz", amount: 1, chance: 25 }],
			},
		]);
	});

	it("leaves out a Recipe that gives back what it takes, and one exactly like another", () => {
		const pipe = (pattern: string[]) => ({
			type: "minecraft:crafting_shaped",
			key: {
				C: { item: "minecraft:copper_ingot" },
				S: { item: "create:copper_sheet" },
			},
			pattern,
			result: { count: 4, id: "create:fluid_pipe" },
		});
		const recipes = {
			"create:crafting/kinetics/fluid_pipe": pipe(["SCS"]),
			"create:crafting/kinetics/fluid_pipe_vertical": pipe(["S", "C", "S"]),
			"create:crafting/appliances/schedule_clear": {
				type: "minecraft:crafting_shapeless",
				ingredients: [{ item: "create:schedule" }],
				result: { count: 1, id: "create:schedule" },
			},
		};
		const preset = makePreset(
			source(recipes, {}, { namespaces: ["minecraft", "create"] }),
		);
		expect(preset).toMatchObject({
			recipes: 1,
			leftOut: {
				itself: ["create:crafting/appliances/schedule_clear"],
				duplicate: ["create:crafting/kinetics/fluid_pipe_vertical"],
			},
		});
		expect(
			JSON.parse(preset.text).items.map(({ id }: { id: string }) => id),
		).toEqual([
			"create:copper_sheet",
			"create:fluid_pipe",
			"minecraft:copper_ingot",
		]);
	});
});
