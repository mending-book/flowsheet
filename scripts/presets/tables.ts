// The choices made by hand for the vanilla and Create Presets (#120). The
// script stops when the games' files need a choice that isn't here.

const colors = [
	"white",
	"orange",
	"magenta",
	"light_blue",
	"yellow",
	"lime",
	"pink",
	"gray",
	"light_gray",
	"cyan",
	"purple",
	"blue",
	"brown",
	"green",
	"red",
	"black",
];

/**
 * The Recipe, by its ID, each Item listed is made with by default, where the
 * choice the script makes comes out odd. Ingots and gems come from what is
 * mined, by smelting, not from a block made of them in steps or from
 * deepslate ore, so that nuggets come from an ingot. Wool, carpets, and beds
 * aren't dyed from another color, and Sugar comes from Sugar Cane.
 */
export const minecraftDefaultRecipes: Record<string, string> = {
	"minecraft:copper_ingot": "minecraft:copper_ingot_from_smelting_raw_copper",
	"minecraft:diamond": "minecraft:diamond_from_smelting_diamond_ore",
	"minecraft:emerald": "minecraft:emerald_from_smelting_emerald_ore",
	"minecraft:gold_ingot": "minecraft:gold_ingot_from_smelting_raw_gold",
	"minecraft:iron_ingot": "minecraft:iron_ingot_from_smelting_raw_iron",
	"minecraft:lapis_lazuli": "minecraft:lapis_lazuli_from_smelting_lapis_ore",
	"minecraft:redstone": "minecraft:redstone_from_smelting_redstone_ore",
	"minecraft:sugar": "minecraft:sugar_from_sugar_cane",
	"minecraft:white_wool": "minecraft:white_wool_from_string",
	...Object.fromEntries(
		colors.flatMap((color) =>
			["bed", "carpet"].map((kind) => [
				`minecraft:${color}_${kind}`,
				`minecraft:${color}_${kind}`,
			]),
		),
	),
};

/**
 * The same for Create, which chooses only for the Items the vanilla Preset
 * doesn't make: when the two Presets start a Bundle together, the first
 * Preset that has a choice for an Item decides (#119). The Copper Nugget
 * comes from an ingot here, though this Preset leaves the Copper Ingot's
 * choice to the vanilla one, and Cardboard from Pulp, not from a block made
 * of it in steps.
 */
export const createDefaultRecipes: Record<string, string> = {
	"create:cardboard": "create:pressing/cardboard",
	"create:copper_nugget": "create:crafting/materials/copper_nugget",
	"create:zinc_ingot": "create:smelting/zinc_ingot_from_raw_ore",
};

/**
 * A Tag for an Ingredient that lists Items without a Tag, such as the iron
 * tools and armor that smelt into an Iron Nugget. A list of Tags counts by
 * their Items. Where a game's Tag has the same Items, the list becomes it.
 */
export interface ListTag {
	id: string;
	name: string;
	/** The Items of the list, in any order. */
	items: string[];
}

/**
 * Minecraft dyes wool, carpets, and beds of any other color: each Recipe
 * lists the 15 others.
 */
const otherColors: ListTag[] = [
	{ kind: "wool", plural: "wool", name: "Wool" },
	{ kind: "carpet", plural: "carpets", name: "Carpets" },
	{ kind: "bed", plural: "beds", name: "Beds" },
].flatMap(({ kind, plural, name }) =>
	colors.map((color) => {
		const [first, ...rest] = color.split("_");
		const words = rest.map(
			(word) => word.charAt(0).toUpperCase() + word.slice(1),
		);
		return {
			id: `#non-${color}_${plural}`,
			name: [`Non-${first}`, ...words, name].join(" "),
			items: colors
				.filter((other) => other !== color)
				.map((other) => `minecraft:${other}_${kind}`),
		};
	}),
);

