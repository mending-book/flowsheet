import { describe, expect, it } from "vitest";
import {
	bundleOf,
	pickaxeFlowsheet,
	woodworking,
} from "../testing/woodworking";
import { encodeBundle } from "./codec";
import { openFragment } from "./useBundleInUrl";

describe("openFragment", () => {
	it("opens no Bundle at the bare address, with no fragment or only #", async () => {
		expect(await openFragment("")).toEqual({ status: "none" });
	});

	it("opens the Bundle a fragment holds, not yet edited", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(await openFragment(await encodeBundle(bundle))).toEqual({
			status: "open",
			bundle,
			edited: false,
		});
	});
});
