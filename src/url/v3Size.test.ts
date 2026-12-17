import { describe, expect, it } from "vitest";
import { emptyBundle } from "../bundle";
import { mergePresets } from "../preset/mergePresets";
import { readPreset } from "../preset/preset";
import { decodeBundle, encodeBundle, linkFragment } from "./codec";

// The vanilla Minecraft and Create Presets, which `scripts/presets/build.ts`
// makes into a folder git ignores (#120). Without them these tests are
// skipped: run that script first.
const made = import.meta.glob<string>("../../scripts/presets/out/*.json", {
	query: "?raw",
	import: "default",
	eager: true,
});
const vanilla = made["../../scripts/presets/out/minecraft-1.21.1.json"];
const create = made["../../scripts/presets/out/create-6.0.11.json"];

describe.skipIf(vanilla === undefined || create === undefined)(
	"a link to a Bundle started from the vanilla and Create Presets",
	() => {
		const presets = [vanilla, create].map((text) => {
			const read = readPreset(text ?? "");
			if (!("preset" in read)) throw new Error(read.reason);
			return read.preset;
		});
		const bundle = { ...emptyBundle, ...mergePresets(presets) };

		it("is at most 14,000 characters long, and opens as the same Bundle", async () => {
			const link = await linkFragment(await encodeBundle(bundle));

			expect(link.length).toBeLessThanOrEqual(14000);
			expect(await decodeBundle(link)).toEqual(bundle);
		}, 20000);
	},
);
