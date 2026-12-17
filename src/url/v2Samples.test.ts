import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { Fraction } from "../fraction";
import { decodeBundle } from "./codec";

// Samples of URL format version 2 (ADR-0004, ADR-0015).
//
// Each fragment is literal text the app wrote, and the Bundle beside it is
// what the fragment opens as. The first release that has version 2 freezes it.
// Before that release, the format can change in place, and the fragments here
// with it: update this note when the release is out. From then on:
//
// - Never change or remove a fragment here.
// - When the internal representation of a Bundle changes, update the
//   version-2 decoder (`v2.ts`) and the expected Bundles here, so the same
//   fragments open as the same Bundles in the new representation.
// - When the format itself changes, write it as a new format version with its
//   own decoder and its own samples, as `v1Samples.test.ts` says.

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

const samples: { title: string; fragment: string; bundle: Bundle }[] = [
	// A named Bundle with Tags: two whose names can be made from their IDs, one
	// of which no Recipe uses, one without a name and without Items, and one
	// named in Korean and counted in mB. An Ingredient that is a Tag and
	// draws from Streams of two Items, one that is gathered, and a Recipe with a
	// Tag and one of its Items, both drawing from the same Stream. A draw whose
	// Item isn't in its Tag, and a draw of a Tag its Recipe doesn't have, which
	// carry nothing. Separate Streams of one Item, and an empty Flowsheet.
	{
		title: "Any planks",
		fragment:
			"2.bY69TsMwFEbvtZ0g9Smiy-qhUhEDG_ACSCAxVFXkhLSN6iaVk6piQ2xIHcoEUxcGFoYODDwTCe-AbPpL68Xyufc7n9t0nt0HI62yQUGyTcM0S2KjuuVZrgahznskt1gxMuM42cNRauJ-uJL8cxzAS82hSZnGg123MibRe9ZCq4g6sk2XFqVZL7hRkU5I0pVJ4rRI8yy4VpNhqrVbO97E17VbTOe9Iiz7qgyjscl2Z5M8v0sy1-hS3XHy56zns3r-XD2-Vh-fwc90Vs9nJOnWrQfrf9cvi-ptagM2c-Gw9ZCk6v2pmj58fy2crkWSWs0mSTo9oU4HBAACInK0BwCQAxMM0UfW4EwI4VsKgAwAGGwdBrgeIGeAPuOIDXt7vudzTxxZK0O-CnBAhqu4KxTcY2DLBSDjAhhyD3CzAegtX78",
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
		fragment:
			"2.bU_LTttQEJ0ZPyLnK6xZXzW2aRpgCZWqSu0GVUJqFEU3ZghW3Ovq2oZu-x8s6B-gfhWq-Ih2jBFFMIv7mHPmnDNLZrPkb5WT0tvz7tDbq3XlG8eGSy-2k8PS9-2FnK1fIvLju_hKXClr12-30rH5T0m5r_W9nLVd4-QluXLb5jn3ynbin3Vqe2m10dSduMc8T_CmL3ev5djUTbnjlVnysa5TuW16eiFSt2z4qK936akdumz4WKeU8MVuak35WeqHFJ_spU0_iBNvu8armgre_75J73_d_rn9yYZPxuXS932rMY7UN23O04-adGWWi7nJizdzHXyyHFjtEC-f7bHhjA3PZwUbXsxyvfJi7-383WL_YJZnmaKFHvlILbKMVyuYAFIQEiEhAiIFqAVj0TQKYYp4N0kwQSICohjjBDEhxK8314gJINDjABIBIACN31GJYAIQKhxhQFEUIIU4GikbAeJA3YcZIsCQAkDCgIJpNNCiOIYh4YPNv8df",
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
];

describe("a sample URL in format version 2", () => {
	it.each(samples)(
		"opens $title as the same Bundle",
		async ({ fragment, bundle }) => {
			expect(await decodeBundle(fragment)).toEqual(bundle);
		},
	);
});
