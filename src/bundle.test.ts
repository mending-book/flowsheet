import { describe, expect, it } from "vitest";
import {
	addDraw,
	addFlowsheet,
	addItem,
	addItemToTag,
	addRecipe,
	addTag,
	addTarget,
	type Bundle,
	carries,
	changeFlowsheet,
	changeItemId,
	changeRateUnit,
	changeTagId,
	connectThroughStream,
	type Draw,
	defaultRecipe,
	deleteFlowsheet,
	deleteItem,
	deleteRecipe,
	deleteTag,
	disconnect,
	displayName,
	emptyBundle,
	emptyFlowsheet,
	expandIngredient,
	expandItem,
	type Flowsheet,
	type FlowsheetSetup,
	fixProcess,
	fixStream,
	gatherIngredient,
	type Item,
	type ItemId,
	type ItemOrTag,
	isBlank,
	isGathered,
	isItemName,
	itemIdProblem,
	itemsToMake,
	makeWithNewRecipe,
	nameAndId,
	outputStream,
	parseFixedAmount,
	type Recipe,
	recipeChoices,
	recipesMaking,
	recipesUsing,
	remakeIngredient,
	removeItemFromTag,
	removeProcess,
	removeTarget,
	removeTargetsOf,
	renameBundle,
	renameFlowsheet,
	renameItem,
	renameTag,
	replaceRecipe,
	replaceTarget,
	searchByNameOrId,
	searchItemsAndTags,
	setDefaultRecipe,
	setOutputStream,
	setTagUnit,
	type Tag,
	tagIdProblem,
	toTagId,
} from "./bundle";
import { Fraction } from "./fraction";
import {
	anyPlanks,
	bundleOf,
	crafting,
	type FlowsheetSketch,
	fills,
	flowsheetOf,
	log,
	makePickaxe,
	makePlanks,
	makeSticks,
	makeSword,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	planksFromOak,
	planksFromSpruce,
	planksTag,
	process,
	separateSticks,
	sprucePlanks,
	stick,
	sticksFromAny,
	sticksFromBoth,
	sword,
	target,
	woodenTools,
	woodworking,
} from "./testing/woodworking";

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

const sawdust = "mekanism:sawdust";
const sapling = "minecraft:oak_sapling";
/** Sawing a Log into 6 Planks and 1 Sawdust. */
const sawing = crafting(
	[[log, 1]],
	[
		[planks, 6],
		[sawdust, 1],
	],
);
/** A tree farm, which grows a Sapling into 4 Logs and 2 Saplings. */
const treeFarm = crafting(
	[[sapling, 1]],
	[
		[log, 4],
		[sapling, 2],
	],
);

/** A Bundle of the wooden tools whose one Flowsheet is the one `sketch` describes. */
function bundleOfTools(sketch: FlowsheetSketch): Bundle {
	return bundleOf(woodworking, sketch);
}

const crushedZinc = "create:crushed_raw_zinc";
const zincIngot = "create:zinc_ingot";
const zincNugget = "create:zinc_nugget";
const ironNugget = "minecraft:iron_nugget";
const ironIngot = "minecraft:iron_ingot";

function recipe(
	machine: string,
	ingredients: [ItemId, number][],
	outputs: [ItemId, number][],
): Recipe {
	return {
		machine,
		ingredients: ingredients.map(([item, amount]) => ({ item, amount })),
		outputs: outputs.map(([item, amount]) => ({ item, amount })),
	};
}

/**
 * Two ways each to make Zinc Ingots, Zinc Nuggets, and Iron Nuggets, and an
 * empty Flowsheet to make them in.
 */
const zinc: Bundle = [
	recipe("Furnace", [[crushedZinc, 1]], [[zincIngot, 1]]),
	recipe("Crafting Table", [[zincNugget, 9]], [[zincIngot, 1]]),
	recipe(
		"Washing",
		[[crushedZinc, 1]],
		[
			[zincNugget, 9],
			[ironNugget, 1],
		],
	),
	recipe("Crafting Table", [[zincIngot, 1]], [[zincNugget, 9]]),
	recipe("Crafting Table", [[ironIngot, 1]], [[ironNugget, 9]]),
].reduce(addRecipe, { ...emptyBundle, flowsheets: [emptyFlowsheet] });
const [smelt, packNuggets, wash, unpackIngot, unpackIronIngot] = [
	0, 1, 2, 3, 4,
];

/** The Flowsheet each test expands Items in. */
const flowsheet = 0;

/**
 * `bundle` with `item` expanded into Stream 1 of it, in the Flowsheet, with the
 * Recipe at index `recipe`. Its Ingredients draw from their Items' first Streams.
 */
function expand(bundle: Bundle, item: ItemId, recipe: number): Bundle {
	return expandItem(bundle, flowsheet, { item, stream: 1 }, recipe, {});
}

const copper = "minecraft:copper_ingot";
const brass = "create:brass_ingot";
const andesite = "create:andesite_alloy";

const recipes: Recipe[] = [
	{
		machine: "Mixing (Heated)",
		ingredients: [
			{ item: copper, amount: 1 },
			{ item: zincIngot, amount: 1 },
		],
		outputs: [{ item: brass, amount: 2 }],
	},
	{
		machine: "Crushing",
		ingredients: [{ item: andesite, amount: 1 }],
		outputs: [{ item: zincIngot, amount: 1 }],
	},
	{
		machine: "Furnace",
		ingredients: [{ item: crushedZinc, amount: 1 }],
		outputs: [{ item: zincIngot, amount: 1 }],
	},
];
const [mixBrass, crushZinc, smeltZinc] = [0, 1, 2];

const brassLine = flowsheetOf({
	targets: [target([brass, 1], 64)],
	processes: [
		fills(
			mixBrass,
			[brass, 1],
			[
				[copper, 1],
				[zincIngot, 1],
			],
		),
		fills(crushZinc, [zincIngot, 1], [[andesite, 1]]),
	],
});

const zincLine = flowsheetOf({
	targets: [target([zincIngot, 1], 16)],
	processes: [fills(crushZinc, [zincIngot, 1], [[andesite, 1]])],
});

/** A Bundle of `recipes` with `flowsheets`. */
function bundleWith(...flowsheets: Flowsheet[]): Bundle {
	return { ...recipes.reduce(addRecipe, emptyBundle), flowsheets };
}

describe("an Item listed for choosing", () => {
	it("shows its display name and its ID, so Items of the same name differ", () => {
		const copperIngots = [
			{ id: "minecraft:copper_ingot", name: "Copper Ingot", unit: "pieces" },
			{ id: "thermal:copper_ingot", name: "Copper Ingot", unit: "pieces" },
		] as const;

		expect(copperIngots.map(nameAndId)).toEqual([
			"Copper Ingot (minecraft:copper_ingot)",
			"Copper Ingot (thermal:copper_ingot)",
		]);
	});

	it("shows only its ID when it has no display name", () => {
		expect(nameAndId({ id: "raw_iron", name: " ", unit: "pieces" })).toBe(
			"raw_iron",
		);
	});
});

describe("searching Items", () => {
	const items: Item[] = [
		{ id: log, name: "Oak Log", unit: "pieces" },
		{ id: planks, name: "Oak Planks", unit: "pieces" },
		{ id: "raw_iron", name: "", unit: "pieces" },
	];
	const found = (search: string) =>
		searchByNameOrId(items, search).map(({ id }) => id);

	it("finds the Items whose name or ID has the search in it, ignoring case", () => {
		expect(found("plank")).toEqual([planks]);
		expect(found("oak_planks")).toEqual([planks]);
		expect(found("OAK")).toEqual([log, planks]);
		expect(found("RAW_")).toEqual(["raw_iron"]);
	});

	it("finds every Item while the search is empty", () => {
		expect(found(" ")).toEqual([log, planks, "raw_iron"]);
	});

	it("lists first the Items whose name or ID is the search", () => {
		expect(found("minecraft:oak_planks")).toEqual([planks]);
		expect(found("oak log")).toEqual([log]);
	});
});

describe("searching Items and Tags", () => {
	const logsTag: Tag = {
		id: "#minecraft:oak_logs",
		name: "Oak Logs",
		unit: "pieces",
		items: [log],
	};
	const bundle: Bundle = {
		...emptyBundle,
		items: [
			{
				id: "minecraft:stripped_oak_log",
				name: "Stripped Oak Log",
				unit: "pieces",
			},
			{ id: log, name: "Oak Log", unit: "pieces" },
			{ id: planks, name: "Oak Planks", unit: "pieces" },
		],
		tags: [planksTag, logsTag],
	};
	/** What `search` finds, each as its ID. */
	const found = (search: string) =>
		searchItemsAndTags(bundle, search).map((each) =>
			"tag" in each ? each.tag.id : each.item.id,
		);

	it("finds both by name or ID, first the Items and then the Tags", () => {
		expect(found("planks")).toEqual([planks, planksTag.id]);
		expect(found("MINECRAFT:OAK_LOG")).toEqual([log, logsTag.id]);
		expect(found("#minecraft")).toEqual([planksTag.id, logsTag.id]);
	});

	it("finds every Item and then every Tag while the search is empty", () => {
		expect(found(" ")).toEqual([
			"minecraft:stripped_oak_log",
			log,
			planks,
			planksTag.id,
			logsTag.id,
		]);
	});

	it("lists first the Item whose name is the search, but a Tag whose name is the search after the Items", () => {
		expect(found("oak log")).toEqual([
			log,
			"minecraft:stripped_oak_log",
			logsTag.id,
		]);
		expect(found("Planks")).toEqual([planks, planksTag.id]);
	});
});

