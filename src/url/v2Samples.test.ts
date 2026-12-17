import { describe, expect, it } from "vitest";
import type { Bundle, Item, Recipe, Tag } from "../bundle";
import { Fraction } from "../fraction";
import { decodeBundle } from "./codec";

// Samples of URL format version 2 (ADR-0004, ADR-0015), in both its modes:
// `d`, which the address bar holds, and `m`, which Copy link writes.
//
// Each fragment is literal text the app wrote, and the Bundle beside it is
// what the fragment opens as. The first release that has version 2 freezes it,
// both modes, with every number in the model of the mode for links. Before
// that release, the format can change in place, and the fragments here with
// it: update this note when the release is out. From then on:
//
// - Never change or remove a fragment here. In the mode for links, one bit
//   read differently ruins everything after it, so any change to its model
//   (`v2/`), however small, breaks these fragments. The same goes for
//   `nameFromId` in `v2.ts`, which both modes share.
// - When the internal representation of a Bundle changes, update the
//   version-2 decoders (`v2.ts`, `v2/`) only where they build the Bundle, and
//   the expected Bundles here, so the same fragments open as the same Bundles
//   in the new representation.
// - When the format itself changes, write it as a new format version with its
//   own decoder and its own samples, as `v1Samples.test.ts` says.
//
// These samples must open the same in every browser, as they do in Node: the
// mode for links uses only arithmetic that every browser does alike
// (`v2/coder.ts`).

const oakLog = "minecraft:oak_log";
const spruceLog = "minecraft:spruce_log";
const birchPlanks = "minecraft:birch_planks";
const oakPlanks = "minecraft:oak_planks";
const sprucePlanks = "minecraft:spruce_planks";
const stick = "minecraft:stick";
const barrel = "minecraft:barrel";
const slab = "minecraft:oak_slab";
const planks = "#minecraft:planks";
const logs = "#minecraft:logs_that_burn";
const slabs = "#minecraft:wooden_slabs";
const fuel = "#fuel";

const rawIron = "minecraft:raw_iron";
const crushedIron = "create:crushed_raw_iron";
const experience = "create:experience_nugget";
const ironNugget = "minecraft:iron_nugget";
const redstone = "minecraft:redstone";
const ironIngot = "minecraft:iron_ingot";
const water = "minecraft:water";
const lava = "minecraft:lava";
const moltenIron = "molten_iron";
const bucket = "minecraft:bucket";
const ironBlock = "minecraft:iron_block";

/** The amount `Fraction.toString` writes as `text`, such as `5/2`. */
function fraction(text: string): Fraction {
	const parsed = Fraction.parse(text);
	if (!parsed) throw new Error(`${text} isn't written as a Fraction`);
	return parsed;
}

/**
 * A Bundle like the start of the vanilla Preset, sorted as `scripts/presets/`
 * sorts it, so that the model guesses by analogy: Items of seven woods, the
 * same Recipes for each, Tags alike, a Machine with a Chance Output, an Item
 * whose ID isn't in Latin letters, a Default Recipe, and a Flowsheet.
 */
