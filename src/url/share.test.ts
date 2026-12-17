import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { smeltery } from "../testing/smeltery";
import { DecodeError, encodeBundle } from "./codec";
import {
	addressFragment,
	decodeShared,
	encodeShared,
	shareFragment,
} from "./share";

describe("the share link Copy link copies", () => {
	it("is less than half as long as the page's fragment for many Recipes, and opens as the same Bundle", async () => {
		const bundle = smeltery(100);
		const address = await encodeBundle(bundle);

		const shared = await shareFragment(address);

		expect(shared).toMatch(/^1\./);
		expect(shared.length).toBeLessThan(address.length / 2);
		expect(await decodeShared(shared)).toEqual(bundle);
	});

	it("can't be made when its format can't hold the Bundle, such as 20,000 Recipes alike", async () => {
		const furnace = smeltery(1);
		const [smelting] = furnace.recipes;
		if (!smelting) throw new Error("No Recipe to repeat");
		const sameRecipes: Bundle = {
			...furnace,
			recipes: Array.from({ length: 20000 }, () => smelting),
		};

		await expect(
			shareFragment(await encodeBundle(sameRecipes)),
		).rejects.toThrow();
	});

	it("can't be made from a page's fragment that isn't a Bundle", async () => {
		await expect(shareFragment("2.AAAA")).rejects.toThrow(DecodeError);
	});
});

describe("the page's address after a share link opens", () => {
	it("holds the share link's Bundle as the page writes it", async () => {
		const bundle = smeltery(20);

		expect(await addressFragment(encodeShared(bundle))).toBe(
			await encodeBundle(bundle),
		);
	});

	it("can't be made from a share link that was changed", async () => {
		const shared = encodeShared(smeltery(20));

		await expect(addressFragment(`${shared.slice(0, -3)}AAA`)).rejects.toThrow(
			DecodeError,
		);
	});
});
