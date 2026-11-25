import { describe, expect, it } from "vitest";
import {
	addRecipe,
	type Bundle,
	deleteItem,
	emptyBundle,
	emptyFlowsheet,
	type Mode,
	type Process,
	type RateUnit,
	type Recipe,
	setDefaultRecipe,
	setItemUnit,
} from "../bundle";
import { Fraction } from "../fraction";
import { DecodeError, decodeBundle, encodeBundle } from "./codec";

const mixing: Recipe = {
	machine: "Mixing (Heated)",
	ingredients: [
		{ item: "minecraft:copper_ingot", amount: 1 },
		{ item: "create:zinc_ingot", amount: 1 },
	],
	outputs: [{ item: "create:brass_ingot", amount: 2 }],
};

const brass: Bundle = {
	items: [
		{ id: "minecraft:copper_ingot", name: "Copper Ingot", unit: "pieces" },
		{ id: "create:zinc_ingot", name: "", unit: "pieces" },
		{ id: "create:brass_ingot", name: "Brass Ingot", unit: "pieces" },
	],
	recipes: [mixing],
	flowsheets: [],
};

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

async function roundTrip(bundle: Bundle): Promise<Bundle> {
	return decodeBundle(await encodeBundle(bundle));
}

/** A Bundle of `count` smelting Recipes, `ore_0` → `ingot_0` and so on. */
function smeltery(count: number): Bundle {
	const bundle: Bundle = { items: [], recipes: [], flowsheets: [] };
	for (let i = 0; i < count; i++) {
		bundle.items.push(
			{ id: `test:ore_${i}`, name: `Ore ${i}`, unit: "pieces" },
			{ id: `test:ingot_${i}`, name: "", unit: "pieces" },
		);
		bundle.recipes.push({
			machine: "Furnace",
			ingredients: [{ item: `test:ore_${i}`, amount: 1 }],
			outputs: [{ item: `test:ingot_${i}`, amount: 1 + (i % 64) }],
		});
	}
	return bundle;
}