function woods(): Bundle {
	const kinds = ["acacia", "birch", "cherry", "dark_oak", "jungle", "oak"];
	/** What each wood's Planks make: how many Planks, and how many it makes. */
	const shapes: [shape: string, planks: number, makes: number][] = [
		["button", 1, 1],
		["door", 6, 3],
		["fence", 4, 3],
		["pressure_plate", 2, 1],
		["slab", 3, 6],
		["stairs", 6, 4],
		["trapdoor", 6, 2],
	];
	const id = (name: string) => `minecraft:${name}`;
	const ids = [
		...kinds.flatMap((kind) =>
			["log", "planks", ...shapes.map(([shape]) => shape)].map((shape) =>
				id(`${kind}_${shape}`),
			),
		),
		id("stick"),
		"나무:톱밥",
	].sort();
	const items: Item[] = ids.map((itemId) => ({
		id: itemId,
		name: itemId === "나무:톱밥" ? "톱밥" : nameOf(itemId),
		unit: "pieces",
	}));
	const tags: Tag[] = [
		{
			id: "#minecraft:logs",
			name: "Logs",
			unit: "pieces",
			items: kinds.map((kind) => id(`${kind}_log`)),
		},
		{
			id: "#minecraft:planks",
			name: "Planks",
			unit: "pieces",
			items: kinds.map((kind) => id(`${kind}_planks`)),
		},
		{
			id: "#minecraft:wooden_slabs",
			name: "Wooden Slabs",
			unit: "pieces",
			items: kinds.map((kind) => id(`${kind}_slab`)),
		},
	];
	const crafting: Recipe[] = [
		...kinds.flatMap((kind): Recipe[] => [
			{
				machine: "Crafting Table",
				ingredients: [{ item: id(`${kind}_log`), amount: 1 }],
				outputs: [{ item: id(`${kind}_planks`), amount: 4 }],
			},
			...shapes.map(
				([shape, planks, makes]): Recipe => ({
					machine: "Crafting Table",
					ingredients: [
						{ item: id(`${kind}_planks`), amount: planks },
						...(shape === "fence" ? [{ item: id("stick"), amount: 2 }] : []),
					],
					outputs: [{ item: id(`${kind}_${shape}`), amount: makes }],
				}),
			),
		]),
		{
			machine: "Crafting Table",
			ingredients: [{ tag: "#minecraft:planks", amount: 2 }],
			outputs: [{ item: id("stick"), amount: 4 }],
		},
	];
	const sawing = kinds.map(
		(kind): Recipe => ({
			machine: "Cutting",
			ingredients: [{ item: id(`${kind}_log`), amount: 1 }],
			outputs: [
				{ item: id(`${kind}_planks`), amount: 6 },
				{ item: "나무:톱밥", amount: 1, chance: 12.5 },
			],
		}),
	);
	const recipes = [...crafting, ...sawing];
	const oakPlanks = id("oak_planks");
	const oakStairs = id("oak_stairs");
	const sawOak = recipes.findIndex(
		(recipe) =>
			recipe.machine === "Cutting" && recipe.outputs[0]?.item === oakPlanks,
	);
	const makeStairs = recipes.findIndex(
		(recipe) => recipe.outputs[0]?.item === oakStairs,
	);
	return {
		name: "Woodworking",
		items: items.map((item) =>
			item.id === oakPlanks ? { ...item, chosenRecipe: sawOak } : item,
		),
		tags,
		recipes,
		flowsheets: [
			{
				name: "Stairs",
				mode: "rate",
				rateUnit: "minute",
				streams: [
					{ item: oakStairs, stream: 1 },
					{ item: oakPlanks, stream: 1 },
				],
				targets: [{ item: oakStairs, stream: 1, amount: fraction("8") }],
				processes: [{ recipe: makeStairs }, { recipe: sawOak }],
				draws: [{ process: 0, item: oakPlanks, stream: 1 }],
				puts: [
					{ process: 0, item: oakStairs, stream: 1 },
					{ process: 1, item: oakPlanks, stream: 1 },
				],
			},
		],
	};
}

/** The name made from a Minecraft ID, such as "Oak Planks". */
function nameOf(id: string): string {
	return (id.split(":").at(-1) ?? "")
		.split("_")
		.map((word) => (word[0] ?? "").toUpperCase() + word.slice(1))
		.join(" ");
}

