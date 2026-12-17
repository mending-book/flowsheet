import { describe, expect, it } from "vitest";
import {
	bundleOf,
	pickaxeFlowsheet,
	woodworking,
} from "../testing/woodworking";
import { encodeBundle } from "./codec";
import { openFragment } from "./useBundleInUrl";
import { encodeV2Mixing } from "./v2/mixing";

describe("openFragment", () => {
	it("opens no Bundle at the bare address, with no fragment or only #", async () => {
		expect(await openFragment("")).toEqual({
			state: { status: "none" },
			address: "",
		});
	});

	it("opens the Bundle a fragment holds, not yet edited, keeping the fragment in the address bar", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);
		const fragment = await encodeBundle(bundle);

		expect(await openFragment(fragment)).toEqual({
			state: { status: "open", bundle, edited: false },
			address: fragment,
		});
	});

	it("opens the Bundle of a link Copy link wrote in the mode for links, showing it in the address bar's mode", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(await openFragment(`2.m${encodeV2Mixing(bundle)}`)).toEqual({
			state: { status: "open", bundle, edited: false },
			address: await encodeBundle(bundle),
		});
	});

	it("leaves a link that can't be opened in the address bar as it is", async () => {
		const link =
			`2.m${encodeV2Mixing(bundleOf(woodworking, pickaxeFlowsheet))}`.slice(
				0,
				-4,
			);

		expect(await openFragment(link)).toEqual({
			state: { status: "undecodable" },
			address: link,
		});
	});
});