describe("an Item the player adds", () => {
	it("gets an ID made from its name when the player types none", () => {
		const added = addItem(emptyBundle, { name: "Raw Iron", unit: "pieces" });

		expect(added.items).toEqual([
			{ id: "raw_iron", name: "Raw Iron", unit: "pieces" },
		]);
	});

	it("gets a numbered ID when an Item has the one made from its name", () => {
		const added = [1, 2, 3].reduce(
			(bundle) => addItem(bundle, { name: "Raw Iron", unit: "pieces" }),
			emptyBundle,
		);

		expect(added.items.map(({ id }) => id)).toEqual([
			"raw_iron",
			"raw_iron_2",
			"raw_iron_3",
		]);
	});

	it("keeps the ID the player types", () => {
		const added = addItem(emptyBundle, {
			id: "minecraft:raw_iron",
			name: "Raw Iron",
			unit: "pieces",
		});

		expect(added.items).toEqual([
			{ id: "minecraft:raw_iron", name: "Raw Iron", unit: "pieces" },
		]);
	});

	it("isn't added with another Item's ID", () => {
		const bundle = addItem(emptyBundle, { name: "Raw Iron", unit: "pieces" });

		expect(
			addItem(bundle, { id: "raw_iron", name: "Iron Ore", unit: "pieces" }),
		).toBe(bundle);
	});

	it("isn't added without a name, even with an ID", () => {
		expect(isItemName(" ")).toBe(false);
		expect(
			addItem(emptyBundle, { id: "raw_iron", name: " ", unit: "pieces" }),
		).toBe(emptyBundle);
	});
});

describe("an Item's name the player changes", () => {
	const bundle = addItem(emptyBundle, { name: "Raw Iron", unit: "pieces" });

	it("can be any name, even another Item's", () => {
		const renamed = renameItem(
			addItem(bundle, { name: "Iron Ore", unit: "pieces" }),
			"iron_ore",
			"Raw Iron",
		);

		expect(renamed.items.map(({ name }) => name)).toEqual([
			"Raw Iron",
			"Raw Iron",
		]);
	});

	it("isn't applied when the new name is empty", () => {
		expect(renameItem(bundle, "raw_iron", " ")).toBe(bundle);
	});
});

/**
 * The wooden pickaxe, with `id` as the ID of its Planks: Recipes that make and
 * use them, the second as their Default Recipe, a Flowsheet with a Target of
 * them and a fixed Stream of them, and one in rate mode with a Process fixed
 * by the Planks it makes.
 */
function pickaxeWithPlanks(id: ItemId): Bundle {
	const recipes = [
		crafting([[log, 1]], [[id, 4]]),
		crafting(
			[[log, 1]],
			[
				[id, 6],
				[sawdust, 1],
			],
		),
		crafting([[id, 2]], [[stick, 4]]),
		crafting(
			[
				[id, 3],
				[stick, 2],
			],
			[[pickaxe, 1]],
		),
	];
	const [craftPlanks, sawPlanks, craftSticks, craftPickaxe] = [0, 1, 2, 3];
	const bundle = renameItem(
		setDefaultRecipe(recipes.reduce(addRecipe, emptyBundle), id, sawPlanks),
		id,
		"Oak Planks",
	);
	const total = fixStream(
		flowsheetOf({
			targets: [target([pickaxe, 1], 1), target([id, 2], 8)],
			processes: [
				fills(
					craftPickaxe,
					[pickaxe, 1],
					[
						[id, 1],
						[stick, 1],
					],
				),
				fills(craftSticks, [stick, 1], [[id, 1]]),
				fills(craftPlanks, [id, 1], [[log, 1]]),
				fills(sawPlanks, [id, 2], [[log, 1]]),
			],
		}),
		{ item: id, stream: 1 },
		Fraction.of(12),
	);
	const rate = fixProcess(
		flowsheetOf({
			mode: "rate",
			targets: [target([id, 1], 30)],
			processes: [fills(sawPlanks, [id, 1], [[log, 1]])],
		}),
		0,
		{ output: id, rate: Fraction.of(30) },
		bundle.recipes,
	);
	return { ...bundle, flowsheets: [total, rate] };
}

describe("an Item's ID the player changes", () => {
	it("changes everywhere the Bundle refers to the Item", () => {
		const changed = changeItemId(pickaxeWithPlanks(planks), planks, "planks");

		expect(changed).toEqual(pickaxeWithPlanks("planks"));
	});

	it("isn't applied when another Item has the new ID, and says why", () => {
		const bundle = pickaxeWithPlanks(planks);

		expect(itemIdProblem(bundle.items, stick, planks)).toBe("taken");
		expect(changeItemId(bundle, planks, stick)).toBe(bundle);
	});

	it("isn't applied when the new ID is empty, and says why", () => {
		const bundle = pickaxeWithPlanks(planks);

		expect(itemIdProblem(bundle.items, " ", planks)).toBe("empty");
		expect(changeItemId(bundle, planks, " ")).toBe(bundle);
	});

	it("can be the ID the Item has already", () => {
		const bundle = pickaxeWithPlanks(planks);

		expect(itemIdProblem(bundle.items, planks, planks)).toBeNull();
		expect(changeItemId(bundle, planks, planks)).toBe(bundle);
	});
});

describe("Default Recipe", () => {
	it("is the first Recipe that makes the Item, until the player chooses one", () => {
		expect(defaultRecipe(zinc, zincIngot)).toBe(smelt);
		expect(defaultRecipe(zinc, zincNugget)).toBe(wash);
	});

	it("is missing for an Item no Recipe makes", () => {
		expect(defaultRecipe(zinc, crushedZinc)).toBeUndefined();
	});

	it("is the Recipe the player picked when expanding the Item", () => {
		const expanded = expand(zinc, zincIngot, packNuggets);

		expect(expanded.flowsheets[flowsheet]?.processes).toEqual([
			{ recipe: packNuggets },
		]);
		expect(defaultRecipe(expanded, zincIngot)).toBe(packNuggets);
	});

	it("is the Recipe the player chose most recently, in a Flowsheet or as default", () => {
		const pickedThenSet = setDefaultRecipe(
			expand(zinc, zincIngot, packNuggets),
			zincIngot,
			smelt,
		);
		const setThenPicked = expand(
			setDefaultRecipe(zinc, zincIngot, packNuggets),
			zincIngot,
			smelt,
		);

		expect(defaultRecipe(pickedThenSet, zincIngot)).toBe(smelt);
		expect(defaultRecipe(setThenPicked, zincIngot)).toBe(smelt);
	});

	it("can be a Recipe with several Outputs, for each Output Item separately", () => {
		const unpacked = setDefaultRecipe(
			setDefaultRecipe(zinc, zincNugget, unpackIngot),
			ironNugget,
			unpackIronIngot,
		);
		const washed = setDefaultRecipe(unpacked, zincNugget, wash);

		expect(defaultRecipe(washed, zincNugget)).toBe(wash);
		expect(defaultRecipe(washed, ironNugget)).toBe(unpackIronIngot);
	});

	it("is picked for the Item made, not for the Recipe's other Outputs", () => {
		const unpacked = setDefaultRecipe(zinc, ironNugget, unpackIronIngot);
		const expanded = expand(unpacked, zincNugget, wash);

		expect(defaultRecipe(expanded, zincNugget)).toBe(wash);
		expect(defaultRecipe(expanded, ironNugget)).toBe(unpackIronIngot);
	});

	it("can't be a Recipe that doesn't make the Item", () => {
		expect(setDefaultRecipe(zinc, zincIngot, wash)).toEqual(zinc);
	});

	it("goes back to the first Recipe that makes the Item when it is deleted", () => {
		const chosen = setDefaultRecipe(zinc, zincIngot, packNuggets);

		expect(defaultRecipe(deleteRecipe(chosen, packNuggets), zincIngot)).toBe(
			smelt,
		);
	});

	it("stays the same Recipe when a Recipe before it is deleted", () => {
		const chosen = setDefaultRecipe(zinc, zincNugget, unpackIngot);
		const deleted = deleteRecipe(chosen, smelt);

		// Every Recipe after Smelting moves up one place.
		expect(deleted.recipes[unpackIngot - 1]).toEqual(zinc.recipes[unpackIngot]);
		expect(defaultRecipe(deleted, zincNugget)).toBe(unpackIngot - 1);
	});

	it("goes back to the first Recipe that makes the Item when it is edited to no longer make it", () => {
		const chosen = setDefaultRecipe(zinc, zincNugget, unpackIngot);
		const edited = replaceRecipe(
			chosen,
			unpackIngot,
			recipe("Crafting Table", [[ironIngot, 1]], [[ironNugget, 9]]),
		);

		expect(defaultRecipe(edited, zincNugget)).toBe(wash);
	});
});

describe("the Recipes to make an Item with", () => {
	const sawmill = {
		...crafting([[log, 1]], [[planks, 6]]),
		machine: "Sawmill",
	};
	const twoWays = [...woodworking, sawmill].reduce(addRecipe, emptyBundle);

	it("are the Recipes that make it, its Default Recipe first and then the others in order", () => {
		expect(recipeChoices(twoWays, planks)).toEqual([makePlanks, 4]);
		expect(recipeChoices(setDefaultRecipe(twoWays, planks, 4), planks)).toEqual(
			[4, makePlanks],
		);
	});

	it("are none for an Item no Recipe makes", () => {
		expect(recipeChoices(twoWays, log)).toEqual([]);
	});
});

