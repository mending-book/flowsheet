import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { createI18n } from "../i18n";
import type { Preset } from "../preset/preset";
import { PresetFields } from "./PresetFields";
import type { PresetField } from "./presetFields";

const stick = "minecraft:stick";

/** One Item and two Recipes. */
const sticks: Preset = {
	items: [{ id: stick, name: "Stick", unit: "pieces" }],
	tags: [],
	recipes: [1, 2].map((amount) => ({
		machine: "Crafting Table",
		ingredients: [],
		outputs: [{ item: stick, amount }],
	})),
};

/** What shows under each of `fields`, in English: nothing for an empty one. */
function statusOf(fields: PresetField[]): string[] {
	const html = renderToString(
		<I18nextProvider i18n={createI18n("en")}>
			<PresetFields fields={fields} onChange={() => {}} />
		</I18nextProvider>,
	);
	return html
		.split("<li>")
		.slice(1)
		.map((row) => row.match(/<p[^>]*>([^<]*)<\/p>/)?.[1] ?? "")
		.map((text) => text.replace(/&#x27;/g, "'"));
}

describe("PresetFields", () => {
	it("says under each URL that it is loading, what it holds, or why it can't be used", () => {
		const url = "https://presets.example/vanilla.json";
		const fields: PresetField[] = [
			{ key: 0, url: "" },
			{ key: 1, url },
			{ key: 2, url, fetched: { preset: sticks } },
			{ key: 3, url, fetched: { problem: "notHttps" } },
			{ key: 4, url, fetched: { problem: "unreachable" } },
			{ key: 5, url, fetched: { problem: "notThere", status: 404 } },
			{ key: 6, url, fetched: { problem: "tooLarge" } },
			{ key: 7, url, fetched: { problem: "notPreset", reason: "" } },
			{ key: 8, url, fetched: { problem: "newerFormat", reason: "" } },
		];

		expect(statusOf(fields)).toEqual([
			"",
			"Loading…",
			"2 Recipes · 1 Item",
			"The address has to start with https://",
			"It couldn't be reached, or its site doesn't let other sites read it",
			"It isn't there (404)",
			"It is too large",
			"It isn't a Preset",
			"It needs a newer version of Flowsheet",
		]);
	});
});
