import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { Fraction } from "../fraction";
import { decodeBundle } from "./codec";

// Frozen samples of URL format version 1 (ADR-0004).
//
// Each fragment is literal text the app wrote, and the Bundle beside it is
// what the fragment opens as. A released URL must keep opening, so:
//
// - Never change or remove a fragment here.
// - When the internal representation of a Bundle changes, update the
//   version-1 decoder (`v1.ts`) and the expected Bundles here, so the same
//   fragments open as the same Bundles in the new representation.
// - When the format itself changes, write it as a new format version with its
//   own decoder (a module beside `v1.ts`, listed in `codec.ts`) and its own
//   frozen samples. Version 1 and these samples stay as they are.

const log = "minecraft:oak_log";
const planks = "minecraft:oak_planks";
const stick = "minecraft:stick";
const pickaxe = "minecraft:wooden_pickaxe";
const sword = "minecraft:wooden_sword";
const rawIron = "minecraft:raw_iron";
const crushedIron = "create:crushed_raw_iron";
const experienceNugget = "create:experience_nugget";
const ironNugget = "minecraft:iron_nugget";
const redstone = "minecraft:redstone";
const ironIngot = "minecraft:iron_ingot";
const water = "minecraft:water";
const waterBucket = "minecraft:water_bucket";
const bucket = "minecraft:bucket";
const ironChunk = "iron_chunk";
const moltenIron = "molten_iron";
const sapling = "minecraft:oak_sapling";
const boneMeal = "minecraft:bone_meal";
const seeds = "minecraft:wheat_seeds";
const bone = "minecraft:bone";
const copper = "minecraft:copper_ingot";
const zinc = "create:zinc_ingot";
const rawZinc = "create:raw_zinc";
const brass = "create:brass_ingot";
const ironSheet = "create:iron_sheet";
const copperSheet = "create:copper_sheet";

/** The amount `Fraction.toString` writes as `text`, such as `5/2`. */
function fraction(text: string): Fraction {
	const parsed = Fraction.parse(text);
	if (!parsed) throw new Error(`${text} isn't written as a Fraction`);
	return parsed;
}