describe("the Recipes that make and use an Item", () => {
	const wooden = woodworking.reduce(addRecipe, emptyBundle);

	it("are those that make it, in Made by, and those that use it, in Used in", () => {
		expect(recipesMaking(wooden, planks)).toEqual([makePlanks]);
		expect(recipesUsing(wooden, planks)).toEqual([
			makeSticks,
			makePickaxe,
			makeSword,
		]);
		expect(recipesUsing(wooden, sword)).toEqual([]);
	});

	it("list a Recipe once, however many times it uses the Item", () => {
		const twice = addRecipe(
			emptyBundle,
			crafting(
				[
					[planks, 1],
					[planks, 2],
				],
				[[stick, 4]],
			),
		);

		expect(recipesUsing(twice, planks)).toEqual([0]);
	});

	it("are in Used in first those that use the Item itself, then those that use it through a Tag, each once", () => {
		const boardsTag: Tag = { ...planksTag, id: "#c:boards", name: "Boards" };
		const logsTag: Tag = { ...planksTag, id: "#minecraft:logs", items: [log] };
		const using = (ingredients: Recipe["ingredients"]): Recipe => ({
			machine: "Crafting Table",
			ingredients,
			outputs: [{ item: stick, amount: 4 }],
		});
		const bundle = [
			using([{ tag: planksTag.id, amount: 2 }]),
			using([{ item: planks, amount: 2 }]),
			using([{ tag: logsTag.id, amount: 1 }]),
			using([
				{ tag: planksTag.id, amount: 1 },
				{ item: planks, amount: 1 },
			]),
			using([
				{ tag: planksTag.id, amount: 1 },
				{ tag: boardsTag.id, amount: 1 },
			]),
			using([{ tag: boardsTag.id, amount: 2 }]),
		].reduce(addRecipe, {
			...emptyBundle,
			tags: [planksTag, boardsTag, logsTag],
		});

		expect(recipesUsing(bundle, planks)).toEqual([1, 3, 0, 4, 5]);
		expect(recipesUsing(bundle, sprucePlanks)).toEqual([0, 3, 4, 5]);
		expect(recipesUsing(bundle, log)).toEqual([2]);
	});

	it("keep the first that makes it as its Default Recipe until another is set as default", () => {
		const sawmill = {
			...crafting([[log, 1]], [[planks, 6]]),
			machine: "Sawmill",
		};
		const withSawmill = addRecipe(wooden, sawmill);
		const sawmillAt = woodworking.length;

		expect(recipesMaking(withSawmill, planks)).toEqual([makePlanks, sawmillAt]);
		expect(defaultRecipe(withSawmill, planks)).toBe(makePlanks);
		expect(
			defaultRecipe(setDefaultRecipe(withSawmill, planks, sawmillAt), planks),
		).toBe(sawmillAt);
	});
});

describe("a Bundle's name", () => {
	it("is empty while the player hasn't named it", () => {
		expect(emptyBundle.name).toBe("");
	});

	it("is what the player names it, without the spaces around it, and the rest of the Bundle stays as it was", () => {
		const bundle = bundleWith(brassLine, zincLine);
		expect(renameBundle(bundle, "  Wooden tools ")).toEqual({
			...bundle,
			name: "Wooden tools",
		});
	});

	it("is empty again when the player renames it to nothing but spaces, which leaves it unnamed", () => {
		const named = renameBundle(emptyBundle, "황동 공장");
		expect(renameBundle(named, "   ")).toEqual(emptyBundle);
	});
});

describe("a Bundle's Flowsheets", () => {
	it("gain a Flowsheet after the others, with the name, mode, and rate unit it is set up with, and the others keep their own Targets and Processes", () => {
		const added = addFlowsheet(bundleWith(brassLine, zincLine), {
			name: "Iron",
			mode: "rate",
			rateUnit: "hour",
			targets: [],
		});

		expect(added.flowsheets).toEqual([
			brassLine,
			zincLine,
			{ ...emptyFlowsheet, name: "Iron", mode: "rate", rateUnit: "hour" },
		]);
	});

	it("gain a Flowsheet whose Targets are each a new Stream of its Item, even two of one Item", () => {
		const tools = woodworking.reduce(addRecipe, emptyBundle);
		const added = addFlowsheet(tools, {
			name: "",
			mode: "total",
			rateUnit: "minute",
			targets: [
				{ item: pickaxe, amount: Fraction.of(1) },
				{ item: stick, amount: Fraction.of(4) },
				{ item: stick, amount: Fraction.of(2) },
			],
		});

		expect(added.flowsheets).toEqual([
			{
				...emptyFlowsheet,
				targets: [
					target([pickaxe, 1], 1),
					target([stick, 1], 4),
					target([stick, 2], 2),
				],
				streams: [
					{ item: pickaxe, stream: 1 },
					{ item: stick, stream: 1 },
					{ item: stick, stream: 2 },
				],
			},
		]);
	});

	it("gain a Flowsheet with the new Items its Targets name, after the Bundle's Items", () => {
		const tools = woodworking.reduce(addRecipe, emptyBundle);
		const brassIngot: Item = {
			id: "brass_ingot",
			name: "Brass Ingot",
			unit: "pieces",
		};
		const added = addFlowsheet(
			tools,
			{
				name: "",
				mode: "total",
				rateUnit: "minute",
				targets: [{ item: "brass_ingot", amount: Fraction.of(3) }],
			},
			[brassIngot],
		);

		expect(added.items).toEqual([...tools.items, brassIngot]);
		expect(added.flowsheets.map(({ targets }) => targets)).toEqual([
			[target(["brass_ingot", 1], 3)],
		]);
	});

	it("of a Bundle that has none stay none: changing or renaming the first changes nothing, and adding one makes one", () => {
		const total: FlowsheetSetup = {
			name: "",
			mode: "total",
			rateUnit: "minute",
			targets: [],
		};

		expect(
			changeFlowsheet(emptyBundle, 0, (flowsheet) => ({
				...flowsheet,
				mode: "rate",
			})),
		).toEqual(emptyBundle);
		expect(renameFlowsheet(emptyBundle, 0, "철 공장")).toEqual(emptyBundle);
		expect(addFlowsheet(emptyBundle, total).flowsheets).toEqual([
			emptyFlowsheet,
		]);
	});

	it("lose a deleted Flowsheet, and the others stay as they were", () => {
		const bundle = bundleWith(brassLine, zincLine, emptyFlowsheet);
		expect(deleteFlowsheet(bundle, 1).flowsheets).toEqual([
			brassLine,
			emptyFlowsheet,
		]);
	});

	it("are none once the only one is deleted", () => {
		expect(deleteFlowsheet(bundleWith(brassLine), 0).flowsheets).toEqual([]);
	});

	it("keep the name the player gives one", () => {
		const bundle = bundleWith(brassLine, zincLine);
		expect(renameFlowsheet(bundle, 1, "아연 라인").flowsheets).toEqual([
			brassLine,
			{ ...zincLine, name: "아연 라인" },
		]);
	});
});

describe("a Flowsheet's mode", () => {
	it("is the one chosen when the Flowsheet is added, the first one too, and stays when its rate unit changes", () => {
		const rate = addFlowsheet(emptyBundle, {
			name: "",
			mode: "rate",
			rateUnit: "minute",
			targets: [],
		});
		const perHour = changeFlowsheet(rate, 0, (flowsheet) =>
			changeRateUnit(flowsheet, "hour"),
		);

		expect(perHour.flowsheets).toEqual([
			{ ...emptyFlowsheet, mode: "rate", rateUnit: "hour" },
		]);
	});
});

describe("a Fixed amount the player types", () => {
	it("is a whole number, 0 or above, where it must be whole", () => {
		expect(parseFixedAmount("12", true)).toEqual(Fraction.of(12));
		expect(parseFixedAmount(" 0 ", true)).toEqual(Fraction.zero);
		for (const text of ["2.5", "-1", "", "a"]) {
			expect(parseFixedAmount(text, true)).toBeNull();
		}
	});

	it("is a decimal, 0 or above, where it can be a rate", () => {
		expect(parseFixedAmount("2.5", false)).toEqual(decimal("2.5"));
		expect(parseFixedAmount("0", false)).toEqual(Fraction.zero);
		for (const text of ["-1", "", "1/2"]) {
			expect(parseFixedAmount(text, false)).toBeNull();
		}
	});
});

describe("a Recipe", () => {
	it("is deleted with its Processes, and the Processes that only fed them", () => {
		const deleted = deleteRecipe(bundleWith(brassLine), mixBrass);

		expect(deleted.flowsheets).toEqual([
			flowsheetOf({ targets: [target([brass, 1], 64)] }),
		]);
	});

	it("is deleted with its Processes in every Flowsheet, while the Processes they fed stay", () => {
		const deleted = deleteRecipe(
			bundleWith(brassLine, emptyFlowsheet, zincLine),
			crushZinc,
		);

		expect(deleted.recipes.map((recipe) => recipe.machine)).toEqual([
			"Mixing (Heated)",
			"Furnace",
		]);
		expect(deleted.flowsheets).toEqual([
			flowsheetOf({
				targets: [target([brass, 1], 64)],
				processes: [
					fills(
						mixBrass,
						[brass, 1],
						[
							[copper, 1],
							[zincIngot, 1],
						],
					),
				],
			}),
			emptyFlowsheet,
			flowsheetOf({ targets: [target([zincIngot, 1], 16)] }),
		]);
	});

	it("is deleted as when the player removes its Processes, so a Process no Target needed before goes too", () => {
		// The sword was a Target too, and the player removed it.
		const bundle = bundleOfTools({
			...woodenTools,
			targets: [target([pickaxe, 1], 1)],
		});
		const removed = changeFlowsheet(bundle, 0, (flowsheet) =>
			removeProcess(flowsheet, 0),
		);

		const deleted = deleteRecipe(bundle, makePickaxe);

		expect(deleted.flowsheets).toEqual([
			flowsheetOf({ targets: [target([pickaxe, 1], 1)] }),
		]);
		expect(deleted.flowsheets).toEqual(removed.flowsheets);
	});

	it("leaves the Flowsheets that don't use it as they were, each Process keeping its own Recipe", () => {
		const smeltedZincLine = flowsheetOf({
			name: "제련",
			targets: [target([zincIngot, 1], 8)],
			processes: [fills(smeltZinc, [zincIngot, 1], [[crushedZinc, 1]])],
		});
		const deleted = deleteRecipe(
			bundleWith(zincLine, smeltedZincLine),
			mixBrass,
		);
		expect(deleted.recipes.map((recipe) => recipe.machine)).toEqual([
			"Crushing",
			"Furnace",
		]);
		expect(deleted.flowsheets).toEqual([
			{ ...zincLine, processes: [{ recipe: 0 }] },
			{ ...smeltedZincLine, processes: [{ recipe: 1 }] },
		]);
	});
});

