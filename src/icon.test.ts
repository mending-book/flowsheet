import { describe, expect, it } from "vitest";
import type { Item } from "./bundle";
import { itemColorCount, itemIcon, machineIcon } from "./icon";
import css from "./index.css?raw";
import { log, pickaxe, planks, stick, sword } from "./testing/woodworking";

function item(id: string, name = ""): Item {
	return { id, name, unit: "pieces" };
}

describe("itemIcon", () => {
	it("shows the first letters of the Item's first two words", () => {
		expect(itemIcon(item(planks, "Oak Planks")).initials).toBe("OP");
	});

	it("shows the first two letters of a one-word name", () => {
		expect(itemIcon(item(stick, "Stick")).initials).toBe("St");
	});

	it("takes the words of the ID after its namespace when the Item has no name", () => {
		expect(itemIcon(item(planks)).initials).toBe("OP");
		expect(itemIcon(item(stick)).initials).toBe("St");
	});

	it("gives minecraft:oak_planks the same color on every load", () => {
		// Worked out apart from the app: FNV-1a of the ID is 2053733521, and
		// 2053733521 mod 13 colors is 8.
		expect(itemIcon(item(planks, "Oak Planks")).color).toBe(
			"var(--color-item-8)",
		);
	});

	it("keeps an Item's color when its name changes", () => {
		expect(itemIcon(item(planks, "Planks")).color).toBe(
			itemIcon(item(planks, "Oak Planks")).color,
		);
	});

	it("tells the wooden tools' Items apart by color", () => {
		const colors = [log, planks, stick, pickaxe, sword].map(
			(id) => itemIcon(item(id)).color,
		);
		expect(new Set(colors).size).toBe(colors.length);
	});

	it("picks only colors that index.css defines", () => {
		for (let color = 0; color < itemColorCount; color++) {
			expect(css).toMatch(new RegExp(`--color-item-${color}:`));
		}
		expect(css).not.toMatch(new RegExp(`--color-item-${itemColorCount}:`));
	});
});

describe("machineIcon", () => {
	it("shows the Machine's initials on gray", () => {
		expect(machineIcon("Crafting Table")).toEqual({
			initials: "CT",
			color: "var(--color-machine)",
		});
	});
});
