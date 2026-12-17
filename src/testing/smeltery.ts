import { type Bundle, emptyBundle } from "../bundle";

/** A Bundle of `count` smelting Recipes, `ore_0` → `ingot_0` and so on. */
export function smeltery(count: number): Bundle {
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