describe("making an Input with a Recipe", () => {
	/** A Bundle of the wooden tools whose Flowsheet takes 1 pickaxe from Wooden Pickaxe 1. */
	const pickaxeTarget = bundleOfTools({ targets: [target([pickaxe, 1], 1)] });

	it("adds a Process that puts its Output into the Input's Stream, and gathers each Ingredient whose Item has no Stream", () => {
		const made = expandItem(
			pickaxeTarget,
			0,
			{ item: pickaxe, stream: 1 },
			makePickaxe,
			{},
		);

		expect(made.flowsheets[0]).toMatchObject({
			streams: [{ item: pickaxe, stream: 1 }],
			processes: [{ recipe: makePickaxe }],
			draws: [],
			puts: [{ process: 0, item: pickaxe, stream: 1 }],
		});
	});

	it("draws an Ingredient from its Item's first Stream, or from the Stream the player picks", () => {
		/** The Streams the new Process's Ingredients draw from, after making Oak Planks 1 in `bundle`. */
		const drawn = (bundle: Bundle, draws: Record<ItemId, number>) =>
			expandItem(
				bundle,
				0,
				{ item: planks, stream: 1 },
				makePlanks,
				draws,
			).flowsheets[0]?.draws.filter(({ process }) => process === 4);
		const logs = bundleOfTools({
			...separateSticks,
			targets: [...(separateSticks.targets ?? []), target([log, 2], 1)],
		});

		expect(drawn(logs, {})).toEqual([{ process: 4, item: log, stream: 2 }]);
		expect(drawn(logs, { [log]: 3 })).toEqual([
			{ process: 4, item: log, stream: 3 },
		]);
		expect(drawn(bundleOfTools(separateSticks), { [log]: 1 })).toEqual([
			{ process: 4, item: log, stream: 1 },
		]);
	});

	it("leaves every other Output in no Stream, even one whose Item has a Stream", () => {
		const made = expandItem(
			bundleOf([sawing], {
				targets: [target([sawdust, 1], 1), target([planks, 1], 6)],
			}),
			0,
			{ item: planks, stream: 1 },
			0,
			{},
		);

		expect(made.flowsheets[0]).toMatchObject({
			streams: [
				{ item: sawdust, stream: 1 },
				{ item: planks, stream: 1 },
			],
			puts: [{ process: 0, item: planks, stream: 1 }],
		});
	});

	it("gathers the Ingredient of a Recipe that makes its own Ingredient, or draws it from its Item's first Stream, and leaves that Output in no Stream", () => {
		const made = expandItem(
			bundleOf([treeFarm], { targets: [target([log, 1], 9)] }),
			0,
			{ item: log, stream: 1 },
			0,
			{},
		);
		const replanting = expandItem(
			bundleOf([treeFarm], {
				targets: [target([log, 1], 9), target([sapling, 1], 1)],
			}),
			0,
			{ item: log, stream: 1 },
			0,
			{},
		);

		expect(made.flowsheets[0]).toMatchObject({
			draws: [],
			puts: [{ process: 0, item: log, stream: 1 }],
		});
		expect(replanting.flowsheets[0]).toMatchObject({
			draws: [{ process: 0, item: sapling, stream: 1 }],
			puts: [{ process: 0, item: log, stream: 1 }],
		});
	});

	it("makes a gathered Ingredient into a new Stream only it draws from, which the new Process's own Ingredient of that Item doesn't draw from, leaving its other Outputs in no Stream", () => {
		const farm = expandItem(
			bundleOf([treeFarm], { targets: [target([log, 1], 9)] }),
			0,
			{ item: log, stream: 1 },
			0,
			{},
		);
		const saplings = { process: 0, item: sapling };

		const made = expandIngredient(farm, 0, saplings, 0, {});

		expect(made.flowsheets[0]).toMatchObject({
			streams: [
				{ item: log, stream: 1 },
				{ item: sapling, stream: 1 },
			],
			draws: [{ process: 0, item: sapling, stream: 1 }],
			puts: [
				{ process: 0, item: log, stream: 1 },
				{ process: 1, item: sapling, stream: 1 },
			],
		});
		// It is no longer gathered, so it can't be made again.
		expect(expandIngredient(made, 0, saplings, 0, {})).toBe(made);
	});

	it("makes a gathered Ingredient only with a Recipe that makes its Item, and makes that the Item's Default Recipe", () => {
		const twoWays = bundleOf(
			[...woodworking, crafting([[log, 1]], [[stick, 16]])],
			{
				targets: [target([pickaxe, 1], 1)],
				processes: [fills(makePickaxe, [pickaxe, 1], [])],
			},
		);
		const sticks = { process: 0, item: stick };

		expect(expandIngredient(twoWays, 0, sticks, makePlanks, {})).toBe(twoWays);
		expect(
			defaultRecipe(expandIngredient(twoWays, 0, sticks, 4, {}), stick),
		).toBe(4);
	});

	it("adds another Process to a Stream that a Process already puts into", () => {
		const twice = expandItem(
			expandItem(
				pickaxeTarget,
				0,
				{ item: pickaxe, stream: 1 },
				makePickaxe,
				{},
			),
			0,
			{ item: pickaxe, stream: 1 },
			makePickaxe,
			{},
		);

		expect(twice.flowsheets[0]?.puts).toEqual([
			{ process: 0, item: pickaxe, stream: 1 },
			{ process: 1, item: pickaxe, stream: 1 },
		]);
	});
});

describe("the Stream an Output goes into", () => {
	const sawn = bundleOf([sawing], {
		targets: [target([planks, 1], 6), target([sawdust, 1], 1)],
		processes: [fills(0, [planks, 1], [[log, 1]])],
	});
	const chosen = (stream: number) =>
		changeFlowsheet(sawn, 0, (flowsheet) =>
			setOutputStream(flowsheet, 0, { item: sawdust, stream }),
		).flowsheets[0];

	it("starts as no Stream, and is the Stream of its Item the player sends the Output into", () => {
		expect(
			outputStream(sawn.flowsheets[0] ?? emptyFlowsheet, 0, sawdust),
		).toBeUndefined();
		expect(chosen(1)).toMatchObject({
			streams: [
				{ item: planks, stream: 1 },
				{ item: sawdust, stream: 1 },
				{ item: log, stream: 1 },
			],
			puts: [
				{ process: 0, item: planks, stream: 1 },
				{ process: 0, item: sawdust, stream: 1 },
			],
		});
	});

	it("can be a new Stream", () => {
		expect(chosen(3)?.streams).toContainEqual({ item: sawdust, stream: 3 });
		expect(chosen(3)?.puts).toContainEqual({
			process: 0,
			item: sawdust,
			stream: 3,
		});
	});
});

describe("connecting an Output straight to an Ingredient", () => {
	it("makes the Ingredient draw from the Stream the Output goes into too, after the Streams it drew from", () => {
		const flowsheet = flowsheetOf(separateSticks);

		expect(
			connectThroughStream(
				flowsheet,
				{ process: 2, item: stick },
				{ process: 1, item: stick },
			),
		).toEqual({
			...flowsheet,
			draws: [...flowsheet.draws, { process: 1, item: stick, stream: 1 }],
		});
	});

	it("adds a new Stream of the Item when the Output goes into none, which the Output then goes into and the Ingredient draws from", () => {
		// The sword gathers its Sticks, and the second Stick Process's are left over.
		const flowsheet = flowsheetOf({
			targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
			processes: [
				fills(makePickaxe, [pickaxe, 1], [[stick, 1]]),
				fills(makeSword, [sword, 1], []),
				fills(makeSticks, [stick, 1], []),
				process(makeSticks, [], []),
			],
		});

		expect(
			connectThroughStream(
				flowsheet,
				{ process: 3, item: stick },
				{ process: 1, item: stick },
			),
		).toEqual({
			...flowsheet,
			streams: [...flowsheet.streams, { item: stick, stream: 2 }],
			draws: [...flowsheet.draws, { process: 1, item: stick, stream: 2 }],
			puts: [...flowsheet.puts, { process: 3, item: stick, stream: 2 }],
		});
	});

	it("changes nothing when the Output and the Ingredient are of different Items", () => {
		const flowsheet = flowsheetOf(separateSticks);

		expect(
			connectThroughStream(
				flowsheet,
				{ process: 2, item: stick },
				{ process: 1, item: planks },
			),
		).toBe(flowsheet);
	});
});

describe("gathering an Ingredient", () => {
	/** A pickaxe drawing its Oak Planks from Oak Planks 1, and its Sticks from Stick 1 and Stick 2. */
	const drawing = flowsheetOf({
		targets: [target([pickaxe, 1], 1)],
		processes: [
			process(
				makePickaxe,
				[
					[planks, 1],
					[stick, 1],
					[stick, 2],
				],
				[[pickaxe, 1]],
			),
		],
	});

	it("stops it drawing from every Stream, and drops a Stream nothing connects to any more", () => {
		expect(gatherIngredient([], drawing, { process: 0, item: stick })).toEqual({
			...drawing,
			streams: [
				{ item: pickaxe, stream: 1 },
				{ item: planks, stream: 1 },
			],
			draws: [{ process: 0, item: planks, stream: 1 }],
		});
	});

	it("leaves an Ingredient that is gathered already as it is", () => {
		const gathered = gatherIngredient([], drawing, { process: 0, item: stick });

		expect(gatherIngredient([], gathered, { process: 0, item: stick })).toBe(
			gathered,
		);
	});
});

