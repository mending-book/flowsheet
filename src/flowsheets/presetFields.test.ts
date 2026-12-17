import { describe, expect, it } from "vitest";
import type { Preset } from "../preset/preset";
import {
	enterUrl,
	mergeLoaded,
	type PresetField,
	presetsReady,
} from "./presetFields";

const stick = "minecraft:stick";

const vanilla: Preset = {
	items: [{ id: stick, name: "Stick", unit: "pieces" }],
	tags: [],
	recipes: [],
};

/** A field whose URL is `url`, and what fetching it came to, if it has come. */
function field(url: string, fetched?: PresetField["fetched"]): PresetField {
	return fetched ? { key: 0, url, fetched } : { key: 0, url };
}

const loaded = field("https://presets.example/vanilla.json", {
	preset: vanilla,
});
const loading = field("https://presets.example/create.json");
const empty = field("");

describe("presetsReady", () => {
	it("lets a Bundle be created from no Preset, and from those that have loaded, ignoring empty fields", () => {
		expect(presetsReady([empty])).toBe(true);
		expect(presetsReady([loaded])).toBe(true);
		expect(presetsReady([loaded, empty, loaded])).toBe(true);
	});

	it("doesn't while a URL is loading", () => {
		expect(presetsReady([loaded, loading])).toBe(false);
	});

	it.each<PresetField["fetched"]>([
		{ problem: "notHttps" },
		{ problem: "unreachable" },
		{ problem: "notThere", status: 404 },
		{ problem: "tooLarge" },
		{ problem: "notPreset", reason: "Expected an object" },
		{ problem: "newerFormat", reason: "Format 2 is newer than 1" },
	])("doesn't while a URL has a problem: %o", (problem) => {
		expect(
			presetsReady([loaded, field("https://presets.example/x", problem)]),
		).toBe(false);
	});
});

describe("mergeLoaded", () => {
	it("merges the Presets that have loaded, in the order of their fields", () => {
		const brass = "create:brass_ingot";
		const create: Preset = {
			items: [
				{ id: brass, name: "Brass Ingot", unit: "pieces" },
				{ id: stick, name: "Wooden Stick", unit: "pieces" },
			],
			tags: [],
			recipes: [],
		};

		expect(
			mergeLoaded([
				field("https://presets.example/create.json", { preset: create }),
				loading,
				field("https://presets.example/x", { problem: "tooLarge" }),
				empty,
				loaded,
			]).items,
		).toEqual([
			{ id: brass, name: "Brass Ingot", unit: "pieces" },
			{ id: stick, name: "Wooden Stick", unit: "pieces" },
		]);
	});
});

describe("enterUrl", () => {
	it("starts loading a URL enterUrl in place of another, without the spaces around it", () => {
		expect(enterUrl(loaded, "  https://presets.example/create.json ")).toEqual(
			loading,
		);
		expect(enterUrl(empty, "https://presets.example/create.json")).toEqual(
			loading,
		);
	});

	it("leaves a field whose URL is loading or has loaded as it is, when the same URL is enterUrl again", () => {
		expect(enterUrl(loading, loading.url)).toBe(loading);
		expect(enterUrl(loaded, ` ${loaded.url}`)).toBe(loaded);
		expect(enterUrl(empty, "  ")).toBe(empty);
	});

	it("loads a URL with a problem again", () => {
		const unreachable = field(loading.url, { problem: "unreachable" });

		expect(enterUrl(unreachable, loading.url)).toEqual(loading);
	});

	it("leaves no URL when the text is emptied", () => {
		expect(enterUrl(loaded, " ")).toEqual(empty);
	});
});
