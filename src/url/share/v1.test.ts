import { describe, expect, it } from "vitest";
import { type Bundle, emptyBundle } from "../../bundle";
import { Fraction } from "../../fraction";
import { smeltery } from "../../testing/smeltery";
import {
	bundleOf,
	pickaxeFlowsheet,
	woodworking,
} from "../../testing/woodworking";
import { toBase64Url } from "../bytes";
import { DecodeError } from "../codec";
import { decodeShared, encodeShared } from "../share";
import { Encoder } from "./v1/coder";
import { Model } from "./v1/model";

/** Whole numbers from 0 up to `below`, the same each run. */
function numbers(seed: number, below: number): () => number {
	let state = seed;
	return () => {
		state = (Math.imul(state, 1103515245) + 12345) >>> 0;
		return state % below;
	};
}

describe("share-link format version 1", () => {
	it("opens as the Bundle it was written from", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);

		expect(await decodeShared(encodeShared(bundle))).toEqual(bundle);
	});

	it("keeps IDs and names in any language", async () => {
		const iron = "철광석";
		const ingot = "철:주괴";
		const bundle: Bundle = {
			...emptyBundle,
			name: "제련소",
			items: [
				{ id: iron, name: "", unit: "pieces" },
				{ id: ingot, name: "철 주괴", unit: "pieces" },
				{ id: "μ-ore", name: "Ελληνικά", unit: "mB" },
			],
			tags: [{ id: "#광석", name: "광석", unit: "pieces", items: [iron] }],
			recipes: [
				{
					machine: "용광로",
					ingredients: [{ tag: "#광석", amount: 1 }],
					outputs: [{ item: ingot, amount: 1 }],
				},
			],
		};

		expect(await decodeShared(encodeShared(bundle))).toEqual(bundle);
	});

	it("starts with its format version, followed by URL-safe text", () => {
		expect(encodeShared(smeltery(20))).toMatch(/^1\.[A-Za-z0-9_-]+$/);
	});

	it("can't be opened with a Target of 0, which the app never makes", async () => {
		const bundle = bundleOf(woodworking, pickaxeFlowsheet);
		const [flowsheet] = bundle.flowsheets;
		const [target] = flowsheet?.targets ?? [];
		if (!flowsheet || !target) throw new Error("No Target to change");
		const zero = {
			...bundle,
			flowsheets: [
				{ ...flowsheet, targets: [{ ...target, amount: Fraction.zero }] },
			],
		};

		await expect(decodeShared(encodeShared(zero))).rejects.toThrow(DecodeError);
	});
});

describe("a share link that was cut off or changed", () => {
	const fragment = encodeShared(smeltery(30));

	it("can't be opened, wherever it was cut off", async () => {
		for (let length = 2; length < fragment.length; length++) {
			await expect(decodeShared(fragment.slice(0, length))).rejects.toThrow(
				DecodeError,
			);
		}
	});

	it("can't be opened with anything after it", async () => {
		await expect(decodeShared(`${fragment}AAAA`)).rejects.toThrow(DecodeError);
	});

	it("can't be opened with any one of its characters changed", async () => {
		const characters =
			"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
		const next = numbers(1, characters.length);
		// The last character may hold bits that aren't part of the payload.
		for (let at = 2; at < fragment.length - 1; at++) {
			const old = fragment[at] ?? "";
			let changed = old;
			while (changed === old) changed = characters[next()] ?? "";
			await expect(
				decodeShared(fragment.slice(0, at) + changed + fragment.slice(at + 1)),
			).rejects.toThrow(DecodeError);
		}
	});

	it("can't be opened when its bytes are random", async () => {
		const next = numbers(7, 256);
		for (let link = 0; link < 200; link++) {
			const bytes = Uint8Array.from({ length: 1 + (link % 50) * 20 }, next);
			await expect(decodeShared(`1.${toBase64Url(bytes)}`)).rejects.toThrow(
				DecodeError,
			);
		}
	});

	it("stops at once on a count it couldn't hold, such as a billion Items", async () => {
		const encoder = new Encoder();
		new Model(encoder).number("n", [0], 1_000_000_000);
		const fragment = `1.${toBase64Url(encoder.end())}`;

		await expect(decodeShared(fragment)).rejects.toThrow(DecodeError);
	});
});