describe("making an Ingredient with a Recipe in place of its Streams", () => {
	it("makes it into a new Stream only it draws from, which a new Process puts into", () => {
		const tools = bundleOfTools(woodenTools);
		const swordPlanks = { process: 1, item: planks };

		const bundle = remakeIngredient(tools, 0, swordPlanks, makePlanks);

		expect(bundle.flowsheets[0]).toMatchObject({
			processes: [
				{ recipe: makePickaxe },
				{ recipe: makeSword },
				{ recipe: makeSticks },
				{ recipe: makePlanks },
				{ recipe: makePlanks },
			],
			draws: expect.arrayContaining([{ process: 1, item: planks, stream: 2 }]),
			puts: expect.arrayContaining([{ process: 4, item: planks, stream: 2 }]),
		});
		expect(bundle.flowsheets[0]?.draws).not.toContainEqual({
			process: 1,
			item: planks,
			stream: 1,
		});
	});

	it("removes the Processes that then lead to no Target, and makes the Ingredient of the Process where it has moved to", () => {
		const fed = bundleOfTools({
			targets: [target([pickaxe, 1], 1)],
			processes: [
				fills(makePlanks, [planks, 2], []),
				fills(
					makePickaxe,
					[pickaxe, 1],
					[
						[planks, 2],
						[stick, 1],
					],
				),
			],
		});

		const bundle = remakeIngredient(
			fed,
			0,
			{ process: 1, item: planks },
			makePlanks,
		);

		expect(bundle.flowsheets[0]).toEqual({
			...fed.flowsheets[0],
			streams: [
				{ item: pickaxe, stream: 1 },
				{ item: stick, stream: 1 },
				{ item: planks, stream: 1 },
			],
			processes: [{ recipe: makePickaxe }, { recipe: makePlanks }],
			draws: [
				{ process: 0, item: stick, stream: 1 },
				{ process: 0, item: planks, stream: 1 },
			],
			puts: [
				{ process: 0, item: pickaxe, stream: 1 },
				{ process: 1, item: planks, stream: 1 },
			],
		});
	});

	it("leaves the new Process's other Outputs in no Stream", () => {
		const sawingTools = bundleOf([...woodworking, sawing], woodenTools);
		const sawPlanks = woodworking.length;

		const bundle = remakeIngredient(
			sawingTools,
			0,
			{ process: 1, item: planks },
			sawPlanks,
		);

		expect(
			bundle.flowsheets[0]?.puts.filter(({ process }) => process === 4),
		).toEqual([{ process: 4, item: planks, stream: 2 }]);
		expect(bundle.flowsheets[0]?.streams).not.toContainEqual(
			expect.objectContaining({ item: sawdust }),
		);
	});

	it("changes nothing with a Recipe that doesn't make the Item", () => {
		const tools = bundleOfTools(woodenTools);

		expect(
			remakeIngredient(tools, 0, { process: 1, item: planks }, makeSticks),
		).toBe(tools);
	});
});

describe("making an Item with a new Recipe the player writes for it", () => {
	const pickaxeRecipe = woodworking[makePickaxe] as Recipe;
	/** A Target of 1 Wooden Pickaxe, which no Recipe makes yet. */
	const noPickaxeRecipe = addItem(
		bundleOf([woodworking[makePlanks], woodworking[makeSticks]] as Recipe[], {
			targets: [target([pickaxe, 1], 1)],
		}),
		{ id: pickaxe, name: "Wooden Pickaxe", unit: "pieces" },
	);

	it("adds the Recipe and, for a Target, a Process of it that puts into the Target", () => {
		const bundle = makeWithNewRecipe(
			noPickaxeRecipe,
			0,
			{ item: pickaxe, stream: 1 },
			pickaxeRecipe,
			[],
		);

		expect(bundle.recipes).toEqual([
			woodworking[makePlanks],
			woodworking[makeSticks],
			pickaxeRecipe,
		]);
		expect(bundle.flowsheets[0]).toMatchObject({
			streams: [{ item: pickaxe, stream: 1 }],
			processes: [{ recipe: 2 }],
			draws: [],
			puts: [{ process: 0, item: pickaxe, stream: 1 }],
		});
	});

	it("for a gathered Ingredient, adds a Process of it that puts into a new Stream only that Ingredient draws from", () => {
		const sticksRecipe = woodworking[makeSticks] as Recipe;
		/** A pickaxe whose Oak Planks and Sticks are gathered, with no Recipe for Sticks. */
		const gatheringSticks = bundleOf(
			[woodworking[makePlanks], pickaxeRecipe] as Recipe[],
			{
				targets: [target([pickaxe, 1], 1)],
				processes: [fills(1, [pickaxe, 1], [])],
			},
		);

		const bundle = makeWithNewRecipe(
			gatheringSticks,
			0,
			{ process: 0, item: stick },
			sticksRecipe,
			[],
		);

		expect(bundle.recipes[2]).toEqual(sticksRecipe);
		expect(bundle.flowsheets[0]).toMatchObject({
			streams: [
				{ item: pickaxe, stream: 1 },
				{ item: stick, stream: 1 },
			],
			processes: [{ recipe: 1 }, { recipe: 2 }],
			draws: [{ process: 0, item: stick, stream: 1 }],
			puts: [
				{ process: 0, item: pickaxe, stream: 1 },
				{ process: 1, item: stick, stream: 1 },
			],
		});
	});

	it("for an Ingredient that draws from Streams, makes it in place of them, into a new Stream only it draws from", () => {
		/** A pickaxe and a sword, both drawing Sticks from Stick 1, which no Recipe makes. */
		const sharingSticks = bundleOf(
			[
				woodworking[makePlanks],
				pickaxeRecipe,
				woodworking[makeSword],
			] as Recipe[],
			{
				targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
				processes: [
					process(1, [[stick, 1]], [[pickaxe, 1]]),
					process(2, [[stick, 1]], [[sword, 1]]),
				],
			},
		);

		const bundle = makeWithNewRecipe(
			sharingSticks,
			0,
			{ process: 0, item: stick },
			woodworking[makeSticks] as Recipe,
			[],
		);

		expect(bundle.flowsheets[0]).toMatchObject({
			streams: [
				{ item: pickaxe, stream: 1 },
				{ item: sword, stream: 1 },
				{ item: stick, stream: 1 },
				{ item: stick, stream: 2 },
			],
			processes: [{ recipe: 1 }, { recipe: 2 }, { recipe: 3 }],
			draws: [
				{ process: 1, item: stick, stream: 1 },
				{ process: 0, item: stick, stream: 2 },
			],
			puts: [
				{ process: 0, item: pickaxe, stream: 1 },
				{ process: 1, item: sword, stream: 1 },
				{ process: 2, item: stick, stream: 2 },
			],
		});
	});

	it("only adds a Recipe that doesn't make the Item, changing no Flowsheet", () => {
		/** A pickaxe drawing Sticks from Stick 1, which no Recipe makes. */
		const drawingSticks = bundleOf(
			[woodworking[makePlanks], pickaxeRecipe] as Recipe[],
			{
				targets: [target([pickaxe, 1], 1)],
				processes: [process(1, [[stick, 1]], [[pickaxe, 1]])],
			},
		);
		/** The player changed the Output from Sticks to Oak Planks. */
		const planksAgain = crafting([[log, 1]], [[planks, 4]]);

		const atTarget = makeWithNewRecipe(
			drawingSticks,
			0,
			{ item: pickaxe, stream: 1 },
			woodworking[makeSword] as Recipe,
			[],
		);
		const atIngredient = makeWithNewRecipe(
			drawingSticks,
			0,
			{ process: 0, item: stick },
			planksAgain,
			[],
		);

		expect(atTarget.recipes[2]).toEqual(woodworking[makeSword]);
		expect(atTarget.flowsheets).toEqual(drawingSticks.flowsheets);
		expect(atIngredient.recipes[2]).toEqual(planksAgain);
		expect(atIngredient.flowsheets).toEqual(drawingSticks.flowsheets);
	});

	it("adds the new Items the Recipe names with it", () => {
		const glue = { id: "glue", name: "Glue", unit: "pieces" } as const;

		const bundle = makeWithNewRecipe(
			noPickaxeRecipe,
			0,
			{ item: pickaxe, stream: 1 },
			crafting(
				[
					[planks, 3],
					[glue.id, 1],
				],
				[[pickaxe, 1]],
			),
			[glue],
		);

		expect(bundle.items).toContainEqual(glue);
		expect(bundle.flowsheets[0]?.processes).toEqual([{ recipe: 2 }]);
	});

	it("adds the new Tags the Recipe names with it, with their names, and gathers them", () => {
		const glues: Tag = {
			id: "#glues",
			name: "Glues",
			unit: "pieces",
			items: [],
		};

		const bundle = makeWithNewRecipe(
			noPickaxeRecipe,
			0,
			{ item: pickaxe, stream: 1 },
			{
				machine: "Crafting Table",
				ingredients: [
					{ item: planks, amount: 3 },
					{ tag: glues.id, amount: 1 },
				],
				outputs: [{ item: pickaxe, amount: 1 }],
			},
			[],
			[glues],
		);

		expect(bundle.tags).toEqual([glues]);
		expect(bundle.flowsheets[0]).toMatchObject({
			processes: [{ recipe: 2 }],
			draws: [],
		});
	});
});