const samples: { title: string; fragments: string[]; bundle: Bundle }[] = [
	// A named Bundle with Tags: two whose names can be made from their IDs, one
	// of which no Recipe uses, one without a name and without Items, and one
	// named in Korean and counted in mB. An Ingredient that is a Tag and
	// draws from Streams of two Items, one that is gathered, and a Recipe with a
	// Tag and one of its Items, both drawing from the same Stream. A draw whose
	// Item isn't in its Tag, and a draw of a Tag its Recipe doesn't have, which
	// carry nothing. Separate Streams of one Item, and an empty Flowsheet.
	{
		title: "Any planks",
		fragments: [
			"2.dbY69TsMwFEbvtZ0g9Smiy-qhUhEDG_ACSCAxVFXkhLSN6iaVk6piQ2xIHcoEUxcGFoYODDwTCe-AbPpL68Xyufc7n9t0nt0HI62yQUGyTcM0S2KjuuVZrgahznskt1gxMuM42cNRauJ-uJL8cxzAS82hSZnGg123MibRe9ZCq4g6sk2XFqVZL7hRkU5I0pVJ4rRI8yy4VpNhqrVbO97E17VbTOe9Iiz7qgyjscl2Z5M8v0sy1-hS3XHy56zns3r-XD2-Vh-fwc90Vs9nJOnWrQfrf9cvi-ptagM2c-Gw9ZCk6v2pmj58fy2crkWSWs0mSTo9oU4HBAACInK0BwCQAxMM0UfW4EwI4VsKgAwAGGwdBrgeIGeAPuOIDXt7vudzTxxZK0O-CnBAhqu4KxTcY2DLBSDjAhhyD3CzAegtX78",
			"2.mHJs0APk8KsTSPlZX_b8nsuzN0aLD_JJhzu7OrrCN9Cc9pumy456Q3AO_BOZLITJUoJOd3Dc7_IcaHm46XcY7sBEGqi_QprPgkZNavu_uByMy9_aa4AfHerbnrqv6lBbVNIy7ehy-DFDR0h8U1HXMsxqH8pi6dGymqvwi2l1BnSp8XmMQtui6XyHgTffIAx5aKKkTvKRCDGmb9prtypoNbp9_PPJNRVhgDB4rsKXYqBLmVkKCngoB603CiP1OG0PHYGso99REeH_Pmoy4a8dGyqdrC50fWLqwGd4w",
		],
		bundle: {
			name: "Any planks",
			items: [
				{ id: oakLog, name: "Oak Log", unit: "pieces" },
				{ id: spruceLog, name: "", unit: "pieces" },
				{ id: birchPlanks, name: "자작나무 판자", unit: "pieces" },
				{ id: oakPlanks, name: "Oak Planks", unit: "pieces", chosenRecipe: 1 },
				{ id: sprucePlanks, name: "Spruce Planks", unit: "pieces" },
				{ id: stick, name: "Stick", unit: "pieces", chosenRecipe: 0 },
				{ id: barrel, name: "Wooden barrel", unit: "pieces" },
				{ id: slab, name: "Oak Slab", unit: "pieces" },
			],
			tags: [
				{
					id: planks,
					name: "Planks",
					unit: "pieces",
					items: [oakPlanks, sprucePlanks, birchPlanks],
				},
				{
					id: logs,
					name: "Logs That Burn",
					unit: "pieces",
					items: [spruceLog, oakLog],
				},
				{ id: slabs, name: "", unit: "pieces", items: [] },
				{ id: fuel, name: "연료", unit: "mB", items: [stick] },
			],
			recipes: [
				{
					machine: "Crafting Table",
					ingredients: [{ tag: planks, amount: 2 }],
					outputs: [{ item: stick, amount: 4 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: oakLog, amount: 1 }],
					outputs: [{ item: oakPlanks, amount: 4 }],
				},
				{
					machine: "Precision Sawmill",
					ingredients: [{ item: spruceLog, amount: 1 }],
					outputs: [{ item: sprucePlanks, amount: 6 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [
						{ item: oakPlanks, amount: 6 },
						{ tag: planks, amount: 1 },
						{ tag: slabs, amount: 2 },
					],
					outputs: [{ item: barrel, amount: 1 }],
				},
			],
			flowsheets: [
				{
					name: "Barrels",
					mode: "total",
					rateUnit: "minute",
					streams: [
						{ item: barrel, stream: 1 },
						{ item: oakPlanks, stream: 1 },
						{ item: stick, stream: 1 },
						{ item: sprucePlanks, stream: 2 },
						{ item: slab, stream: 1 },
						{ item: oakPlanks, stream: 3 },
					],
					targets: [
						{ item: barrel, stream: 1, amount: fraction("3") },
						{ item: stick, stream: 1, amount: fraction("300") },
					],
					processes: [
						{ recipe: 3 },
						{ recipe: 0 },
						{ recipe: 1 },
						{ recipe: 2 },
						{ recipe: 1 },
					],
					draws: [
						{ process: 0, item: oakPlanks, stream: 1 },
						{ process: 0, item: oakPlanks, stream: 1, tag: planks },
						{ process: 0, item: slab, stream: 1, tag: slabs },
						{ process: 1, item: sprucePlanks, stream: 2, tag: planks },
						{ process: 1, item: oakPlanks, stream: 3, tag: planks },
						{ process: 1, item: stick, stream: 1, tag: fuel },
					],
					puts: [
						{ process: 0, item: barrel, stream: 1 },
						{ process: 1, item: stick, stream: 1 },
						{ process: 2, item: oakPlanks, stream: 1 },
						{ process: 3, item: sprucePlanks, stream: 2 },
						{ process: 4, item: oakPlanks, stream: 3 },
					],
				},
				{
					name: "",
					mode: "total",
					rateUnit: "minute",
					streams: [],
					targets: [],
					processes: [],
					draws: [],
					puts: [],
				},
				{
					name: "막대기",
					mode: "total",
					rateUnit: "second",
					streams: [{ item: stick, stream: 1 }],
					targets: [{ item: stick, stream: 1, amount: fraction("64") }],
					processes: [{ recipe: 0 }],
					draws: [],
					puts: [{ process: 0, item: stick, stream: 1 }],
				},
			],
		},
	},
	// An unnamed Bundle without Tags. Items counted in mB, an Item ID that
	// isn't a Minecraft ID, Default Recipes the player chose, Chance Outputs
	// with two chances and an Item twice, a Recipe without Ingredients, and
	// amounts above 127. A Flowsheet in rate mode per hour and one in total mode,
	// with fixed Streams and Processes, some at 0, rates that are fractions, and
	// a Loop.
	{
		title: "Iron",
		fragments: [
			"2.dbU_LTttQEJ0ZPyLnK6xZXzW2aRpgCZWqSu0GVUJqFEU3ZghW3Ovq2oZu-x8s6B-gfhWq-Ih2jBFFMIv7mHPmnDNLZrPkb5WT0tvz7tDbq3XlG8eGSy-2k8PS9-2FnK1fIvLju_hKXClr12-30rH5T0m5r_W9nLVd4-QluXLb5jn3ynbin3Vqe2m10dSduMc8T_CmL3ev5djUTbnjlVnysa5TuW16eiFSt2z4qK936akdumz4WKeU8MVuak35WeqHFJ_spU0_iBNvu8armgre_75J73_d_rn9yYZPxuXS932rMY7UN23O04-adGWWi7nJizdzHXyyHFjtEC-f7bHhjA3PZwUbXsxyvfJi7-383WL_YJZnmaKFHvlILbKMVyuYAFIQEiEhAiIFqAVj0TQKYYp4N0kwQSICohjjBDEhxK8314gJINDjABIBIACN31GJYAIQKhxhQFEUIIU4GikbAeJA3YcZIsCQAkDCgIJpNNCiOIYh4YPNv8df",
			"2.mF1Z8a9LKRsCw7pIdze2FopJsS4bSP3ofJtKBT5DMtjSyP-Ha7Mn26weyysbu2Cfx8yPNcTN-J6ozN8r-24RTi4odbX8Had9wpUDwU3f72hAtTgVd2a-zQo2GdZ1AJ9I4vaSWmS_3ZdwP-IW73ZK64qptmw0eaO-iPAcfBWwmn6LCOJHID7mvdcUsuUWTUnb6j5ViQs7Vled4CEFIlyf9AJZMkdN1ybvoX-dgG0pmfkZAXOBhabOGhYC8bBmF4HJQHWRCr7hmpBS2W1T6QpIffwmT3SatYFfdJQx6jyJI8IlcRVJ0yubTL8Ja4XdiiS8YvMvUCVA6wDq7mvIDfqx-7Ac0QPrwgXd5WnigMw",
		],
		bundle: {
			name: "",
			items: [
				{ id: rawIron, name: "Raw Iron", unit: "pieces" },
				{ id: crushedIron, name: "Crushed Raw Iron", unit: "pieces" },
				{ id: experience, name: "", unit: "pieces" },
				{ id: ironNugget, name: "철 조각", unit: "pieces", chosenRecipe: 1 },
				{ id: redstone, name: "Redstone Dust", unit: "pieces" },
				{ id: ironIngot, name: "Iron Ingot", unit: "pieces", chosenRecipe: 6 },
				{ id: water, name: "Water", unit: "mB" },
				{ id: lava, name: "", unit: "mB" },
				{ id: moltenIron, name: "Molten Iron", unit: "mB", chosenRecipe: 3 },
				{ id: bucket, name: "Bucket", unit: "pieces" },
				{ id: ironBlock, name: "Block of Iron", unit: "pieces" },
			],
			tags: [],
			recipes: [
				{
					machine: "Crushing Wheels",
					ingredients: [{ item: rawIron, amount: 1 }],
					outputs: [
						{ item: crushedIron, amount: 1 },
						{ item: experience, amount: 1, chance: 75 },
					],
				},
				{
					machine: "Bulk Washing",
					ingredients: [
						{ item: crushedIron, amount: 1 },
						{ item: water, amount: 1000 },
					],
					outputs: [
						{ item: ironNugget, amount: 9 },
						{ item: ironNugget, amount: 2, chance: 12.5 },
						{ item: redstone, amount: 1, chance: 75 },
					],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: ironNugget, amount: 9 }],
					outputs: [{ item: ironIngot, amount: 1 }],
				},
				{
					machine: "Melter",
					ingredients: [{ item: ironIngot, amount: 1 }],
					outputs: [{ item: moltenIron, amount: 90 }],
				},
				{
					machine: "Lava Generator",
					ingredients: [],
					outputs: [{ item: lava, amount: 20000 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: ironIngot, amount: 9 }],
					outputs: [{ item: ironBlock, amount: 1 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: ironBlock, amount: 1 }],
					outputs: [{ item: ironIngot, amount: 9 }],
				},
			],
			flowsheets: [
				{
					name: "Washing",
					mode: "rate",
					rateUnit: "hour",
					streams: [
						{ item: ironIngot, stream: 1, fixed: fraction("1/3") },
						{ item: ironNugget, stream: 1 },
						{ item: crushedIron, stream: 1 },
						{ item: experience, stream: 1, fixed: fraction("0") },
						{ item: redstone, stream: 1 },
					],
					targets: [{ item: ironIngot, stream: 1, amount: fraction("5/2") }],
					processes: [
						{ recipe: 2 },
						{ recipe: 1, fixed: { output: redstone, rate: fraction("7/12") } },
						{
							recipe: 0,
							fixed: { output: crushedIron, rate: fraction("123456789/1000") },
						},
					],
					draws: [
						{ process: 0, item: ironNugget, stream: 1 },
						{ process: 1, item: crushedIron, stream: 1 },
					],
					puts: [
						{ process: 0, item: ironIngot, stream: 1 },
						{ process: 1, item: ironNugget, stream: 1 },
						{ process: 1, item: redstone, stream: 1 },
						{ process: 2, item: crushedIron, stream: 1 },
						{ process: 2, item: experience, stream: 1 },
					],
				},
				{
					name: "Blocks",
					mode: "total",
					rateUnit: "minute",
					streams: [
						{ item: ironBlock, stream: 1, fixed: fraction("20") },
						{ item: ironIngot, stream: 1 },
					],
					targets: [{ item: ironBlock, stream: 1, amount: fraction("1") }],
					processes: [
						{ recipe: 5 },
						{ recipe: 6, fixed: { runs: fraction("0") } },
						{ recipe: 6, fixed: { runs: fraction("200") } },
					],
					draws: [
						{ process: 0, item: ironIngot, stream: 1 },
						{ process: 1, item: ironBlock, stream: 1 },
					],
					puts: [
						{ process: 0, item: ironBlock, stream: 1 },
						{ process: 1, item: ironIngot, stream: 1 },
						{ process: 2, item: ironIngot, stream: 1 },
					],
				},
			],
		},
	},
	{
		title: "Woodworking",
		fragments: [
			"2.dzZLPTtwwEMYdLzIt5YB6pUXIvaZbQG1BXMqfJ6BQcYhWyOtkQ5o0XjlZoV574Bl4AW4cQOKtVn0H5GSS3a7HKumpYyme_b7xxL_MBvxcqfBK6TTJY-4H_EeSR1KLUbkvpJCJuBhOylLl3LedUCmN6aMolxFmZCrG5HEm8rRAHR0VxURHpqREWxaZGKJ6KRKN9iy1GFs3HyZaXmKoteGot0FrfZGzVhFMMNyUdYEFCbLNWBsooryMtP6JMYLjOmFTgrGICTLC2ThuUKiwSBvdRgUHZQ2FTi-USDHa1nOfsolba5G5NRDqmefmbmss8pljs7ceSv99ksdZhLGD4zphc4OxSA0ywtw4bmKosHgb3aYFB2V1DBmdLz5abKqOgf5llugYHRN0Dq8oE5lyn09_3UzvHvd_Xz9M72_5wA_4sfGTPN48E8PMvPl4Uprflflu1iFTsXnXnNKizGlXSoVRXt23MB0GfrC90_9kep3W1zXpHh8MyC7pGl4TtOP-T0Gr6HzJKuAYo4SEkhCyRgn5egLJwRdI-u8hebMOycpLQkjw2oTnsSVKe4x1SoD4xTKljFK68sydytHp2eHRh623G69Wl7xez_R79s682er-rby59b_HH_9ZxhirRnVePb_B2KhZH7c9Q9P_XAEatic",
			"2.mBvA6d0AdKXbK9l1ttiLU16fFuCtX30f9tHiAM4oMv10bVCKiZjef77XddYT8-_KphTKag-Un03CnqPXB39bsZqgpJRiJcNvtx029Qg5r-bACdXLVsAxpxv7K_Nn8aBO4qQTzCn7Vr4PTTTFZ17G72bhAI6zbO5-czG6rbrpOi6c308C8uRYnSr9V7drEBoS-tSQ0HC-di6NpTxLmPzDBKpNWpqJmtO8L_qAb8nVwhMDkRsh-_bh2JXBa2sNGctU0ojZ3GU4tVNJxNo8gWP4hCA-7YgVyHI85gST5mH134Y0AhwfISmfwpiG3quDq3bvNxyOrmArh51fFPhKUhc188GTHYhuxSA",
		],
		bundle: woods(),
	},
];

describe("a sample URL in format version 2", () => {
	it.each(
		samples.flatMap(({ title, fragments, bundle }) =>
			fragments.map((fragment) => ({
				title,
				mode: fragment[2],
				fragment,
				bundle,
			})),
		),
	)(
		"opens $title, in mode $mode, as the same Bundle",
		async ({ fragment, bundle }) => {
			expect(await decodeBundle(fragment)).toEqual(bundle);
		},
	);
});
