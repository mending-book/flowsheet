import { describe, expect, it } from "vitest";
import {
	addItem,
	addRecipe,
	type Bundle,
	changeItemId,
	deleteItem,
	emptyBundle,
	emptyFlowsheet,
	fixProcess,
	fixStream,
	type Mode,
	type ProcessFix,
	type RateUnit,
	type Recipe,
	removeItemFromTag,
	replaceRecipe,
	setDefaultRecipe,
	setItemUnit,
	type Tag,
} from "../bundle";
import { Fraction } from "../fraction";
import { type StreamAmount, solve } from "../solver/solve";
import {
	anyPlanks,
	bundleOf,
	fills,
	flowsheetOf,
	log,
	makePickaxe,
	pickaxe,
	pickaxeFlowsheet,
	planks,
	planksTag,
	process,
	spruceLog,
	sprucePlanks,
	stick,
	sticksFromBoth,
	target,
	woodworking,
} from "../testing/woodworking";
import {
	addressFragment,
	DecodeError,
	decodeBundle,
	encodeBundle,
	linkFragment,
} from "./codec";
import { encodeV3 } from "./v3";

const copper = "minecraft:copper_ingot";
const zinc = "create:zinc_ingot";
const brassIngot = "create:brass_ingot";

const mixing: Recipe = {
	machine: "Mixing (Heated)",
	ingredients: [
		{ item: "minecraft:copper_ingot", amount: 1 },
		{ item: "create:zinc_ingot", amount: 1 },
	],
	outputs: [{ item: "create:brass_ingot", amount: 2 }],
};

const brass: Bundle = {
	name: "",
	items: [
		{ id: "minecraft:copper_ingot", name: "Copper Ingot", unit: "pieces" },
		{ id: "create:zinc_ingot", name: "", unit: "pieces" },
		{ id: "create:brass_ingot", name: "Brass Ingot", unit: "pieces" },
	],
	tags: [],
	recipes: [mixing],
	flowsheets: [],
};

/** The exact amount written as `text`, such as `2.5`. */
function decimal(text: string): Fraction {
	const amount = Fraction.parseDecimal(text);
	if (!amount) throw new Error(`${text} isn't a decimal`);
	return amount;
}

/**
 * What `bundle` opens as from the address bar, which a link Copy link writes
 * in version 3 must open as too.
 */
async function roundTrip(bundle: Bundle): Promise<Bundle> {
	const opened = await decodeBundle(await encodeBundle(bundle));
	expect(await decodeBundle(`3.${encodeV3(bundle)}`)).toEqual(opened);
	return opened;
}