describe("URL fragment", () => {
	it("decodes to the Bundle it was encoded from", async () => {
		expect(await roundTrip(brass)).toEqual(brass);
	});

	it("keeps an empty Bundle", async () => {
		const empty: Bundle = { items: [], recipes: [], flowsheets: [] };
		expect(await roundTrip(empty)).toEqual(empty);
	});

	it("keeps display names in Korean", async () => {
		const korean: Bundle = {
			...brass,
			items: [
				{ id: "minecraft:copper_ingot", name: "구리 주괴", unit: "pieces" },
				{ id: "create:zinc_ingot", name: "아연 주괴", unit: "pieces" },
				{ id: "create:brass_ingot", name: "황동 주괴 🔶", unit: "pieces" },
			],
		};
		expect(await roundTrip(korean)).toEqual(korean);
	});

	it("keeps a Bundle with many Recipes", async () => {
		const many = smeltery(500);
		expect(await roundTrip(many)).toEqual(many);
	});

	it("keeps Items no Recipe uses", async () => {
		const unused: Bundle = {
			items: [
				...brass.items,
				{ id: "create:andesite_alloy", name: "안산암 합금", unit: "pieces" },
				{ id: "minecraft:iron_nugget", name: "", unit: "pieces" },
			],
			recipes: brass.recipes,
			flowsheets: [],
		};
		expect(await roundTrip(unused)).toEqual(unused);
	});

	it("keeps every Flowsheet, each with its own name, Targets, and Processes", async () => {
		const planned: Bundle = {
			...brass,
			flowsheets: [
				{
					...emptyFlowsheet,
					name: "황동 공장",
					targets: [
						{ item: "create:brass_ingot", amount: Fraction.of(64) },
						{ item: "create:zinc_ingot", amount: Fraction.of(3) },
					],
					processes: [{ recipe: 0, item: "create:brass_ingot" }],
				},
				emptyFlowsheet,
				{
					...emptyFlowsheet,
					name: "Zinc stock",
					targets: [{ item: "create:zinc_ingot", amount: Fraction.of(16) }],
				},
			],
		};
		expect(await roundTrip(planned)).toEqual(planned);
	});

	it("keeps a Recipe's time per Run, and a Recipe without one", async () => {
		const timed: Bundle = {
			...brass,
			recipes: [
				...brass.recipes,
				{ ...mixing, timePerRun: decimal("2.5") },
				{ ...mixing, timePerRun: decimal("0.05") },
			],
		};
		expect(await roundTrip(timed)).toEqual(timed);
	});

	it("keeps a Flowsheet's mode, its rate unit, and the rates of its Targets", async () => {
		const flowsheet = (mode: Mode, rateUnit: RateUnit, rate: Fraction) => ({
			...emptyFlowsheet,
			mode,
			rateUnit,
			targets: [{ item: "create:brass_ingot", amount: rate }],
		});
		const planned: Bundle = {
			...brass,
			flowsheets: [
				flowsheet("rate", "second", Fraction.of(1).dividedBy(Fraction.of(60))),
				flowsheet("rate", "hour", decimal("0.5")),
				flowsheet("total", "second", Fraction.of(64)),
			],
		};
		expect(await roundTrip(planned)).toEqual(planned);
	});

	it("keeps a Process's own time per Run, and a Process without one", async () => {
		const planned: Bundle = {
			items: [
				...brass.items,
				{ id: "create:brass_sheet", name: "", unit: "pieces" },
			],
			recipes: [
				mixing,
				{
					machine: "Pressing",
					ingredients: [{ item: "create:brass_ingot", amount: 1 }],
					outputs: [{ item: "create:brass_sheet", amount: 1 }],
					timePerRun: decimal("2.5"),
				},
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					mode: "rate",
					rateUnit: "minute",
					targets: [{ item: "create:brass_sheet", amount: Fraction.of(30) }],
					processes: [
						{
							recipe: 1,
							item: "create:brass_sheet",
							timePerRun: decimal("1.25"),
						},
						{ recipe: 0, item: "create:brass_ingot" },
					],
				},
			],
		};
		expect(await roundTrip(planned)).toEqual(planned);
	});

	/** `brass` with a second way to make Brass Ingots and a way to melt them, each the Default Recipe of what it makes. */
	const chosenRecipes = () => {
		const alloying: Recipe = {
			machine: "Alloy Smelter",
			ingredients: [
				{ item: "minecraft:copper_ingot", amount: 3 },
				{ item: "create:zinc_ingot", amount: 1 },
			],
			outputs: [{ item: "create:brass_ingot", amount: 4 }],
		};
		const melting: Recipe = {
			machine: "Melter",
			ingredients: [{ item: "create:brass_ingot", amount: 1 }],
			outputs: [{ item: "tconstruct:molten_brass", amount: 90 }],
		};
		const added = setItemUnit(
			addRecipe(addRecipe(brass, alloying), melting),
			"tconstruct:molten_brass",
			"mB",
		);
		return setDefaultRecipe(
			setDefaultRecipe(added, "create:brass_ingot", 1),
			"tconstruct:molten_brass",
			2,
		);
	};

	it("keeps the Default Recipes the player chose, for Items in pieces and in mB", async () => {
		const chosen = chosenRecipes();
		expect(await roundTrip(chosen)).toEqual(chosen);
	});

	it("writes an Item's Default Recipe after its unit, with null for pieces", async () => {
		const json = await readVersion1(await encodeBundle(chosenRecipes()));
		expect(JSON.parse(json).items).toEqual([
			["minecraft:copper_ingot", "Copper Ingot"],
			["create:zinc_ingot", ""],
			["create:brass_ingot", "Brass Ingot", null, 1],
			["tconstruct:molten_brass", "", "mB", 2],
		]);
	});

	it("keeps Chance Outputs and the Items counted in mB", async () => {
		const washing: Bundle = {
			items: [
				{ id: "minecraft:gravel", name: "자갈", unit: "pieces" },
				{ id: "minecraft:flint", name: "", unit: "pieces" },
				{ id: "minecraft:iron_nugget", name: "", unit: "pieces" },
				{ id: "minecraft:water", name: "물", unit: "mB" },
			],
			recipes: [
				{
					machine: "Bulk Washing",
					ingredients: [
						{ item: "minecraft:gravel", amount: 1 },
						{ item: "minecraft:water", amount: 250 },
					],
					outputs: [
						{ item: "minecraft:flint", amount: 1, chance: 25 },
						{ item: "minecraft:iron_nugget", amount: 1, chance: 12.5 },
						{ item: "minecraft:iron_nugget", amount: 2, chance: 0.05 },
					],
				},
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					targets: [{ item: "minecraft:iron_nugget", amount: Fraction.of(9) }],
					processes: [{ recipe: 0, item: "minecraft:iron_nugget" }],
				},
			],
		};
		expect(await roundTrip(washing)).toEqual(washing);
	});

	it("keeps the Byproducts each Process sends into a Stream", async () => {
		const water = "minecraft:water";
		const hydrogen = "mekanism:hydrogen";
		const oxygen = "mekanism:oxygen";
		const chlorine = "mekanism:chlorine";
		const brine = "mekanism:brine";
		const sent: Bundle = {
			items: [water, hydrogen, oxygen, brine, chlorine].map((id) => ({
				id,
				name: "",
				unit: "pieces",
			})),
			recipes: [
				{
					machine: "Electrolytic Separator",
					ingredients: [{ item: water, amount: 2 }],
					outputs: [
						{ item: hydrogen, amount: 2 },
						{ item: oxygen, amount: 1 },
					],
				},
				{
					machine: "Electrolytic Separator",
					ingredients: [{ item: brine, amount: 10 }],
					outputs: [
						{ item: chlorine, amount: 1 },
						{ item: oxygen, amount: 1 },
						{ item: hydrogen, amount: 1 },
					],
				},
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					targets: [
						{ item: oxygen, amount: Fraction.of(10) },
						{ item: hydrogen, amount: Fraction.of(10) },
					],
					processes: [
						{ recipe: 1, item: chlorine, sentByproducts: [hydrogen, oxygen] },
						{
							recipe: 0,
							item: oxygen,
							sentByproducts: [hydrogen],
							timePerRun: decimal("0.5"),
						},
					],
				},
			],
		};
		expect(await roundTrip(sent)).toEqual(sent);
	});

	it("keeps Flowsheets with Loops", async () => {
		const log = "minecraft:oak_log";
		const sapling = "minecraft:oak_sapling";
		const boneMeal = "minecraft:bone_meal";
		const seeds = "minecraft:wheat_seeds";
		const ingot = "minecraft:iron_ingot";
		const block = "minecraft:iron_block";
		const looping: Bundle = {
			items: [sapling, log, seeds, boneMeal, ingot, block].map((id) => ({
				id,
				name: "",
				unit: "pieces",
			})),
			recipes: [
				{
					machine: "Tree Farm",
					ingredients: [
						{ item: sapling, amount: 1 },
						{ item: boneMeal, amount: 2 },
					],
					outputs: [
						{ item: log, amount: 4 },
						{ item: sapling, amount: 2 },
					],
				},
				{
					machine: "Composter",
					ingredients: [{ item: seeds, amount: 7 }],
					outputs: [{ item: boneMeal, amount: 1 }],
				},
				{
					machine: "Wheat Farm",
					ingredients: [{ item: boneMeal, amount: 2 }],
					outputs: [{ item: seeds, amount: 16 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: block, amount: 1 }],
					outputs: [{ item: ingot, amount: 9 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: ingot, amount: 9 }],
					outputs: [{ item: block, amount: 1 }],
				},
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					name: "Farms",
					mode: "rate",
					targets: [{ item: log, amount: Fraction.of(8) }],
					processes: [
						{ recipe: 0, item: log, sentByproducts: [sapling] },
						{ recipe: 1, item: boneMeal },
						{ recipe: 2, item: seeds },
					],
				},
				{
					...emptyFlowsheet,
					targets: [{ item: ingot, amount: Fraction.of(1) }],
					processes: [
						{ recipe: 3, item: ingot },
						{ recipe: 4, item: block },
					],
				},
			],
		};
		expect(await roundTrip(looping)).toEqual(looping);
	});

	it("keeps the Items a Flowsheet uses, which the player can't delete", async () => {
		const planned: Bundle = {
			items: [
				...brass.items,
				{ id: "minecraft:diamond", name: "", unit: "pieces" },
			],
			// The player edited the Recipe, so it no longer makes Brass Ingots.
			recipes: [
				{
					machine: "Mixing (Heated)",
					ingredients: [{ item: "create:zinc_ingot", amount: 1 }],
					outputs: [{ item: "minecraft:copper_ingot", amount: 1 }],
				},
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					targets: [{ item: "minecraft:diamond", amount: Fraction.of(1) }],
					processes: [{ recipe: 0, item: "create:brass_ingot" }],
				},
			],
		};
		const deleted = deleteItem(
			deleteItem(planned, "minecraft:diamond"),
			"create:brass_ingot",
		);

		expect(await roundTrip(deleted)).toEqual(planned);
	});

	it("starts with the format version, followed by URL-safe text", async () => {
		expect(await encodeBundle(brass)).toMatch(/^1\.[A-Za-z0-9_-]+$/);
	});

	it("is empty for a URL without a Bundle, which opens an empty one", async () => {
		expect(await decodeBundle("")).toEqual(emptyBundle);
	});

	it("lists each Item ID once, however many Recipes use it", async () => {
		const reused: Bundle = {
			...brass,
			recipes: [brass.recipes[0], brass.recipes[0], brass.recipes[0]].filter(
				(recipe) => recipe !== undefined,
			),
		};
		const json = await readVersion1(await encodeBundle(reused));
		expect(json.split("minecraft:copper_ingot")).toHaveLength(2);
	});
});