describe("a Flowsheet's Streams", () => {
	it("gain a new Stream for a new Target", () => {
		const added = addTarget(emptyFlowsheet, stick, Fraction.of(4));

		expect(added.targets).toEqual([target([stick, 1], 4)]);
		expect(added.streams).toEqual([{ item: stick, stream: 1 }]);
	});

	it("gain a new Stream for a new Target even when its Item has Streams already, and leave those as they are", () => {
		const flowsheet =
			bundleOfTools(woodenTools).flowsheets[0] ?? emptyFlowsheet;

		expect(addTarget(flowsheet, stick, Fraction.of(4))).toEqual({
			...flowsheet,
			targets: [...flowsheet.targets, target([stick, 2], 4)],
			streams: [...flowsheet.streams, { item: stick, stream: 2 }],
		});
	});

	it("keep a Stream whose Targets the player removes while something connects to it, and lose it once nothing does", () => {
		const bundle = bundleOfTools({
			targets: [
				target([stick, 1], 4),
				target([pickaxe, 1], 1),
				target([stick, 1], 2),
				target([planks, 1], 1),
			],
			processes: [fills(makeSticks, [stick, 1], [[planks, 2]])],
		});
		const flowsheet = bundle.flowsheets[0] ?? emptyFlowsheet;

		expect(removeTargetsOf(flowsheet, { item: stick, stream: 1 })).toEqual({
			...flowsheet,
			targets: [target([pickaxe, 1], 1), target([planks, 1], 1)],
		});
		expect(removeTargetsOf(flowsheet, { item: planks, stream: 1 })).toEqual({
			...flowsheet,
			targets: [
				target([stick, 1], 4),
				target([pickaxe, 1], 1),
				target([stick, 1], 2),
			],
			streams: flowsheet.streams.filter(
				(stream) => stream.item !== planks || stream.stream !== 1,
			),
		});
	});

	it("lose a Stream once no Target takes from it and nothing connects to it", () => {
		const bundle = bundleOfTools({
			targets: [target([stick, 1], 4), target([planks, 1], 1)],
			processes: [fills(makeSticks, [stick, 1], [[planks, 1]])],
		});
		const flowsheet = bundle.flowsheets[0] ?? emptyFlowsheet;

		// Sticks 1 has a Process; Oak Planks 1 has a connection too.
		expect(removeTarget(removeTarget(flowsheet, 1), 0).streams).toEqual(
			flowsheet.streams,
		);
		expect(
			removeTarget(addTarget(flowsheet, log, Fraction.of(1)), 2).streams,
		).toEqual(flowsheet.streams);
		expect(
			replaceTarget(flowsheet, 0, target([pickaxe, 1], 1)).streams,
		).toEqual([...flowsheet.streams, { item: pickaxe, stream: 1 }]);
	});
});

describe("a Recipe the player edits", () => {
	const pickaxes = bundleOfTools(pickaxeFlowsheet);

	it("connects an Ingredient it gains in every Process that uses it, to its Item's first Stream", () => {
		const edited = replaceRecipe(
			pickaxes,
			makeSticks,
			crafting(
				[
					[planks, 2],
					[log, 1],
				],
				[[stick, 4]],
			),
		);

		expect(edited.flowsheets[0]?.draws).toContainEqual({
			process: 1,
			item: log,
			stream: 1,
		});
	});

	it("gathers an Ingredient it gains whose Item has no Stream, and leaves a gathered Ingredient gathered", () => {
		// The pickaxe gathers its Sticks, though Sticks 1 feeds the sword.
		const gathering = bundleOfTools({
			targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
			processes: [
				fills(makePickaxe, [pickaxe, 1], [[planks, 1]]),
				fills(
					makeSword,
					[sword, 1],
					[
						[planks, 1],
						[stick, 1],
					],
				),
				fills(makeSticks, [stick, 1], [[planks, 1]]),
			],
		});
		const coal = "minecraft:coal";

		const edited = replaceRecipe(
			gathering,
			makePickaxe,
			crafting(
				[
					[planks, 3],
					[stick, 2],
					[coal, 1],
				],
				[[pickaxe, 1]],
			),
		);

		expect(edited.flowsheets[0]?.draws).toEqual(gathering.flowsheets[0]?.draws);
		expect(edited.flowsheets[0]?.streams).toEqual(
			gathering.flowsheets[0]?.streams,
		);
	});

	it("leaves an Output it gains in no Stream, so it is left over", () => {
		const edited = replaceRecipe(
			pickaxes,
			makeSticks,
			crafting(
				[[planks, 2]],
				[
					[stick, 4],
					[planks, 1],
				],
			),
		);

		expect(edited.flowsheets[0]).toEqual(pickaxes.flowsheets[0]);
	});

	it("keeps a connection to an Output it no longer has, which a Recipe with the Output again uses as it was", () => {
		const ladder = "minecraft:ladder";
		const without = replaceRecipe(
			pickaxes,
			makeSticks,
			crafting([[planks, 2]], [[ladder, 1]]),
		);
		const again = replaceRecipe(
			without,
			makeSticks,
			woodworking[makeSticks] as Recipe,
		);

		expect(without.flowsheets[0]?.puts).toEqual(pickaxes.flowsheets[0]?.puts);
		expect(again.flowsheets[0]?.puts).toEqual(without.flowsheets[0]?.puts);
	});
});

describe("deleting an Item", () => {
	it("deletes every Recipe that makes or uses it, and the Processes of those Recipes", () => {
		const deleted = deleteItem(bundleOfTools(woodenTools), planks);

		expect(deleted.recipes).toEqual([]);
		expect(deleted.items.map(({ id }) => id)).toEqual([
			log,
			stick,
			pickaxe,
			sword,
		]);
		expect(deleted.flowsheets).toEqual([
			flowsheetOf({
				targets: [target([pickaxe, 1], 1), target([sword, 1], 1)],
			}),
		]);
	});

	it("deletes its Targets and Streams, and the Processes that led only to them", () => {
		const bundle = bundleOfTools({
			targets: [
				target([planks, 1], 8),
				target([pickaxe, 1], 1),
				target([stick, 1], 4),
			],
			processes: [
				fills(
					makePickaxe,
					[pickaxe, 1],
					[
						[planks, 1],
						[stick, 1],
					],
				),
				fills(makeSticks, [stick, 1], [[planks, 1]]),
				fills(makePlanks, [planks, 1], [[log, 1]]),
			],
		});

		const deleted = deleteItem(bundle, stick);

		expect(deleted.recipes).toEqual([woodworking[makePlanks]]);
		expect(deleted.flowsheets).toEqual([
			flowsheetOf({
				targets: [target([planks, 1], 8), target([pickaxe, 1], 1)],
				processes: [fills(makePlanks, [planks, 1], [[log, 1]])],
			}),
		]);
	});

	it("deletes a connection to it that a Process's Recipe no longer has", () => {
		// The pickaxe Recipe was edited to need no Sticks, so its Process still
		// draws from Stick 1, carrying nothing.
		const edited = replaceRecipe(
			bundleOfTools(pickaxeFlowsheet),
			makePickaxe,
			crafting([[planks, 3]], [[pickaxe, 1]]),
		);

		const deleted = deleteItem(edited, stick);

		// The Stick and sword Recipes are deleted, so the pickaxe Recipe moves up one place.
		expect(deleted.flowsheets).toEqual([
			flowsheetOf({
				targets: [target([pickaxe, 1], 1)],
				processes: [
					fills(makePickaxe - 1, [pickaxe, 1], [[planks, 1]]),
					fills(makePlanks, [planks, 1], [[log, 1]]),
				],
			}),
		]);
		expect(deleted.items.map(({ id }) => id)).not.toContain(stick);
	});
});

describe("a Tag the player adds", () => {
	it("is listed after the Bundle's other Tags, with no Items in it", () => {
		const logs = addTag(emptyBundle, { name: "Logs", unit: "pieces" });

		expect(
			addTag(logs, { id: "#c:milk", name: "Milk", unit: "mB" }).tags,
		).toEqual([
			{ id: "#logs", name: "Logs", unit: "pieces", items: [] },
			{ id: "#c:milk", name: "Milk", unit: "mB", items: [] },
		]);
	});

	it("gets an ID made from its name, numbered when another Tag has that one", () => {
		const twice = [1, 2].reduce(
			(bundle) => addTag(bundle, { name: "Oak Logs", unit: "pieces" }),
			emptyBundle,
		);

		expect(twice.tags.map(({ id }) => id)).toEqual([
			"#oak_logs",
			"#oak_logs_2",
		]);
	});

	it("gets an ID with one # when its name starts with one, as when the player searched for an ID", () => {
		const bundle = addTag(emptyBundle, {
			name: "#minecraft:logs",
			unit: "pieces",
		});

		expect(bundle.tags[0]?.id).toBe("#minecraft:logs");
		expect(addTag(bundle, { name: "#", unit: "pieces" }).tags[1]?.id).toBe(
			"##",
		);
	});

	it("can have the ID an Item has, as an Item's ID may be any text", () => {
		const bundle = addItem(emptyBundle, {
			id: "#planks",
			name: "Odd Item",
			unit: "pieces",
		});

		expect(addTag(bundle, { name: "Planks", unit: "pieces" }).tags[0]?.id).toBe(
			"#planks",
		);
	});

	it("isn't added without a name, with another Tag's ID, or with an ID that doesn't start with # or has nothing after it", () => {
		const bundle = addTag(emptyBundle, { name: "Planks", unit: "pieces" });

		for (const tag of [
			{ name: " " },
			{ name: "Other Planks", id: "#planks" },
			{ name: "Planks", id: "minecraft:planks" },
			{ name: "Planks", id: "# " },
		]) {
			expect(addTag(bundle, { ...tag, unit: "pieces" })).toBe(bundle);
		}
	});
});

/** Sticks from any Planks, drawn from a Stream of each kind. */
const bothPlanks = bundleOf(anyPlanks, sticksFromBoth, [planksTag]);

/** `bundle` with `draw` removed from its first Flowsheet, as the player removes a line. */
function disconnectFirst(bundle: Bundle, draw: Draw): Bundle {
	return changeFlowsheet(bundle, flowsheet, (flowsheet) =>
		disconnect(flowsheet, "draws", draw),
	);
}