const samples: { title: string; fragment: string; bundle: Bundle }[] = [
	// A named Bundle. Items with and without display names. Several
	// Flowsheets, named and unnamed. Targets in total mode, and in rate mode
	// at a rate per hour that is a fraction. Separate Streams of one Item
	// (Stick 1 and Stick 2). Streams no Process puts into, which gather Input,
	// and an Ingredient that draws from no Stream (gathered, ADR-0010).
	{
		title: "Wooden tools",
		fragment:
			"1.fZHLasMwEEV_xdz1QCXH3XjbbaGBFLoQIqiOkhg_ZCyFFEr_vejhxm7jbvzQHN05Gn2iV51GiTdjDrrPnDGtBaF2urMohUBX97oa1dGVRjX71pxAeFFN9mxOkPS7PrSqb2xCtvFnSVlXVw0Iu_Be1q5BYj_UVaM-NGiy2qaFu7S9mvEAAqQkjLqqBx3NnzxV96fsVb23GiQEIy4lCcGpkP7jDsIpD0j-H7KRJPIEbnzmepYHY9MigJJwbM3VnrV2UTMdLlP9IUtniakUtpDg4TnFMAJHWEWOqCpJeCNPscT4NRY8o8TSmRGb5frKJlTgjFMtyA_54uK8d3pQo3I6Cxdm1-Xm8T-K_K8iX1UsUsakc1-0WBG9mc2d2G1sjw-zgc2HFbl80Wne_XaL8JMA4WwuI6T8-gY",
		bundle: {
			name: "Wooden tools",
			items: [
				{ id: log, name: "Oak Log", unit: "pieces" },
				{ id: planks, name: "Oak Planks", unit: "pieces" },
				{ id: stick, name: "Stick", unit: "pieces" },
				{ id: pickaxe, name: "Wooden Pickaxe", unit: "pieces" },
				{ id: sword, name: "", unit: "pieces" },
			],
			tags: [],
			recipes: [
				{
					machine: "Crafting Table",
					ingredients: [{ item: log, amount: 1 }],
					outputs: [{ item: planks, amount: 4 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: planks, amount: 2 }],
					outputs: [{ item: stick, amount: 4 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [
						{ item: planks, amount: 3 },
						{ item: stick, amount: 2 },
					],
					outputs: [{ item: pickaxe, amount: 1 }],
				},
				{
					machine: "Crafting Table",
					ingredients: [
						{ item: planks, amount: 2 },
						{ item: stick, amount: 1 },
					],
					outputs: [{ item: sword, amount: 1 }],
				},
			],
			flowsheets: [
				{
					name: "Pickaxe and sword",
					mode: "total",
					rateUnit: "minute",
					targets: [
						{ item: pickaxe, stream: 1, amount: Fraction.of(1) },
						{ item: sword, stream: 1, amount: Fraction.of(2) },
					],
					streams: [
						{ item: pickaxe, stream: 1 },
						{ item: sword, stream: 1 },
						{ item: planks, stream: 1 },
						{ item: stick, stream: 1 },
					],
					processes: [
						{ recipe: 2 },
						{ recipe: 3 },
						{ recipe: 1 },
						{ recipe: 0 },
					],
					draws: [
						{ process: 0, item: planks, stream: 1 },
						{ process: 0, item: stick, stream: 1 },
						{ process: 1, item: planks, stream: 1 },
						{ process: 1, item: stick, stream: 1 },
						{ process: 2, item: planks, stream: 1 },
					],
					puts: [
						{ process: 0, item: pickaxe, stream: 1 },
						{ process: 1, item: sword, stream: 1 },
						{ process: 2, item: stick, stream: 1 },
						{ process: 3, item: planks, stream: 1 },
					],
				},
				{
					name: "Separate Sticks",
					mode: "total",
					rateUnit: "minute",
					targets: [
						{ item: pickaxe, stream: 1, amount: Fraction.of(1) },
						{ item: sword, stream: 1, amount: Fraction.of(1) },
					],
					streams: [
						{ item: pickaxe, stream: 1 },
						{ item: sword, stream: 1 },
						{ item: planks, stream: 1 },
						{ item: stick, stream: 1 },
						{ item: stick, stream: 2 },
					],
					processes: [
						{ recipe: 2 },
						{ recipe: 3 },
						{ recipe: 1 },
						{ recipe: 1 },
					],
					draws: [
						{ process: 0, item: planks, stream: 1 },
						{ process: 0, item: stick, stream: 1 },
						{ process: 1, item: planks, stream: 1 },
						{ process: 1, item: stick, stream: 2 },
						{ process: 2, item: planks, stream: 1 },
						{ process: 3, item: planks, stream: 1 },
					],
					puts: [
						{ process: 0, item: pickaxe, stream: 1 },
						{ process: 1, item: sword, stream: 1 },
						{ process: 2, item: stick, stream: 1 },
						{ process: 3, item: stick, stream: 2 },
					],
				},
				{
					name: "",
					mode: "rate",
					rateUnit: "hour",
					targets: [{ item: pickaxe, stream: 1, amount: fraction("5/2") }],
					streams: [
						{ item: pickaxe, stream: 1 },
						{ item: planks, stream: 1 },
						{ item: stick, stream: 1 },
						{ item: log, stream: 1 },
					],
					processes: [{ recipe: 2 }, { recipe: 1 }, { recipe: 0 }],
					draws: [
						{ process: 0, item: planks, stream: 1 },
						{ process: 0, item: stick, stream: 1 },
						{ process: 1, item: planks, stream: 1 },
						{ process: 2, item: log, stream: 1 },
					],
					puts: [
						{ process: 0, item: pickaxe, stream: 1 },
						{ process: 1, item: stick, stream: 1 },
						{ process: 2, item: planks, stream: 1 },
					],
				},
			],
		},
	},
	// A Bundle name and a display name in Korean. Item IDs that aren't
	// Minecraft IDs, on Items no Recipe uses. Items counted in mB. Recipes
	// with several Outputs, with Chance Outputs (one at 12.5%), and with no
	// Ingredients. Default Recipes of Items in pieces and in mB. Outputs that
	// go into no Stream (left over, ADR-0012). Two Processes putting into one
	// Stream, in rate mode at a rate per second.
	{
		title: "Iron",
		fragment:
			"1.dZLbSgMxEIZfZZkrhUF3t9ZDL62IXigiQi9CKHE7tsFsVrJZqoigb6JvUBRfqvgQMsnWtlCvNpn55vD_2WewqiTowc_nezKfvc6_vgFBeypr6AkBpbZUOHXne05Nh9pVFhCu1TQ556NEAYUj5alXuKae0Gi4gq2m6fGBnCZb0NA24zH5RX45gKuWSd7n52M2n70B2sYYzNZpR6PaV5b-6aPtuNowY6o8OUAYtN_yGHBvAzK8bYr7TUuux8OoYtLYe0BgR5J-uISayniyCy8uwi26FsZKieCo0A8Uje6zf9qOk8GEyNSAQqSYSYlCZEF7jhkedCVHYKAiu3Wq7Da0CKMdPJIo9jDDLN9p4T4vzvSNujXEdHeFDshZVVNy1RhDT4CCU_uYpWkas-eeyuTEKW25-KAtbgkUhxxgOXemmtYTIh8VBT8uw3sGOZ0gI4pZSEsRskOIKjncBiOYt7e0LZMIvvLKsIHaNp4gehGeMiwk8W897px3d_PYvMOu_Jm52jYND6E8_0g1FZUdgZQvvw",
		bundle: {
			name: "철 가공",
			items: [
				{ id: rawIron, name: "Raw Iron", unit: "pieces" },
				{ id: crushedIron, name: "", unit: "pieces" },
				{ id: experienceNugget, name: "", unit: "pieces" },
				{ id: ironNugget, name: "철 조각", unit: "pieces", chosenRecipe: 1 },
				{ id: redstone, name: "", unit: "pieces" },
				{ id: ironIngot, name: "", unit: "pieces" },
				{ id: water, name: "Water", unit: "mB", chosenRecipe: 4 },
				{ id: waterBucket, name: "", unit: "pieces" },
				{ id: bucket, name: "", unit: "pieces" },
				{ id: ironChunk, name: "Iron Chunk", unit: "pieces" },
				{ id: moltenIron, name: "Molten Iron", unit: "mB" },
			],
			tags: [],
			recipes: [
				{
					machine: "Crushing Wheels",
					ingredients: [{ item: rawIron, amount: 1 }],
					outputs: [
						{ item: crushedIron, amount: 1 },
						{ item: experienceNugget, amount: 1, chance: 75 },
					],
				},
				{
					machine: "Washing (Fan)",
					ingredients: [{ item: crushedIron, amount: 1 }],
					outputs: [
						{ item: ironNugget, amount: 9 },
						{ item: redstone, amount: 1, chance: 12.5 },
					],
				},
				{
					machine: "Crafting Table",
					ingredients: [{ item: ironIngot, amount: 1 }],
					outputs: [{ item: ironNugget, amount: 9 }],
				},
				{
					machine: "Hose Pulley",
					ingredients: [],
					outputs: [{ item: water, amount: 1000 }],
				},
				{
					machine: "Item Drain",
					ingredients: [{ item: waterBucket, amount: 1 }],
					outputs: [
						{ item: water, amount: 1000 },
						{ item: bucket, amount: 1 },
					],
				},
			],
			flowsheets: [
				{
					name: "Iron Nuggets",
					mode: "total",
					rateUnit: "minute",
					targets: [{ item: ironNugget, stream: 1, amount: Fraction.of(18) }],
					streams: [
						{ item: ironNugget, stream: 1 },
						{ item: crushedIron, stream: 1 },
						{ item: rawIron, stream: 1 },
					],
					processes: [{ recipe: 1 }, { recipe: 0 }],
					draws: [
						{ process: 0, item: crushedIron, stream: 1 },
						{ process: 1, item: rawIron, stream: 1 },
					],
					puts: [
						{ process: 0, item: ironNugget, stream: 1 },
						{ process: 1, item: crushedIron, stream: 1 },
					],
				},
				{
					name: "Water",
					mode: "rate",
					rateUnit: "second",
					targets: [{ item: water, stream: 1, amount: fraction("125/2") }],
					streams: [
						{ item: water, stream: 1 },
						{ item: waterBucket, stream: 1 },
					],
					processes: [{ recipe: 3 }, { recipe: 4 }],
					draws: [{ process: 1, item: waterBucket, stream: 1 }],
					puts: [
						{ process: 0, item: water, stream: 1 },
						{ process: 1, item: water, stream: 1 },
					],
				},
			],
		},
	},
	// An unnamed Bundle. Loops: a Process drawing from the Stream it puts
	// into, and Bone Meal and Wheat Seeds made from each other. Several
	// Processes putting into one Stream, and two Processes of one Recipe. An
	// Ingredient drawing from two Streams. Rate mode at a rate per minute.
	{
		title: "Farms",
		fragment:
			"1.bZBBasMwEEWvEmY9C8l22pJtoScIZCEGo6STRNSSjKWSRendy4wdE2gWAsvz_tOXfiBUjgV2zkEMiU-TP9dd9l998eMQ0gUQgPBxeMyJ-8h--D-S3JCfZG5X9rUvzJ_luVD_EsLEpzDy3Gc_MW8-_BQBnTNoCZ3Fhgida7AjdEZ24nrPccyl8iRki6_KWLTz9CCHr6K7okX7sqSlRUiXzd4fBxamk6iyLQkD5yHfypW5zs3EVUB7WO0xd7s3RJETrhqD8AbzlxCEThldtN7NaNJgqxa5X7O4turaLqx5OLFRqlOqUarVV_RVXjSG9F0ZiH7_AA",
		bundle: {
			name: "",
			items: [
				{ id: sapling, name: "", unit: "pieces" },
				{ id: boneMeal, name: "", unit: "pieces" },
				{ id: log, name: "", unit: "pieces" },
				{ id: seeds, name: "", unit: "pieces" },
				{ id: bone, name: "", unit: "pieces" },
			],
			tags: [],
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
					ingredients: [{ item: bone, amount: 1 }],
					outputs: [{ item: boneMeal, amount: 3 }],
				},
			],
			flowsheets: [
				{
					name: "Farms",
					mode: "rate",
					rateUnit: "minute",
					targets: [{ item: log, stream: 1, amount: Fraction.of(8) }],
					streams: [
						{ item: log, stream: 1 },
						{ item: sapling, stream: 1 },
						{ item: boneMeal, stream: 1 },
						{ item: boneMeal, stream: 2 },
						{ item: seeds, stream: 1 },
						{ item: bone, stream: 1 },
					],
					processes: [
						{ recipe: 0 },
						{ recipe: 1 },
						{ recipe: 2 },
						{ recipe: 3 },
						{ recipe: 3 },
					],
					draws: [
						{ process: 0, item: sapling, stream: 1 },
						{ process: 0, item: boneMeal, stream: 1 },
						{ process: 0, item: boneMeal, stream: 2 },
						{ process: 1, item: seeds, stream: 1 },
						{ process: 2, item: boneMeal, stream: 1 },
						{ process: 3, item: bone, stream: 1 },
						{ process: 4, item: bone, stream: 1 },
					],
					puts: [
						{ process: 0, item: log, stream: 1 },
						{ process: 0, item: sapling, stream: 1 },
						{ process: 1, item: boneMeal, stream: 1 },
						{ process: 2, item: seeds, stream: 1 },
						{ process: 3, item: boneMeal, stream: 1 },
						{ process: 4, item: boneMeal, stream: 2 },
					],
				},
			],
		},
	},
	// Fixed amounts: in total mode a fixed Stream, and a Process fixed at its
	// Runs; in rate mode a Stream fixed at a fraction, and a Process fixed by
	// the rate of an Output. A Target rate with no exact decimal (1/3 a
	// second). A Recipe the player edited after a Process used it: the
	// connections to the Ingredient and Output it no longer has stay and carry
	// nothing, its new Ingredient is gathered, and its new Output goes into no
	// Stream. The Items of the old ones stay, used by no Recipe.
	{
		title: "Brass",
		fragment:
			"1.jZBPa8MwDMW_StBpA0H-toccdyi7DAY7GlNcV-kMiR1sh46NffdhO0lHyWA32U9Pvyd9gRYDQQtPVjgHCMrT4KBlDAalSVrR-VaacSR7VPpiPCAARwbSkvDUfiotN4VTmLepWHE9BtvyfeMoa_SmJQrunehemJPdJI5gSaqR0g4v6kPpS_bwHLrPj4CMFVhyZCWWnCNjFVY8FHCYrBaSQkc9a7EnaK-WnFP6stiDuI8iR-h6c438RIx3zDpjM5GdJtWfIVICcyUj7IqwxQIqEPYNLGUTtUVJxioa6_mviK8q0L3xogcMR5w8xdOkBCPZzJE0-o8AeXOXoMzrNUKdV5CY_0thhSdAmHkhxFu6CDK2i-bmF6hInGqdvczb2Id__wA",
		bundle: {
			name: "Brass",
			items: [
				{ id: copper, name: "", unit: "pieces" },
				{ id: zinc, name: "", unit: "pieces" },
				{ id: brass, name: "", unit: "pieces" },
				{ id: rawZinc, name: "", unit: "pieces" },
				{ id: ironIngot, name: "", unit: "pieces" },
				{ id: ironSheet, name: "", unit: "pieces" },
				{ id: copperSheet, name: "", unit: "pieces" },
			],
			tags: [],
			recipes: [
				{
					machine: "Mixing (Heated)",
					ingredients: [
						{ item: copper, amount: 1 },
						{ item: zinc, amount: 1 },
					],
					outputs: [{ item: brass, amount: 2 }],
				},
				{
					machine: "Furnace",
					ingredients: [{ item: rawZinc, amount: 1 }],
					outputs: [{ item: zinc, amount: 1 }],
				},
				{
					machine: "Pressing",
					ingredients: [{ item: copper, amount: 1 }],
					outputs: [{ item: copperSheet, amount: 1 }],
				},
			],
			flowsheets: [
				{
					name: "Brass for a build",
					mode: "total",
					rateUnit: "minute",
					targets: [{ item: brass, stream: 1, amount: Fraction.of(64) }],
					streams: [
						{ item: brass, stream: 1 },
						{ item: copper, stream: 1 },
						{ item: zinc, stream: 1, fixed: Fraction.of(50) },
						{ item: rawZinc, stream: 1 },
					],
					processes: [
						{ recipe: 0, fixed: { runs: Fraction.of(40) } },
						{ recipe: 1 },
					],
					draws: [
						{ process: 0, item: copper, stream: 1 },
						{ process: 0, item: zinc, stream: 1 },
						{ process: 1, item: rawZinc, stream: 1 },
					],
					puts: [
						{ process: 0, item: brass, stream: 1 },
						{ process: 1, item: zinc, stream: 1 },
					],
				},
				{
					name: "Brass per second",
					mode: "rate",
					rateUnit: "second",
					targets: [{ item: brass, stream: 1, amount: fraction("1/3") }],
					streams: [
						{ item: brass, stream: 1 },
						{ item: copper, stream: 1 },
						{ item: zinc, stream: 1, fixed: fraction("5/4") },
						{ item: rawZinc, stream: 1 },
					],
					processes: [
						{ recipe: 0, fixed: { output: brass, rate: fraction("3/2") } },
						{ recipe: 1 },
					],
					draws: [
						{ process: 0, item: copper, stream: 1 },
						{ process: 0, item: zinc, stream: 1 },
						{ process: 1, item: rawZinc, stream: 1 },
					],
					puts: [
						{ process: 0, item: brass, stream: 1 },
						{ process: 1, item: zinc, stream: 1 },
					],
				},
				{
					name: "Sheets",
					mode: "total",
					rateUnit: "minute",
					targets: [{ item: ironSheet, stream: 1, amount: Fraction.of(10) }],
					streams: [
						{ item: ironSheet, stream: 1 },
						{ item: ironIngot, stream: 1 },
					],
					processes: [{ recipe: 2 }],
					draws: [{ process: 0, item: ironIngot, stream: 1 }],
					puts: [{ process: 0, item: ironSheet, stream: 1 }],
				},
			],
		},
	},
];

describe("a frozen URL in format version 1", () => {
	it.each(samples)(
		"opens $title as the same Bundle",
		async ({ fragment, bundle }) => {
			expect(await decodeBundle(fragment)).toEqual(bundle);
		},
	);
});