describe("decoding a URL fragment that isn't a Bundle", () => {
	it.each([
		["no format version", "q1YKzSvJLMlJVbJSUoJJGRgYGAEA"],
		["a format version the app doesn't have", "2.q1YKzSvJLMlJVbJSUoJJGRgYGAEA"],
		["text that isn't base64url", "1.q1YKzSvJ!LMlJVbJSUoJJGRgYGAEA"],
		["data that isn't raw DEFLATE", "1.________"],
	])("fails with %s", async (_, fragment) => {
		await expect(decodeBundle(fragment)).rejects.toThrow(DecodeError);
	});

	it("fails when the URL was cut off", async () => {
		const fragment = await encodeBundle(smeltery(20));
		await expect(decodeBundle(fragment.slice(0, -10))).rejects.toThrow(
			DecodeError,
		);
	});

	const items = [
		["minecraft:log", ""],
		["minecraft:planks", ""],
	];
	/** A Bundle of one Recipe, which has a time per Run when `time` is given. */
	const recipe = (
		ingredients: unknown,
		outputs: unknown,
		...time: unknown[]
	) => ({
		items,
		recipes: [["Crafting Table", ingredients, outputs, ...time]],
		flowsheets: [],
	});

	it("opens a well-formed version-1 Bundle", async () => {
		const fragment = await version1(recipe([[0, 1]], [[1, 4]]));
		expect(await decodeBundle(fragment)).toEqual({
			items: [
				{ id: "minecraft:log", name: "", unit: "pieces" },
				{ id: "minecraft:planks", name: "", unit: "pieces" },
			],
			recipes: [
				{
					machine: "Crafting Table",
					ingredients: [{ item: "minecraft:log", amount: 1 }],
					outputs: [{ item: "minecraft:planks", amount: 4 }],
				},
			],
			flowsheets: [],
		});
	});

	const flowsheet = (
		targets: unknown,
		processes: unknown,
		mode: unknown = "total",
		rateUnit: unknown = "minute",
		name: unknown = "Planks",
	) => ({
		...recipe([[0, 1]], [[1, 4]]),
		flowsheets: [[name, targets, processes, mode, rateUnit]],
	});

	it("opens a well-formed version-1 Flowsheet", async () => {
		const fragment = await version1(flowsheet([[1, "8"]], [[0, 1]]));
		expect((await decodeBundle(fragment)).flowsheets).toEqual([
			{
				name: "Planks",
				mode: "total",
				rateUnit: "minute",
				targets: [{ item: "minecraft:planks", amount: Fraction.of(8) }],
				processes: [{ recipe: 0, item: "minecraft:planks" }],
			},
		]);
	});

	it("opens a well-formed version-1 Flowsheet in rate mode, with times per Run", async () => {
		const fragment = await version1({
			...recipe([[0, 1]], [[1, 4]], "5/2"),
			flowsheets: [
				["Planks", [[1, "1/60"]], [[0, 1, [], "5/4"]], "rate", "second"],
			],
		});
		const bundle = await decodeBundle(fragment);
		expect(bundle.recipes[0]?.timePerRun).toEqual(decimal("2.5"));
		expect(bundle.flowsheets).toEqual([
			{
				name: "Planks",
				mode: "rate",
				rateUnit: "second",
				targets: [
					{
						item: "minecraft:planks",
						amount: Fraction.of(1).dividedBy(Fraction.of(60)),
					},
				],
				processes: [
					{ recipe: 0, item: "minecraft:planks", timePerRun: decimal("1.25") },
				],
			},
		]);
	});

	it("opens a well-formed version-1 Chance Output and fluid Item", async () => {
		const fragment = await version1({
			items: [
				["minecraft:gravel", ""],
				["minecraft:water", "", "mB"],
				["minecraft:flint", ""],
			],
			recipes: [
				[
					"Bulk Washing",
					[
						[0, 1],
						[1, 250],
					],
					[[2, 1, 12.5]],
				],
			],
			flowsheets: [],
		});
		expect(await decodeBundle(fragment)).toEqual({
			items: [
				{ id: "minecraft:gravel", name: "", unit: "pieces" },
				{ id: "minecraft:water", name: "", unit: "mB" },
				{ id: "minecraft:flint", name: "", unit: "pieces" },
			],
			recipes: [
				{
					machine: "Bulk Washing",
					ingredients: [
						{ item: "minecraft:gravel", amount: 1 },
						{ item: "minecraft:water", amount: 250 },
					],
					outputs: [{ item: "minecraft:flint", amount: 1, chance: 12.5 }],
				},
			],
			flowsheets: [],
		});
	});

	/** Recipe 0 saws a Log into Planks and Sawdust. */
	const sawing = {
		items: [...items, ["mekanism:sawdust", ""]],
		recipes: [
			[
				"Precision Sawmill",
				[[0, 1]],
				[
					[1, 6],
					[2, 1],
				],
			],
		],
	};
	const sawingProcess = (process: unknown) => ({
		...sawing,
		flowsheets: [["Sawmill", [[1, "12"]], [process], "total", "minute"]],
	});
	/** The Flowsheet of `sawingProcess`, with `process` as it opens. */
	const sawingFlowsheet = (process: Process) => [
		{
			name: "Sawmill",
			mode: "total",
			rateUnit: "minute",
			targets: [{ item: "minecraft:planks", amount: Fraction.of(12) }],
			processes: [process],
		},
	];

	it("opens a version-1 Process that sends a Byproduct into a Stream", async () => {
		const fragment = await version1(sawingProcess([0, 1, [2]]));
		expect((await decodeBundle(fragment)).flowsheets).toEqual(
			sawingFlowsheet({
				recipe: 0,
				item: "minecraft:planks",
				sentByproducts: ["mekanism:sawdust"],
			}),
		);
	});

	it("opens a version-1 Process with an empty list of Byproducts as one that leaves them all over", async () => {
		const fragment = await version1(sawingProcess([0, 1, []]));
		expect((await decodeBundle(fragment)).flowsheets).toEqual(
			sawingFlowsheet({ recipe: 0, item: "minecraft:planks" }),
		);
	});

	it("opens a Process that sends a Byproduct its Recipe doesn't make, forgetting it as an edit of the Recipe would", async () => {
		// Item 0, the Log, is an Ingredient of the sawing Recipe, not an Output.
		const fragment = await version1(sawingProcess([0, 1, [0, 2]]));
		expect((await decodeBundle(fragment)).flowsheets).toEqual(
			sawingFlowsheet({
				recipe: 0,
				item: "minecraft:planks",
				sentByproducts: ["mekanism:sawdust"],
			}),
		);
	});

	it.each([
		["sends a Byproduct", [2], { sentByproducts: ["mekanism:sawdust"] }],
		["leaves its Byproducts over", [], {}],
	])(
		"opens a version-1 Process with its own time per Run that %s",
		async (_, sent, expected) => {
			const fragment = await version1(sawingProcess([0, 1, sent, "5/2"]));
			expect((await decodeBundle(fragment)).flowsheets).toEqual(
				sawingFlowsheet({
					recipe: 0,
					item: "minecraft:planks",
					...expected,
					timePerRun: decimal("2.5"),
				}),
			);
		},
	);

	it("opens a Process whose Recipe no longer makes its Item", async () => {
		const fragment = await version1(flowsheet([[0, "8"]], [[0, 0]]));
		expect((await decodeBundle(fragment)).flowsheets).toEqual([
			{
				name: "Planks",
				mode: "total",
				rateUnit: "minute",
				targets: [{ item: "minecraft:log", amount: Fraction.of(8) }],
				processes: [{ recipe: 0, item: "minecraft:log" }],
			},
		]);
	});

	/** The Bundle of `recipe`, in which the Item at `item` lists `chosenRecipe` as its Default Recipe. */
	const chosen = (
		item: number,
		chosenRecipe: unknown,
		unit: string | null = null,
	) => ({
		...recipe([[0, 1]], [[1, 4]]),
		items: items.map((entry, i) =>
			i === item ? [...entry, unit, chosenRecipe] : entry,
		),
	});

	it("opens a well-formed version-1 Default Recipe", async () => {
		const fragment = await version1(chosen(1, 0));
		expect((await decodeBundle(fragment)).items).toEqual([
			{ id: "minecraft:log", name: "", unit: "pieces" },
			{ id: "minecraft:planks", name: "", unit: "pieces", chosenRecipe: 0 },
		]);
	});

	it("opens a version-1 Default Recipe of an Item counted in mB", async () => {
		const fragment = await version1(chosen(1, 0, "mB"));
		expect((await decodeBundle(fragment)).items).toEqual([
			{ id: "minecraft:log", name: "", unit: "pieces" },
			{ id: "minecraft:planks", name: "", unit: "mB", chosenRecipe: 0 },
		]);
	});

	it("opens an Item whose Default Recipe doesn't make it, forgetting the choice as an edit of the Recipe would", async () => {
		// Recipe 0 makes Planks, not Logs.
		const fragment = await version1(chosen(0, 0));
		expect((await decodeBundle(fragment)).items).toEqual([
			{ id: "minecraft:log", name: "", unit: "pieces" },
			{ id: "minecraft:planks", name: "", unit: "pieces" },
		]);
	});

	it.each([
		["JSON that isn't a Bundle", { hello: "world" }],
		["a Default Recipe not listed", chosen(1, 1)],
		["a Default Recipe that isn't an index", chosen(1, "0")],
		["a Bundle without Flowsheets", { items, recipes: [] }],
		[
			"a Flowsheet name that isn't text",
			flowsheet([], [], "total", "minute", 7),
		],
		[
			"a Flowsheet without a name",
			{
				...recipe([[0, 1]], [[1, 4]]),
				flowsheets: [[[[1, "8"]], [], "total", "minute"]],
			},
		],
		["a Target of an Item not listed", flowsheet([[2, "8"]], [])],
		["a Target amount of 0", flowsheet([[1, "0"]], [])],
		["a Target amount below 0", flowsheet([[1, "-1"]], [], "rate")],
		["a Target amount that isn't text", flowsheet([[1, 8]], [])],
		[
			"a Target amount written as a decimal",
			flowsheet([[1, "0.5"]], [], "rate"),
		],
		[
			"a Target amount not in lowest terms",
			flowsheet([[1, "2/4"]], [], "rate"),
		],
		[
			"a Target amount that isn't whole in total mode",
			flowsheet([[1, "1/2"]], []),
		],
		[
			"a Flowsheet without a mode",
			{ ...recipe([[0, 1]], [[1, 4]]), flowsheets: [["Planks", [], []]] },
		],
		["a mode the app doesn't have", flowsheet([], [], "fast")],
		["a rate unit the app doesn't have", flowsheet([], [], "rate", "day")],
		["a Process's time per Run of 0", flowsheet([], [[0, 1, "0"]])],
		["a time per Run of 0", recipe([[0, 1]], [[1, 4]], "0")],
		["a time per Run that isn't text", recipe([[0, 1]], [[1, 4]], 2.5)],
		["a Process of a Recipe not listed", flowsheet([], [[1, 1]])],
		["a Process of an Item not listed", flowsheet([], [[0, 2]])],
		[
			"an Item expanded twice in one Flowsheet",
			flowsheet(
				[],
				[
					[0, 1],
					[0, 1],
				],
			),
		],
		["Byproducts sent that aren't a list", sawingProcess([0, 1, 2])],
		["a Byproduct sent of an Item not listed", sawingProcess([0, 1, [3]])],
		[
			"a Process sending the Item it was added for as a Byproduct",
			sawingProcess([0, 1, [1]]),
		],
		["a Byproduct sent twice", sawingProcess([0, 1, [2, 2]])],
		[
			"a Process's own time per Run without its list of Byproducts",
			sawingProcess([0, 1, "5/2"]),
		],
		[
			"an Item without a display name",
			{ items: [["minecraft:log"]], recipes: [] },
		],
		["an empty Item ID", { items: [["", ""]], recipes: [] }],
		[
			"an Item ID that isn't a Minecraft ID",
			{ items: [["Iron Ingot", ""]], recipes: [] },
		],
		[
			"an Item ID listed twice",
			{ items: [...items, ["minecraft:log", ""]], recipes: [] },
		],
		[
			"a Machine that isn't text",
			{ items, recipes: [[7, [[0, 1]], [[1, 4]]]] },
		],
		["an Ingredient of an Item not listed", recipe([[2, 1]], [[1, 4]])],
		["an Output of an Item not listed", recipe([[0, 1]], [[-1, 4]])],
		["an amount of 0", recipe([[0, 0]], [[1, 4]])],
		["an amount that isn't whole", recipe([[0, 1]], [[1, 1.5]])],
		["an amount that isn't a number", recipe([[0, "1"]], [[1, 4]])],
		["a Recipe without Ingredients", recipe([], [[1, 4]])],
		["a Recipe without Outputs", recipe([[0, 1]], [])],
		["a chance of 0", recipe([[0, 1]], [[1, 4, 0]])],
		["a chance of 100", recipe([[0, 1]], [[1, 4, 100]])],
		["a chance above 100", recipe([[0, 1]], [[1, 4, 150]])],
		["a chance below 0", recipe([[0, 1]], [[1, 4, -25]])],
		["a chance that isn't a number", recipe([[0, 1]], [[1, 4, "25"]])],
		["a chance written with an exponent", recipe([[0, 1]], [[1, 4, 1e-7]])],
		[
			"an Item unit the app doesn't have",
			{ items: [["minecraft:water", "", "B"]], recipes: [], flowsheets: [] },
		],
	])("fails with %s", async (_, json) => {
		await expect(decodeBundle(await version1(json))).rejects.toThrow(
			DecodeError,
		);
	});
});

/** Writes `json` as a format-version-1 fragment, as ADR-0005 describes it. */
async function version1(json: unknown): Promise<string> {
	const compressed = new Blob([JSON.stringify(json)])
		.stream()
		.pipeThrough(new CompressionStream("deflate-raw"));
	const bytes = new Uint8Array(await new Response(compressed).arrayBuffer());
	const base64 = btoa(String.fromCharCode(...bytes));
	return `1.${base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

/**
 * Reads the JSON inside a format-version-1 fragment the way ADR-0005 describes
 * it: base64url, then raw DEFLATE.
 */
async function readVersion1(fragment: string): Promise<string> {
	const base64 = fragment
		.replace(/^1\./, "")
		.replace(/-/g, "+")
		.replace(/_/g, "/");
	const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
	const json = new Blob([bytes])
		.stream()
		.pipeThrough(new DecompressionStream("deflate-raw"));
	return new Response(json).text();
}