describe("a Tag the player edits", () => {
	it("gets any name, even another Tag's, but not an empty one", () => {
		const renamed = renameTag(bothPlanks, planksTag.id, "Boards");

		expect(renamed.tags).toEqual([{ ...planksTag, name: "Boards" }]);
		expect(renameTag(bothPlanks, planksTag.id, " ")).toBe(bothPlanks);
	});

	it("is counted in the unit the player sets, and its Items in their own", () => {
		const inMb = setTagUnit(bothPlanks, planksTag.id, "mB");

		expect(inMb.tags).toEqual([{ ...planksTag, unit: "mB" }]);
		expect(inMb.items).toEqual(bothPlanks.items);
	});

	it("shows its ID while it has no name", () => {
		expect(displayName({ ...planksTag, name: "" })).toBe("#minecraft:planks");
		expect(nameAndId(planksTag)).toBe("Planks (#minecraft:planks)");
	});

	it("takes Items of the Bundle, each once, after those it has", () => {
		const withStick = addItemToTag(bothPlanks, planksTag.id, stick);

		expect(withStick.tags[0]?.items).toEqual([planks, sprucePlanks, stick]);
		expect(addItemToTag(withStick, planksTag.id, planks)).toEqual(withStick);
		expect(addItemToTag(withStick, planksTag.id, "no:such_item")).toEqual(
			withStick,
		);
	});

	it("stays when its last Item is taken out, and the Items stay in the Bundle", () => {
		const emptied = [planks, sprucePlanks].reduce(
			(bundle, item) => removeItemFromTag(bundle, planksTag.id, item),
			bothPlanks,
		);

		expect(emptied.tags).toEqual([{ ...planksTag, items: [] }]);
		expect(emptied.items).toEqual(bothPlanks.items);
	});

	it("changes its ID in every Ingredient and draw", () => {
		const boards = "#c:boards";

		const changed = changeTagId(bothPlanks, planksTag.id, boards);

		expect(changed.tags).toEqual([{ ...planksTag, id: boards }]);
		expect(changed.recipes[sticksFromAny]?.ingredients).toEqual([
			{ tag: boards, amount: 2 },
		]);
		expect(changed.flowsheets[0]?.draws).toEqual([
			{ process: 0, item: planks, stream: 1, tag: boards },
			{ process: 0, item: sprucePlanks, stream: 1, tag: boards },
		]);
	});

	it("gets a # in front of an ID the player types without one, and not in front of one that has it", () => {
		expect(toTagId(" c:boards ")).toBe("#c:boards");
		expect(toTagId("#c:boards ")).toBe("#c:boards");
		for (const nothing of ["", " ", "#", " # "]) {
			expect(tagIdProblem([], toTagId(nothing))).toBe("invalid");
		}
	});

	it("keeps its ID when the new one isn't a Tag's or is another Tag's, and the app says why", () => {
		const bundle = addTag(bothPlanks, { name: "Logs", unit: "pieces" });

		for (const [id, problem] of [
			["#logs", "taken"],
			["logs", "invalid"],
			["#", "invalid"],
		] as const) {
			expect(changeTagId(bundle, planksTag.id, id)).toBe(bundle);
			expect(tagIdProblem(bundle.tags, id, planksTag.id)).toBe(problem);
		}
		expect(tagIdProblem(bundle.tags, planksTag.id, planksTag.id)).toBeNull();
	});

	it("has an Item under its new ID when the player changes that Item's", () => {
		const changed = changeItemId(bothPlanks, planks, "create:oak_boards");

		expect(changed.tags[0]?.items).toEqual(["create:oak_boards", sprucePlanks]);
		expect(changed.flowsheets[0]?.draws).toEqual([
			{
				process: 0,
				item: "create:oak_boards",
				stream: 1,
				tag: planksTag.id,
			},
			{ process: 0, item: sprucePlanks, stream: 1, tag: planksTag.id },
		]);
	});

	it("isn't changed by an Item of the same ID", () => {
		const odd = addItem(bothPlanks, {
			id: planksTag.id,
			name: "Odd Item",
			unit: "pieces",
		});

		const changed = changeItemId(odd, planksTag.id, "odd_item");

		expect(changed.tags).toEqual(odd.tags);
		expect(changed.recipes).toEqual(odd.recipes);
		expect(deleteItem(odd, planksTag.id)).toEqual(bothPlanks);
	});
});

describe("a Bundle with nothing in it", () => {
	it("is one without Items, Tags, and Flowsheets", () => {
		expect(isBlank(emptyBundle)).toBe(true);
		expect(isBlank(addTag(emptyBundle, { name: "Logs", unit: "pieces" }))).toBe(
			false,
		);
	});
});

describe("deleting a Tag or one of its Items", () => {
	it("deletes every Recipe that uses the Tag, and their Processes, but no Item", () => {
		const deleted = deleteTag(bothPlanks, planksTag.id);

		expect(deleted.tags).toEqual([]);
		expect(deleted.items).toEqual(bothPlanks.items);
		expect(deleted.recipes).toEqual([
			anyPlanks[planksFromOak],
			anyPlanks[planksFromSpruce],
		]);
		expect(deleted.flowsheets).toEqual([
			flowsheetOf({ targets: [target([stick, 1], 16)] }),
		]);
	});

	it("deletes the draws for the Tag that a Process's Recipe no longer uses", () => {
		const edited = replaceRecipe(
			bothPlanks,
			sticksFromAny,
			crafting([[planks, 2]], [[stick, 4]]),
		);

		const [flowsheet] = deleteTag(edited, planksTag.id).flowsheets;

		// The Recipe draws Oak Planks itself now. Spruce Planks went with what
		// led to them, which was a draw for the Tag.
		expect(flowsheet).toEqual(
			flowsheetOf({
				targets: [target([stick, 1], 16)],
				processes: [
					fills(sticksFromAny, [stick, 1], [[planks, 1]]),
					fills(planksFromOak, [planks, 1], []),
				],
			}),
		);
	});

	it("takes a deleted Item out of its Tags, and keeps the Recipes that use those", () => {
		const deleted = deleteItem(bothPlanks, planks);

		expect(deleted.tags).toEqual([{ ...planksTag, items: [sprucePlanks] }]);
		expect(deleted.recipes).toEqual([
			anyPlanks[sticksFromAny],
			anyPlanks[planksFromSpruce],
		]);
		expect(deleted.flowsheets[0]?.draws).toEqual([
			{ process: 0, item: sprucePlanks, stream: 1, tag: planksTag.id },
		]);
	});
});