/** A Bundle of `count` smelting Recipes, `ore_0` → `ingot_0` and so on. */
function smeltery(count: number): Bundle {
	const bundle: Bundle = { ...emptyBundle, items: [], recipes: [] };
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

	it("keeps an Ingredient that draws from no Stream gathered", async () => {
		const gathering = bundleOf(woodworking, {
			targets: [target([pickaxe, 1], 1)],
			processes: [fills(makePickaxe, [pickaxe, 1], [])],
		});
		expect(gathering.flowsheets[0]?.draws).toEqual([]);
		expect(await roundTrip(gathering)).toEqual(gathering);
	});

	it("keeps the Bundle's name", async () => {
		const named: Bundle = { ...brass, name: "Wooden tools" };
		expect(await roundTrip(named)).toEqual(named);
	});

	it("keeps a Bundle's name in Korean", async () => {
		const named: Bundle = { ...brass, name: "황동 공장 🔶" };
		expect(await roundTrip(named)).toEqual(named);
	});

	it("keeps the Tags, the Ingredients that are Tags, and which Ingredient each draw is for", async () => {
		const fuel: Tag = {
			id: "#fuel",
			name: "연료",
			unit: "mB",
			items: [spruceLog, log, stick],
		};
		const empty: Tag = {
			id: "#c:ores/tin",
			name: "",
			unit: "pieces",
			items: [],
		};
		const tagged = bundleOf(
			[
				...anyPlanks,
				{
					machine: "Barrel",
					ingredients: [
						{ item: planks, amount: 6 },
						{ tag: fuel.id, amount: 250 },
						{ tag: planksTag.id, amount: 2 },
					],
					outputs: [{ item: "minecraft:barrel", amount: 1 }],
				},
			],
			{
				targets: [target([stick, 1], 16), target(["minecraft:barrel", 1], 1)],
				processes: [
					fills(
						3,
						["minecraft:barrel", 1],
						[
							[planks, 1],
							[planks, 1, planksTag.id],
							[sprucePlanks, 1, planksTag.id],
						],
					),
					...(sticksFromBoth.processes ?? []),
				],
			},
			[planksTag, fuel, empty],
		);

		expect(await roundTrip(tagged)).toEqual(tagged);
	});

	it("keeps a draw whose Item has left its Tag, which carries nothing", async () => {
		const changed = removeItemFromTag(
			bundleOf(anyPlanks, sticksFromBoth, [planksTag]),
			planksTag.id,
			sprucePlanks,
		);

		expect(changed.flowsheets[0]?.draws).toContainEqual({
			process: 0,
			item: sprucePlanks,
			stream: 1,
			tag: planksTag.id,
		});
		expect(await roundTrip(changed)).toEqual(changed);
	});

	it("tells a name that can be made from the ID from no name and from any other", async () => {
		const names = [
			["minecraft:oak_planks", "Oak Planks"],
			["minecraft:oak_log", ""],
			["minecraft:stick", "stick"],
			["create:crushed_raw_iron", "Crushed Raw Iron "],
			["mekanism:block/élan_vital", "élan Vital"],
			["mekanism:block/œuvre", "Œuvre"],
			["test:", ""],
			["iron__Ingot_2", "Iron  Ingot 2"],
			["#minecraft:planks", "Planks"],
		];
		const named: Bundle = {
			...emptyBundle,
			items: names.map(([id = "", name = ""]) => ({
				id,
				name,
				unit: "pieces",
			})),
			tags: names
				.map(([id = "", name = ""]) => ({ id: `#${id}`, name }))
				.map((tag) => ({ ...tag, unit: "pieces", items: [] })),
		};

		expect(await roundTrip(named)).toEqual(named);
	});

	it("keeps any text as it is, and any size of number", async () => {
		const odd = '\u0000\n"\\\ud83d 🔶';
		const { MAX_SAFE_INTEGER: huge } = Number;
		const amount = Fraction.of(huge)
			.times(Fraction.of(huge))
			.dividedBy(Fraction.of(7));
		const item = `item ${odd}`;
		const tag = `#tag ${odd}`;
		const strange: Bundle = {
			name: `bundle ${odd}`,
			items: [{ id: item, name: `name ${odd}`, unit: "mB", chosenRecipe: 0 }],
			tags: [{ id: tag, name: `tag name ${odd}`, unit: "mB", items: [item] }],
			recipes: [
				{
					machine: `machine ${odd}`,
					ingredients: [{ tag, amount: huge }],
					outputs: [{ item, amount: huge, chance: 33.333333 }],
				},
			],
			flowsheets: [
				{
					...emptyFlowsheet,
					name: `flowsheet ${odd}`,
					mode: "rate",
					rateUnit: "hour",
					streams: [{ item, stream: huge, fixed: amount }],
					targets: [{ item, stream: huge, amount }],
					processes: [{ recipe: 0, fixed: { output: item, rate: amount } }],
					draws: [{ process: 0, item, stream: huge, tag }],
					puts: [{ process: 0, item, stream: huge }],
				},
			],
		};

		expect(await roundTrip(strange)).toEqual(strange);
	});

	it("keeps an empty Bundle", async () => {
		expect(await roundTrip(emptyBundle)).toEqual(emptyBundle);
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

	it("keeps Item IDs that aren't Minecraft IDs", async () => {
		const smelting: Bundle = {
			name: "",
			items: [
				{ id: "raw_iron", name: "Raw Iron", unit: "pieces" },
				{ id: "Iron Ingot", name: "", unit: "pieces" },
			],
			tags: [],
			recipes: [
				{
					machine: "Furnace",
					ingredients: [{ item: "raw_iron", amount: 1 }],
					outputs: [{ item: "Iron Ingot", amount: 1 }],
				},
			],
			flowsheets: [],
		};
		expect(await roundTrip(smelting)).toEqual(smelting);
	});

	it("keeps an Item whose ID the player changed, in its Recipes and Flowsheets", async () => {
		const planned = bundleOf(woodworking, pickaxeFlowsheet);
		const changed = changeItemId(planned, "minecraft:oak_planks", "planks");

		expect(changed).not.toEqual(planned);
		expect(await roundTrip(changed)).toEqual(changed);
	});

	it("keeps Items no Recipe uses", async () => {
		const unused: Bundle = {
			name: "",
			items: [
				...brass.items,
				{ id: "create:andesite_alloy", name: "안산암 합금", unit: "pieces" },
				{ id: "minecraft:iron_nugget", name: "", unit: "pieces" },
			],
			tags: [],
			recipes: brass.recipes,
			flowsheets: [],
		};
		expect(await roundTrip(unused)).toEqual(unused);
	});

	it("keeps a Recipe without Ingredients", async () => {
		const generator = addRecipe(emptyBundle, {
			machine: "Cobblestone Generator",
			ingredients: [],
			outputs: [{ item: "minecraft:cobblestone", amount: 1 }],
		});
		expect(await roundTrip(generator)).toEqual(generator);
	});

	it("keeps every Flowsheet, each with its own name, Targets, and Processes", async () => {
		const planned: Bundle = {
			...brass,
			flowsheets: [
				flowsheetOf({
					name: "황동 공장",
					targets: [target([brassIngot, 1], 64), target([zinc, 1], 3)],
					processes: [
						fills(
							0,
							[brassIngot, 1],
							[
								[copper, 1],
								[zinc, 1],
							],
						),
					],
				}),
				emptyFlowsheet,
				flowsheetOf({ name: "Zinc stock", targets: [target([zinc, 1], 16)] }),
			],
		};
		expect(await roundTrip(planned)).toEqual(planned);
	});

	it("keeps a Flowsheet's mode, its rate unit, and the rates of its Targets", async () => {
		const flowsheet = (mode: Mode, rateUnit: RateUnit, rate: Fraction) =>
			flowsheetOf({ mode, rateUnit, targets: [target([brassIngot, 1], rate)] });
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

	describe("fixed amounts", () => {
		const brassLine = (mode: Mode) =>
			flowsheetOf({
				mode,
				targets: [target([brassIngot, 1], 64)],
				processes: [
					fills(
						0,
						[brassIngot, 1],
						[
							[copper, 1],
							[zinc, 1],
						],
					),
				],
			});
		const brass1 = { item: brassIngot, stream: 1 };
		const fixed = (mode: Mode, stream: Fraction, fix: ProcessFix) =>
			fixProcess(fixStream(brassLine(mode), brass1, stream), 0, fix, [mixing]);
		const third = Fraction.of(1).dividedBy(Fraction.of(3));
		const planned: Bundle = {
			...brass,
			flowsheets: [
				fixed("total", Fraction.of(70), { runs: Fraction.of(36) }),
				fixed("rate", third, { output: brassIngot, rate: decimal("2.5") }),
				fixed("total", Fraction.zero, { runs: Fraction.zero }),
				brassLine("rate"),
			],
		};

		it("keeps the fixed amounts of Streams and Processes, in total and in rate mode", async () => {
			expect(await roundTrip(planned)).toEqual(planned);
		});
	});

	it("keeps separate Streams of the same Item", async () => {
		const separate: Bundle = {
			...brass,
			flowsheets: [
				flowsheetOf({
					targets: [target([brassIngot, 1], 64), target([brassIngot, 2], 32)],
					processes: [
						fills(
							0,
							[brassIngot, 1],
							[
								[copper, 1],
								[zinc, 1],
							],
						),
						fills(
							0,
							[brassIngot, 2],
							[
								[copper, 1],
								[zinc, 2],
							],
						),
					],
				}),
			],
		};
		expect(await roundTrip(separate)).toEqual(separate);
	});

	it("keeps several Processes putting into one Stream, an Ingredient drawing from two Streams, and where each Output goes", async () => {
		const water = "minecraft:water";
		const hydrogen = "mekanism:hydrogen";
		const oxygen = "mekanism:oxygen";
		const chlorine = "mekanism:chlorine";
		const brine = "mekanism:brine";
		const recipes: Recipe[] = [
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
		];
		const graph: Bundle = {
			name: "",
			items: [water, hydrogen, oxygen, brine, chlorine].map((id) => ({
				id,
				name: "",
				unit: "pieces",
			})),
			tags: [],
			recipes,
			flowsheets: [
				flowsheetOf({
					targets: [
						target([oxygen, 1], 10),
						target([hydrogen, 1], 10),
						target([hydrogen, 2], 5),
					],
					processes: [
						process(
							1,
							[[brine, 1]],
							[
								[chlorine, 1],
								[oxygen, 1],
								[hydrogen, 2],
							],
						),
						{
							...process(
								0,
								[
									[water, 1],
									[water, 2],
								],
								[
									[hydrogen, 1],
									[oxygen, 1],
								],
							),
						},
					],
				}),
			],
		};
		expect(await roundTrip(graph)).toEqual(graph);
	});

	it("keeps Flowsheets with Loops", async () => {
		const log = "minecraft:oak_log";
		const sapling = "minecraft:oak_sapling";
		const boneMeal = "minecraft:bone_meal";
		const seeds = "minecraft:wheat_seeds";
		const ingot = "minecraft:iron_ingot";
		const block = "minecraft:iron_block";
		const recipes: Recipe[] = [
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
		];
		const looping: Bundle = {
			name: "",
			items: [sapling, log, seeds, boneMeal, ingot, block].map((id) => ({
				id,
				name: "",
				unit: "pieces",
			})),
			tags: [],
			recipes,
			flowsheets: [
				flowsheetOf({
					name: "Farms",
					mode: "rate",
					targets: [target([log, 1], 8)],
					processes: [
						process(
							0,
							[
								[sapling, 1],
								[boneMeal, 1],
							],
							[
								[log, 1],
								[sapling, 1],
							],
						),
						fills(1, [boneMeal, 1], [[seeds, 1]]),
						fills(2, [seeds, 1], [[boneMeal, 1]]),
					],
				}),
				flowsheetOf({
					targets: [target([ingot, 1], 1)],
					processes: [
						fills(3, [ingot, 1], [[block, 1]]),
						fills(4, [block, 1], [[ingot, 1]]),
					],
				}),
			],
		};
		expect(await roundTrip(looping)).toEqual(looping);
	});

	describe("after the player edits a Recipe a Process uses", () => {
		const diamond = "minecraft:diamond";
		const andesite = "create:andesite_alloy";
		// The Recipe used to turn Andesite Alloy and Zinc Ingots into Brass
		// Ingots. Now it makes Copper Ingots from Zinc Ingots only.
		const before = bundleOf(
			[
				{
					machine: "Mixing (Heated)",
					ingredients: [
						{ item: andesite, amount: 2 },
						{ item: zinc, amount: 1 },
					],
					outputs: [{ item: brassIngot, amount: 1 }],
				},
			],
			{
				targets: [target([diamond, 1], 1)],
				processes: [
					fills(
						0,
						[brassIngot, 1],
						[
							[andesite, 1],
							[zinc, 1],
						],
					),
				],
			},
		);
		const planned = replaceRecipe(
			addItem(before, { id: diamond, name: "Diamond", unit: "pieces" }),
			0,
			{
				machine: "Mixing (Heated)",
				ingredients: [{ item: zinc, amount: 1 }],
				outputs: [{ item: copper, amount: 1 }],
			},
		);

		it("keeps the connections to an Ingredient and an Output the Recipe no longer has, and the Output it gains in no Stream", async () => {
			expect(planned.flowsheets[0]).toMatchObject({
				draws: [
					{ process: 0, item: andesite, stream: 1 },
					{ process: 0, item: zinc, stream: 1 },
				],
				puts: [{ process: 0, item: brassIngot, stream: 1 }],
			});
			expect(await roundTrip(planned)).toEqual(planned);
		});

		it("keeps what is left after the player deletes the Items of those connections and of the Target", async () => {
			const deleted = [diamond, brassIngot, andesite].reduce(
				deleteItem,
				planned,
			);

			expect(deleted.flowsheets[0]).toMatchObject({
				streams: [{ item: zinc, stream: 1 }],
				puts: [],
			});
			expect(await roundTrip(deleted)).toEqual(deleted);
		});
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

	it("keeps Chance Outputs and the Items counted in mB", async () => {
		const washing: Bundle = {
			name: "",
			items: [
				{ id: "minecraft:gravel", name: "자갈", unit: "pieces" },
				{ id: "minecraft:flint", name: "", unit: "pieces" },
				{ id: "minecraft:iron_nugget", name: "", unit: "pieces" },
				{ id: "minecraft:water", name: "물", unit: "mB" },
			],
			tags: [],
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
			flowsheets: [],
		};
		washing.flowsheets = [
			flowsheetOf({
				targets: [target(["minecraft:iron_nugget", 1], 9)],
				processes: [
					fills(
						0,
						["minecraft:iron_nugget", 1],
						[
							["minecraft:gravel", 1],
							["minecraft:water", 1],
						],
					),
				],
			}),
		];
		expect(await roundTrip(washing)).toEqual(washing);
	});

	it("keeps an Output that goes into no Stream (ADR-0012)", async () => {
		const [wheat, flour, seeds] = [
			"minecraft:wheat",
			"create:wheat_flour",
			"minecraft:wheat_seeds",
		];
		const milling = bundleOf(
			[
				{
					machine: "Millstone",
					ingredients: [{ item: wheat, amount: 1 }],
					outputs: [
						{ item: flour, amount: 1 },
						{ item: seeds, amount: 1, chance: 25 },
					],
				},
			],
			{
				targets: [target([flour, 1], 4)],
				processes: [fills(0, [flour, 1], [])],
			},
		);

		expect(milling.flowsheets[0]?.puts).toEqual([
			{ process: 0, item: flour, stream: 1 },
		]);
		expect(await roundTrip(milling)).toEqual(milling);
	});

	it("starts with the format version, followed by URL-safe text", async () => {
		expect(await encodeBundle(brass)).toMatch(/^2\.[A-Za-z0-9_-]+$/);
	});

	it("is empty for a URL without a Bundle, which opens an empty one", async () => {
		expect(await decodeBundle("")).toEqual(emptyBundle);
	});
});

describe("decoding a URL fragment that isn't a Bundle", () => {
	it.each([
		["no format version", "q1YKzSvJLMlJVbJSUoJJGRgYGAEA"],
		["a format version the app doesn't have", "0.q1YKzSvJLMlJVbJSUoJJGRgYGAEA"],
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
	/** A Bundle of one Recipe, which has a time per Run, as before times went, when `time` is given. */
	const recipe = (
		ingredients: unknown,
		outputs: unknown,
		...time: unknown[]
	) => ({
		items,
		recipes: [["Crafting Table", ingredients, outputs, ...time]],
		flowsheets: [],
	});

	it("opens a well-formed version-1 Bundle, unnamed when it has no name, as a link made before Bundles had names", async () => {
		const fragment = await version1(recipe([[0, 1]], [[1, 4]]));
		expect(await decodeBundle(fragment)).toEqual({
			name: "",
			items: [
				{ id: "minecraft:log", name: "", unit: "pieces" },
				{ id: "minecraft:planks", name: "", unit: "pieces" },
			],
			tags: [],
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

	/**
	 * The Bundle of `recipe` with one Flowsheet in format version 1: Planks
	 * made from Logs, unless the arguments say otherwise.
	 */
	const flowsheet = ({
		streams = [
			[1, 1],
			[0, 1],
		],
		targets = [[0, "8"]],
		processes = [[0]],
		draws = [[0, 1]],
		puts = [[0, 0]],
		mode = "total",
		rateUnit = "minute",
		name = "Planks",
	}: Record<string, unknown> = {}) => ({
		...recipe([[0, 1]], [[1, 4]]),
		flowsheets: [
			[name, streams, targets, processes, draws, puts, mode, rateUnit],
		],
	});
	const log = "minecraft:log";
	const planks = "minecraft:planks";

	it("opens a well-formed version-1 Flowsheet", async () => {
		const fragment = await version1(
			flowsheet({
				streams: [
					[1, 1],
					[1, 2],
					[0, 3],
				],
				targets: [
					[0, "8"],
					[1, "4"],
				],
				draws: [[0, 2]],
				puts: [[0, 1]],
			}),
		);
		expect((await decodeBundle(fragment)).flowsheets).toEqual([
			{
				name: "Planks",
				mode: "total",
				rateUnit: "minute",
				targets: [
					{ item: planks, amount: Fraction.of(8), stream: 1 },
					{ item: planks, amount: Fraction.of(4), stream: 2 },
				],
				streams: [
					{ item: planks, stream: 1 },
					{ item: planks, stream: 2 },
					{ item: log, stream: 3 },
				],
				processes: [{ recipe: 0 }],
				draws: [{ process: 0, item: log, stream: 3 }],
				puts: [{ process: 0, item: planks, stream: 2 }],
			},
		]);
	});

	it("opens a well-formed version-1 Flowsheet in rate mode", async () => {
		const fragment = await version1(
			flowsheet({
				targets: [[0, "1/60"]],
				mode: "rate",
				rateUnit: "second",
			}),
		);
		expect((await decodeBundle(fragment)).flowsheets[0]).toMatchObject({
			mode: "rate",
			rateUnit: "second",
			targets: [
				{
					item: planks,
					amount: Fraction.of(1).dividedBy(Fraction.of(60)),
					stream: 1,
				},
			],
		});
	});

	it("opens a version-1 Recipe with a time per Run, which Flowsheet no longer has, without it", async () => {
		const fragment = await version1(recipe([[0, 1]], [[1, 4]], "5/2"));
		expect((await decodeBundle(fragment)).recipes).toEqual([
			{
				machine: "Crafting Table",
				ingredients: [{ item: log, amount: 1 }],
				outputs: [{ item: planks, amount: 4 }],
			},
		]);
	});

	it("opens a well-formed version-1 Flowsheet with fixed amounts", async () => {
		const fragment = await version1(
			flowsheet({
				streams: [
					[1, 1, "12"],
					[0, 1],
				],
				processes: [[0, "3"]],
			}),
		);
		expect((await decodeBundle(fragment)).flowsheets[0]).toMatchObject({
			streams: [
				{ item: planks, stream: 1, fixed: Fraction.of(12) },
				{ item: log, stream: 1 },
			],
			processes: [{ recipe: 0, fixed: { runs: Fraction.of(3) } }],
		});
	});

	it("opens a well-formed version-1 Flowsheet in rate mode with a Process fixed by an Output", async () => {
		const fragment = await version1(
			flowsheet({
				streams: [
					[1, 1, "1/3"],
					[0, 1],
				],
				processes: [[0, "120", 1]],
				mode: "rate",
			}),
		);
		expect((await decodeBundle(fragment)).flowsheets[0]).toMatchObject({
			streams: [
				{
					item: planks,
					stream: 1,
					fixed: Fraction.of(1).dividedBy(Fraction.of(3)),
				},
				{ item: log, stream: 1 },
			],
			processes: [
				{ recipe: 0, fixed: { output: planks, rate: Fraction.of(120) } },
			],
		});
	});

	it("opens a connection to an Item its Recipe doesn't have, which carries nothing", async () => {
		// The Recipe makes Planks from Logs; this Process also draws Planks.
		const fragment = await version1(
			flowsheet({
				draws: [
					[0, 1],
					[0, 0],
				],
			}),
		);
		expect((await decodeBundle(fragment)).flowsheets[0]?.draws).toEqual([
			{ process: 0, item: log, stream: 1 },
			{ process: 0, item: planks, stream: 1 },
		]);
	});

	it("opens an Ingredient that draws from no Stream, which is gathered (ADR-0010)", async () => {
		const fragment = await version1(
			flowsheet({ streams: [[1, 1]], draws: [] }),
		);
		expect((await decodeBundle(fragment)).flowsheets[0]).toMatchObject({
			streams: [{ item: planks, stream: 1 }],
			draws: [],
			puts: [{ process: 0, item: planks, stream: 1 }],
		});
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
		["a Bundle name that isn't text", { ...flowsheet(), name: 7 }],
		["a Flowsheet name that isn't text", flowsheet({ name: 7 })],
		[
			"a Flowsheet in the format before Flowsheets were graphs",
			{
				...recipe([[0, 1]], [[1, 4]]),
				flowsheets: [
					["Planks", [[1, "8", 1]], [[0, 1, 1, [[0, 1]]]], "total", "minute"],
				],
			},
		],
		[
			"a Stream of an Item not listed",
			flowsheet({ streams: [[2, 1]], targets: [], draws: [], puts: [] }),
		],
		[
			"a Stream numbered 0",
			flowsheet({
				streams: [[1, 0]],
				targets: [],
				processes: [],
				draws: [],
				puts: [],
			}),
		],
		[
			"a Stream number that isn't whole",
			flowsheet({
				streams: [[1, 1.5]],
				targets: [],
				processes: [],
				draws: [],
				puts: [],
			}),
		],
		[
			"a Stream listed twice",
			flowsheet({
				streams: [
					[1, 1],
					[0, 1],
					[1, 1],
				],
			}),
		],
		["a Target of a Stream not listed", flowsheet({ targets: [[2, "8"]] })],
		["a Target amount of 0", flowsheet({ targets: [[0, "0"]] })],
		[
			"a Target amount below 0",
			flowsheet({ targets: [[0, "-1"]], mode: "rate" }),
		],
		["a Target amount that isn't text", flowsheet({ targets: [[0, 8]] })],
		[
			"a Target amount written as a decimal",
			flowsheet({ targets: [[0, "0.5"]], mode: "rate" }),
		],
		[
			"a Target amount not in lowest terms",
			flowsheet({ targets: [[0, "2/4"]], mode: "rate" }),
		],
		[
			"a Target amount that isn't whole in total mode",
			flowsheet({ targets: [[0, "1/2"]] }),
		],
		["a Target without an amount", flowsheet({ targets: [[0]] })],
		["a mode the app doesn't have", flowsheet({ mode: "fast" })],
		[
			"a rate unit the app doesn't have",
			flowsheet({ mode: "rate", rateUnit: "day" }),
		],
		[
			"a fixed amount below 0",
			flowsheet({
				streams: [
					[1, 1, "-1"],
					[0, 1],
				],
			}),
		],
		[
			"a fixed amount that isn't text",
			flowsheet({
				streams: [
					[1, 1, 12],
					[0, 1],
				],
			}),
		],
		[
			"a fixed amount of a Stream that isn't whole in total mode",
			flowsheet({
				streams: [
					[1, 1, "1/2"],
					[0, 1],
				],
			}),
		],
		[
			"a fixed amount of a Stream no Process puts into",
			flowsheet({
				streams: [
					[1, 1],
					[0, 1, "2"],
				],
			}),
		],
		[
			"a fixed Process whose Runs aren't whole",
			flowsheet({ processes: [[0, "3/2"]] }),
		],
		[
			"a Process fixed by an Output in total mode",
			flowsheet({ processes: [[0, "2", 1]] }),
		],
		[
			"a Process in rate mode fixed without an Output, as a Process with its own time per Run was before times went",
			flowsheet({ processes: [[0, "5/4"]], mode: "rate" }),
		],
		[
			"a Process fixed by an Item its Recipe doesn't make",
			flowsheet({ processes: [[0, "2", 0]], mode: "rate" }),
		],
		[
			"a Process fixed by an Item not listed",
			flowsheet({ processes: [[0, "2", 7]], mode: "rate" }),
		],
		["a fixed amount of null", flowsheet({ processes: [[0, null]] })],
		["a Process of a Recipe not listed", flowsheet({ processes: [[1]] })],
		[
			"a Stream that nothing connects to and no Target takes from",
			flowsheet({
				streams: [
					[1, 1],
					[0, 1],
					[0, 5],
				],
			}),
		],
		["a Process without a Recipe", flowsheet({ processes: [[]] })],
		["draws that aren't a list", flowsheet({ draws: 2 })],
		["a connection of a Process not listed", flowsheet({ draws: [[1, 1]] })],
		["a connection of a Stream not listed", flowsheet({ puts: [[0, 2]] })],
		[
			"a connection listed twice",
			flowsheet({
				draws: [
					[0, 1],
					[0, 1],
				],
			}),
		],
		[
			"an Output that goes into two Streams",
			flowsheet({
				streams: [
					[1, 1],
					[0, 1],
					[1, 2],
				],
				puts: [
					[0, 0],
					[0, 2],
				],
			}),
		],
		[
			"an Item without a display name",
			{ items: [["minecraft:log"]], recipes: [] },
		],
		["an empty Item ID", { items: [["", ""]], recipes: [] }],
		["an Item ID of only spaces", { items: [[" ", ""]], recipes: [] }],
		["an Item ID that isn't text", { items: [[7, ""]], recipes: [] }],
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

describe("a URL made before Ingredients could be gathered (ADR-0010)", () => {
	const [log, planks, stick] = [
		"minecraft:oak_log",
		"minecraft:oak_planks",
		"minecraft:stick",
	];
	/** What the first Flowsheet of the Bundle in `fragment` comes to, as the player reads it. */
	const solvedFrom = async (fragment: string) => {
		const bundle = await decodeBundle(fragment);
		const [flowsheet] = bundle.flowsheets;
		if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
		const solution = solve(bundle, flowsheet);
		const amounts = (list: StreamAmount[]) =>
			list.map(({ item, stream, amount }) => [item, stream, `${amount}`]);
		return {
			runs: solution.processes.map(({ runs }) => `${runs}`),
			inputs: amounts(solution.inputs),
			leftovers: amounts(solution.leftovers),
			gathered: solution.gathered,
		};
	};

	// Each fragment was made by the app before this change, and the results
	// are what that app showed for it.
	it.each([
		[
			"the wooden pickaxe and sword, sharing their Streams",
			"1.fZDPasMwDMZfZeisQ-z01OteoTchipeqrYkbh9gjg9F3L1IyNvpnF0no-1n65G-IVS4FtkRwiYN0UzjWbQ79PuUTIADjvTCmMPTlUSs1dv1je875IMN-jF0fvuSlXuY8HUxlhEm6OMri6l2pOJzeduEjCSBRg44ZiRxuWIsniENviP8PaRnJr2CrM1_PUnBZujGQEY4pz-UsUhebsA5BI5CcRW_xx3CD4MA0zeaPkdSGUSvj7YV1rf41itTqPUY1f3a0pughUHMNCVD_97MKMF9v",
			{
				runs: ["1", "1", "1", "2"],
				inputs: [[log, 1, "2"]],
				leftovers: [
					[planks, 1, "1"],
					[stick, 1, "1"],
				],
			},
		],
		[
			"the wooden pickaxe and sword, with a Stream of Sticks each",
			"1.fZDBasMwEER_Jex5D5btU679hd6WJajOJhFWLGMpuFD672VXppSkyUUSO08zI31BKHLNsCeCa5hkWPyp7JMfDzGdAQEY74U5-mnMj1ouYRgfx2tKR5kOcxhG_ylP9bym5WgqIywyhFlqqzelwnTevfuPKIBEDTpmJHLYsx7-QRy2hrSvkI6R2g3s1PO5l4I1tDeQEU4xrfkiUmpN2EzQCCRna7utNaRBcGCa7taPkbSG3dgYnTVWribrM6sHUvfr1PzJ6EzptVVJxUdA_d9bEWD-_gE",
			{
				runs: ["1", "1", "1", "1"],
				inputs: [[planks, 1, "9"]],
				leftovers: [
					[stick, 1, "2"],
					[stick, 2, "3"],
				],
			},
		],
		[
			"the wooden pickaxe and sword in rate mode, making 8 Oak Planks a minute",
			"1.fZDBasMwDIZfZeisQ2z3MHrdK-wmRPFStTNJ7BB7pFD27sNy14513UUIfx_Sb50hFJkybIlgClH6xR_KNvlhN6YjIADjbzCPPg75nuUS-uH-eU1pL3E3h37wJ3nI85qWvVJGWKQPs7RUL9UK8fj06t9GASTq0DAjkcEN1-YPxaBVxf6nOEayF9HVmY9nVbEt3ajICIcxrfldpLSYcBmCaiAZrVbrd-AOwYEyMNDyMVKN0Sx4hqtp9UWZ9re4SK7-Sq3uxyanxOr9fKmXnkL8KALMn18",
			{
				runs: ["3", "1", "7/4", "2"],
				inputs: [
					[planks, 1, "13/2"],
					[log, 1, "2"],
				],
				leftovers: [],
			},
		],
	])(
		"opens %s with the same Runs, Inputs, and Leftovers",
		async (_, fragment, shown) => {
			expect(await solvedFrom(fragment)).toEqual({ ...shown, gathered: [] });
		},
	);
});

describe("a URL made before an Output could go into no Stream (ADR-0012)", () => {
	const [log, planks, sawdust] = [
		"minecraft:oak_log",
		"minecraft:oak_planks",
		"mekanism:sawdust",
	];

	// The app made this fragment before this change: it put the Sawdust a
	// Precision Sawmill makes beside 6 Oak Planks into a Stream of its own.
	const fragment =
		"1.XY6xCsMwDER_pWjWkHTIkK8odBSmmFRpTWQ7RAoZQv-92KZLF6HT3RN3QjCOCiMRxJB42vxsY_bLQ_ILEMDhv7GKT4sWD9Mugl2N8OJT0DiqP567WkUdwsZTWLn9vxWhIafL3R8xiAASddg7h0Q9Dg7pWlThZsmHvpmtoVAT_S9RORigbWW2U6nSHoJl8wJYuu_G4NznCw";

	it("opens with every Output in the Stream it went into, leaving over what that Stream left over", async () => {
		const bundle = await decodeBundle(fragment);
		const [flowsheet] = bundle.flowsheets;
		if (!flowsheet) throw new Error("The Bundle has no Flowsheet");
		const solution = solve(bundle, flowsheet);

		expect(flowsheet.puts).toEqual([
			{ process: 0, item: planks, stream: 1 },
			{ process: 0, item: sawdust, stream: 1 },
		]);
		expect(solution.gathered).toEqual([
			{ process: 0, item: log, amount: Fraction.of(1) },
		]);
		expect(solution.leftovers).toEqual([
			{ item: sawdust, stream: 1, amount: Fraction.of(1) },
		]);
		expect(solution.outputLeftovers).toEqual([]);
	});
});

describe("the link Copy link copies", () => {
	it("is in version 3 when that is shorter, and opens as the Bundle in the address bar", async () => {
		const bundle = smeltery(100);
		const address = await encodeBundle(bundle);

		const link = await linkFragment(address);

		expect(link).toMatch(/^3\./);
		expect(link.length).toBeLessThan(address.length / 2);
		expect(await decodeBundle(link)).toEqual(bundle);
	});

	it("is in the address bar's version when version 3 can't hold the Bundle", async () => {
		const sameRecipes: Bundle = {
			...brass,
			recipes: Array.from({ length: 20000 }, () => mixing),
		};
		const address = await encodeBundle(sameRecipes);

		expect(await linkFragment(address)).toBe(address);
	});

	it("is made from a link of any version", async () => {
		const link = await linkFragment(`3.${encodeV3(brass)}`);

		expect(await decodeBundle(link)).toEqual(brass);
	});
});

describe("the address bar after a link opens", () => {
	it("shows a version-3 link in version 2, which opens as the same Bundle", async () => {
		const bundle = smeltery(20);

		const address = await addressFragment(`3.${encodeV3(bundle)}`);

		expect(address).toBe(await encodeBundle(bundle));
	});

	it("keeps a link in another version as it is", async () => {
		const address = await encodeBundle(brass);

		expect(await addressFragment(address)).toBe(address);
	});

	it("can't show a version-3 link that was changed", async () => {
		const link = `3.${encodeV3(brass)}`;

		await expect(addressFragment(`${link.slice(0, -3)}AAA`)).rejects.toThrow(
			DecodeError,
		);
	});
});
