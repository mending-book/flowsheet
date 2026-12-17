import { describe, expect, it } from "vitest";
import {
	bundleOf,
	pickaxeFlowsheet,
	woodworking,
} from "../testing/woodworking";
import { encodeBundle } from "./codec";
import { encodeShared } from "./share";
import { openFragment } from "./useBundleInUrl";

describe("openFragment", () => {
	it("opens no Bundle at the bare address, with no fragment or only #", async () => {
		expect(await openFragment("", false)).toEqual({
			state: { status: "none" },
			address: "",
		});
	});

	it("opens the Bundle a fragment holds, not yet edited, keeping the fragment in the address bar", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);
		const fragment = await encodeBundle(bundle);

		expect(await openFragment(fragment, false)).toEqual({
			state: { status: "open", bundle, edited: false },
			address: fragment,
		});
	});

	it("opens the Bundle of a share link, with the page's fragment for it", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(await openFragment(encodeShared(bundle), true)).toEqual({
			state: { status: "open", bundle, edited: false },
			address: await encodeBundle(bundle),
		});
	});

	it("leaves a share link that can't be opened in the address bar as it is", async () => {
		const shared = encodeShared(bundleOf(woodworking, pickaxeFlowsheet)).slice(
			0,
			-4,
		);

		expect(await openFragment(shared, true)).toEqual({
			state: { status: "undecodable" },
			address: shared,
		});
	});
});