export const listTags: ListTag[] = [
	{
		id: "#minecraft:coals",
		name: "Coals",
		items: ["minecraft:coal", "minecraft:charcoal"],
	},
	{
		id: "#iron_tools_and_armor",
		name: "Iron Tools and Armor",
		items: [
			"minecraft:iron_pickaxe",
			"minecraft:iron_shovel",
			"minecraft:iron_axe",
			"minecraft:iron_hoe",
			"minecraft:iron_sword",
			"minecraft:iron_helmet",
			"minecraft:iron_chestplate",
			"minecraft:iron_leggings",
			"minecraft:iron_boots",
			"minecraft:iron_horse_armor",
			"minecraft:chainmail_helmet",
			"minecraft:chainmail_chestplate",
			"minecraft:chainmail_leggings",
			"minecraft:chainmail_boots",
		],
	},
	{
		id: "#golden_tools_and_armor",
		name: "Golden Tools and Armor",
		items: [
			"minecraft:golden_pickaxe",
			"minecraft:golden_shovel",
			"minecraft:golden_axe",
			"minecraft:golden_hoe",
			"minecraft:golden_sword",
			"minecraft:golden_helmet",
			"minecraft:golden_chestplate",
			"minecraft:golden_leggings",
			"minecraft:golden_boots",
			"minecraft:golden_horse_armor",
		],
	},
	{
		id: "#quartz_blocks",
		name: "Quartz Blocks",
		items: [
			"minecraft:quartz_block",
			"minecraft:chiseled_quartz_block",
			"minecraft:quartz_pillar",
		],
	},
	{
		id: "#purpur_blocks",
		name: "Purpur Blocks",
		items: ["minecraft:purpur_block", "minecraft:purpur_pillar"],
	},
	{
		id: "#sandstone_for_slabs",
		name: "Sandstone for Slabs",
		items: ["minecraft:sandstone", "minecraft:chiseled_sandstone"],
	},
	{
		id: "#sandstone_for_stairs",
		name: "Sandstone for Stairs",
		items: [
			"minecraft:sandstone",
			"minecraft:chiseled_sandstone",
			"minecraft:cut_sandstone",
		],
	},
	{
		id: "#red_sandstone_for_slabs",
		name: "Red Sandstone for Slabs",
		items: ["minecraft:red_sandstone", "minecraft:chiseled_red_sandstone"],
	},
	{
		id: "#red_sandstone_for_stairs",
		name: "Red Sandstone for Stairs",
		items: [
			"minecraft:red_sandstone",
			"minecraft:chiseled_red_sandstone",
			"minecraft:cut_red_sandstone",
		],
	},
	{
		id: "#copper_block_or_waxed_copper_block",
		name: "Copper Block or Waxed Copper Block",
		items: ["minecraft:copper_block", "minecraft:waxed_copper_block"],
	},
	{
		id: "#sand_or_red_sand",
		name: "Sand or Red Sand",
		items: ["minecraft:sand", "minecraft:red_sand"],
	},
	...otherColors,
	{
		id: "#dirt_for_paths",
		name: "Dirt for Paths",
		items: [
			"minecraft:dirt",
			"minecraft:coarse_dirt",
			"minecraft:rooted_dirt",
			"minecraft:mycelium",
			"minecraft:podzol",
		],
	},
	{
		id: "#coral_plants",
		name: "Coral Plants",
		items: [
			"minecraft:tube_coral",
			"minecraft:brain_coral",
			"minecraft:bubble_coral",
			"minecraft:fire_coral",
			"minecraft:horn_coral",
		],
	},
	{
		id: "#stone_and_metal_pressure_plates",
		name: "Stone and Metal Pressure Plates",
		items: [
			"minecraft:stone_pressure_plate",
			"minecraft:polished_blackstone_pressure_plate",
			"minecraft:light_weighted_pressure_plate",
			"minecraft:heavy_weighted_pressure_plate",
		],
	},
	{
		id: "#iron_or_zinc_nuggets",
		name: "Iron or Zinc Nuggets",
		items: ["minecraft:iron_nugget", "create:zinc_nugget"],
	},
];
