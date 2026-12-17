import { describe, expect, it } from "vitest";
import { emptyBundle } from "../bundle";
import { mergePresets } from "../preset/mergePresets";
import { readPreset } from "../preset/preset";
import { encodeBundle } from "./codec";
import { decodeShared, shareFragment } from "./share";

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

// Vitest runs a skipped `describe`'s body too, so the Presets are read in the
// test, which it doesn't run.
describe.skipIf(vanilla === undefined || create === undefined)(
	"a share link to a Bundle started from the vanilla and Create Presets",
	() => {
		it("is at most 14,000 characters long, and opens as the same Bundle", async () => {
			const presets = [vanilla, create].map((text) => {
				const read = readPreset(text ?? "");
				if (!("preset" in read)) throw new Error(read.reason);
				return read.preset;
			});
			const bundle = { ...emptyBundle, ...mergePresets(presets) };
			const fragment = await shareFragment(await encodeBundle(bundle));
			const link = `https://mending-book.github.io/flowsheet/share/#${fragment}`;

			expect(link.length).toBeLessThanOrEqual(14000);
			expect(await decodeShared(fragment)).toEqual(bundle);
		}, 20000);
	},
);