describe("an Ingredient that is a Tag", () => {
	/** A Target of Sticks that nothing makes yet, with a Stream for each of `items`, gathered for another Target. */
	const wanting = (...items: ItemId[]) =>
		bundleOf(
			anyPlanks,
			{
				targets: [
					target([stick, 1], 8),
					...items.map((item) => target([item, 1], 1)),
				],
			},
			[planksTag],
		);

	it("draws, in a new Process, from the Flowsheet's first Stream of any of the Tag's Items", () => {
		const draws = (bundle: Bundle) =>
			expand(bundle, stick, sticksFromAny).flowsheets[flowsheet]?.draws;

		// The Streams' order decides, not the Tag's.
		expect(draws(wanting(log, sprucePlanks, planks))).toEqual([
			{ process: 0, item: sprucePlanks, stream: 1, tag: planksTag.id },
		]);
		expect(draws(wanting(planks, sprucePlanks))).toEqual([
			{ process: 0, item: planks, stream: 1, tag: planksTag.id },
		]);
	});

	it("is gathered in a new Process when none of the Tag's Items has a Stream", () => {
		const bundle = expand(wanting(log), stick, sticksFromAny);

		expect(bundle.flowsheets[flowsheet]?.draws).toEqual([]);
		expect(gathers(bundle)).toBe(true);
	});

	/** Whether the first Process gathers its Planks, of any kind. */
	const gathers = (bundle: Bundle) => {
		const [first] = bundle.flowsheets;
		if (!first) throw new Error("The Bundle has no Flowsheet");
		return isGathered(bundle, first, { process: 0, tag: planksTag.id });
	};

	it("can be made from any of the Tag's Items, those with a Stream in the Flowsheet first", () => {
		const birchPlanks = "minecraft:birch_planks";
		const tags = [
			{ ...planksTag, items: [planks, birchPlanks, sprucePlanks] },
			{ ...planksTag, id: "#empty", items: [] },
		];
		const makeable = (of: ItemOrTag, ...wanted: ItemId[]) =>
			itemsToMake(
				tags,
				flowsheetOf({ targets: wanted.map((item) => target([item, 1], 1)) }),
				of,
			);
		const anyOfThem = { tag: planksTag.id };

		expect(makeable(anyOfThem, log)).toEqual([
			planks,
			birchPlanks,
			sprucePlanks,
		]);
		expect(makeable(anyOfThem, sprucePlanks, birchPlanks)).toEqual([
			birchPlanks,
			sprucePlanks,
			planks,
		]);
		expect(makeable({ tag: "#empty" })).toEqual([]);
		expect(makeable({ item: stick }, planks)).toEqual([stick]);
	});

	it("is made, when gathered, from the Item the caller picks, into a new Stream of that Item", () => {
		const gathered = expand(wanting(), stick, sticksFromAny);

		const made = expandIngredient(
			gathered,
			flowsheet,
			{ process: 0, item: sprucePlanks, tag: planksTag.id },
			planksFromSpruce,
			{},
		);

		expect(made.flowsheets).toEqual([
			flowsheetOf({
				targets: [target([stick, 1], 8)],
				processes: [
					fills(sticksFromAny, [stick, 1], [[sprucePlanks, 1, planksTag.id]]),
					fills(planksFromSpruce, [sprucePlanks, 1], []),
				],
			}),
		]);
		expect(defaultRecipe(made, sprucePlanks)).toBe(planksFromSpruce);
	});

	it("is made only from an Item of the Tag, with a Recipe that makes it, and only while it is gathered", () => {
		const gathered = expand(wanting(), stick, sticksFromAny);
		const make = (bundle: Bundle, item: ItemId, recipe: number) =>
			expandIngredient(
				bundle,
				flowsheet,
				{ process: 0, item, tag: planksTag.id },
				recipe,
				{},
			);

		expect(make(gathered, stick, sticksFromAny)).toBe(gathered);
		expect(make(gathered, planks, planksFromSpruce)).toBe(gathered);
		expect(make(bothPlanks, planks, planksFromOak)).toBe(bothPlanks);
	});

	it("is made anew from one Item in place of every Stream it draws from", () => {
		const remade = remakeIngredient(
			bothPlanks,
			flowsheet,
			{ process: 0, item: planks, tag: planksTag.id },
			planksFromOak,
		);

		expect(remade.flowsheets).toEqual([
			flowsheetOf({
				targets: [target([stick, 1], 16)],
				processes: [
					fills(sticksFromAny, [stick, 1], [[planks, 1, planksTag.id]]),
					fills(planksFromOak, [planks, 1], []),
				],
			}),
		]);
		expect(
			remakeIngredient(
				bothPlanks,
				flowsheet,
				{ process: 0, item: stick, tag: planksTag.id },
				sticksFromAny,
			),
		).toBe(bothPlanks);
	});

	it("is made with a new Recipe the player writes for one of its Items", () => {
		const gathered = expand(wanting(), stick, sticksFromAny);
		const stripping = crafting(
			[["minecraft:stripped_oak_log", 1]],
			[[planks, 4]],
		);

		const made = makeWithNewRecipe(
			gathered,
			flowsheet,
			{ process: 0, item: planks, tag: planksTag.id },
			stripping,
			[],
		);

		expect(made.recipes.at(-1)).toEqual(stripping);
		expect(made.flowsheets[flowsheet]?.draws).toEqual([
			{ process: 0, item: planks, stream: 1, tag: planksTag.id },
		]);
	});

	it("stops drawing from its Streams when the player gathers it, while the same Process's draw for an Item stays", () => {
		const both = flowsheetOf({
			targets: [target([stick, 1], 4)],
			processes: [
				fills(
					0,
					[stick, 1],
					[
						[planks, 1],
						[planks, 1, planksTag.id],
					],
				),
			],
		});

		expect(
			gatherIngredient([planksTag], both, { process: 0, tag: planksTag.id })
				.draws,
		).toEqual([{ process: 0, item: planks, stream: 1 }]);
		expect(
			gatherIngredient([planksTag], both, { process: 0, item: planks }).draws,
		).toEqual([{ process: 0, item: planks, stream: 1, tag: planksTag.id }]);
	});

	it("draws from a Stream that an Ingredient of the Item itself draws from too, each as a connection of its own", () => {
		// A chest of 1 Oak Planks and 7 Planks of any kind.
		const chest = "minecraft:chest";
		const bundle = bundleOf(
			[
				{
					machine: "Crafting Table",
					ingredients: [
						{ item: planks, amount: 1 },
						{ tag: planksTag.id, amount: 7 },
					],
					outputs: [{ item: chest, amount: 1 }],
				},
			],
			{ targets: [target([chest, 1], 1), target([planks, 1], 1)] },
			[planksTag],
		);
		const direct = { process: 0, item: planks, stream: 1 };
		const throughTag = { ...direct, tag: planksTag.id };

		const [drawing] = expand(bundle, chest, 0).flowsheets;
		if (!drawing) throw new Error("The Bundle has no Flowsheet");

		expect(drawing.draws).toEqual([direct, throughTag]);
		expect(disconnect(drawing, "draws", direct).draws).toEqual([throughTag]);
		expect(disconnect(drawing, "draws", throughTag).draws).toEqual([direct]);
		expect(addDraw(disconnect(drawing, "draws", direct), direct).draws).toEqual(
			[throughTag, direct],
		);
		expect(addDraw(drawing, throughTag)).toBe(drawing);
	});

	it("takes an Output of one of the Tag's Items straight, through a new Stream", () => {
		const bundle = bundleOf(
			anyPlanks,
			{
				targets: [target([stick, 1], 8)],
				processes: [
					fills(sticksFromAny, [stick, 1], []),
					process(planksFromOak, [], []),
				],
			},
			[planksTag],
		);
		const [sketched] = bundle.flowsheets;
		if (!sketched) throw new Error("The Bundle has no Flowsheet");

		const connected = connectThroughStream(
			sketched,
			{ process: 1, item: planks },
			{ process: 0, item: planks, tag: planksTag.id },
		);

		expect(connected.draws).toEqual([
			{ process: 0, item: planks, stream: 1, tag: planksTag.id },
		]);
		expect(connected.puts).toContainEqual({
			process: 1,
			item: planks,
			stream: 1,
		});
	});
});

describe("a draw for a Tag that no longer fits", () => {
	const draw = { process: 0, item: sprucePlanks, stream: 1, tag: planksTag.id };
	const isValid = (bundle: Bundle) => {
		const recipe = bundle.recipes[sticksFromAny];
		if (!recipe) throw new Error("The Bundle has no Recipe");
		return carries(bundle.tags, recipe, "draws", draw);
	};

	it("stays when its Item leaves the Tag, carrying nothing, and is valid again when the Item is put back", () => {
		const without = removeItemFromTag(bothPlanks, planksTag.id, sprucePlanks);

		expect(isValid(bothPlanks)).toBe(true);
		expect(without.flowsheets).toEqual(bothPlanks.flowsheets);
		expect(isValid(without)).toBe(false);

		const putBack = addItemToTag(without, planksTag.id, sprucePlanks);
		expect(putBack.flowsheets).toEqual(bothPlanks.flowsheets);
		expect(isValid(putBack)).toBe(true);
	});

	it("stays when the Recipe no longer uses the Tag, and is valid again when it does", () => {
		const { draws } = bothPlanks.flowsheets[flowsheet] ?? emptyFlowsheet;
		const edited = replaceRecipe(
			bothPlanks,
			sticksFromAny,
			crafting([[log, 1]], [[stick, 4]]),
		);

		expect(edited.flowsheets[flowsheet]?.draws).toEqual(draws);
		expect(isValid(edited)).toBe(false);

		const [anySticks] = anyPlanks;
		if (!anySticks) throw new Error("No Recipe");
		const putBack = replaceRecipe(edited, sticksFromAny, anySticks);
		expect(putBack.flowsheets).toEqual(bothPlanks.flowsheets);
		expect(isValid(putBack)).toBe(true);
	});

	it("leaves the Ingredient gathered when it is the only one, so the player can make it", () => {
		const onlySpruce = disconnectFirst(bothPlanks, {
			process: 0,
			item: planks,
			stream: 1,
			tag: planksTag.id,
		});
		const without = removeItemFromTag(onlySpruce, planksTag.id, sprucePlanks);

		const made = expandIngredient(
			without,
			flowsheet,
			{ process: 0, item: planks, tag: planksTag.id },
			planksFromOak,
			{},
		);

		expect(made.flowsheets[flowsheet]?.draws).toEqual([
			draw,
			{ process: 0, item: planks, stream: 2, tag: planksTag.id },
		]);
	});

	it("stays when the player makes the Ingredient in place of what it draws from, or gathers it", () => {
		const without = removeItemFromTag(bothPlanks, planksTag.id, sprucePlanks);
		const anyPlanksOf = { process: 0, tag: planksTag.id };
		const fromOak = { ...anyPlanksOf, item: planks };

		const remade = remakeIngredient(without, flowsheet, fromOak, planksFromOak);
		const written = makeWithNewRecipe(
			without,
			flowsheet,
			fromOak,
			crafting([["minecraft:stripped_oak_log", 1]], [[planks, 4]]),
			[],
		);
		const gathered = changeFlowsheet(without, flowsheet, (flowsheet) =>
			gatherIngredient(without.tags, flowsheet, anyPlanksOf),
		);

		const drawn = [draw, { ...fromOak, stream: 1 }];
		expect(remade.flowsheets[flowsheet]?.draws).toEqual(drawn);
		expect(written.flowsheets[flowsheet]?.draws).toEqual(drawn);
		expect(gathered.flowsheets[flowsheet]?.draws).toEqual([draw]);
		// What makes the Spruce Planks stays too.
		expect(remade.flowsheets[flowsheet]?.processes).toHaveLength(3);
	});
});

describe("a Recipe the player edits to use a Tag", () => {
	it("draws the Tag as a new Process would, and gathers it when no Stream has any of its Items", () => {
		const [oakSticks, anySticks] = [woodworking[makeSticks], anyPlanks[0]];
		if (!oakSticks || !anySticks) throw new Error("No Recipe");
		const drawn = bundleOf(
			[oakSticks],
			{
				targets: [target([stick, 1], 8)],
				processes: [fills(0, [stick, 1], [[planks, 1]])],
			},
			[planksTag],
		);

		expect(
			replaceRecipe(drawn, 0, anySticks).flowsheets[flowsheet]?.draws,
		).toEqual([
			{ process: 0, item: planks, stream: 1 },
			{ process: 0, item: planks, stream: 1, tag: planksTag.id },
		]);
		const gathered = bundleOf(
			[oakSticks],
			{
				targets: [target([stick, 1], 8)],
				processes: [fills(0, [stick, 1], [])],
			},
			[planksTag],
		);
		expect(
			replaceRecipe(gathered, 0, anySticks).flowsheets[flowsheet]?.draws,
		).toEqual([]);
	});

	it("lists a Tag the Bundle doesn't have yet, without a name and without Items", () => {
		const [anySticks] = anyPlanks;
		if (!anySticks) throw new Error("No Recipe");

		const bundle = addRecipe(emptyBundle, anySticks);

		expect(bundle.tags).toEqual([
			{ id: planksTag.id, name: "", unit: "pieces", items: [] },
		]);
		expect(bundle.items.map(({ id }) => id)).toEqual([stick]);
		expect(recipesUsing(bundle, planks)).toEqual([]);
	});
});
