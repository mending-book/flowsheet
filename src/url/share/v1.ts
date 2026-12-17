import type { Bundle } from "../../bundle";
import { fromBase64Url, toBase64Url } from "../bytes";
import { asWhole } from "../v2";
import { Decoder, Encoder } from "./v1/coder";
import { Model } from "./v1/model";
import { walk } from "./v1/walk";

/**
 * Share-link format version 1 (ADR-0015), which Copy link writes: the whole
 * Bundle, in its order, made about half as long as in the page's address by a
 * compressor of our own. An arithmetic coder writes one bit at a time, each
 * guessed by a model from what came before (`v1/model.ts`, `v1/walk.ts`).
 * After the Bundle come 32 bits of
 * a hash of every bit before them, so that a changed link is told from a right
 * one. The payload is those bytes in base64url.
 *
 * Writing or reading a large Bundle takes most of a second, so the app does it
 * in a web worker. The first release that has it freezes it, with every
 * number in it, as `v1Samples.test.ts` says.
 */

/**
 * The most bits a payload of `bytes` bytes is read as. Each bit read costs a
 * little time even when the model saw it coming, so this keeps a payload that
 * claims more than it holds, such as a billion Items, from taking long. The
 * writer never writes more, so that every link it writes can be read.
 */
function budget(bytes: number): number {
	return 65536 + bytes * 256;
}

const hashBits = 32;

/** Writes `bundle` in share-link format version 1, without the version. Throws when the Bundle doesn't fit in it. */
export function encodeShareV1(bundle: Bundle): string {
	const encoder = new Encoder();
	walk(new Model(encoder), () => Number.POSITIVE_INFINITY, bundle);
	const { hash } = encoder;
	for (let i = hashBits - 1; i >= 0; i--) encoder.code(0.5, (hash >>> i) & 1);
	const bytes = encoder.end();
	if (encoder.decisions > budget(bytes.length)) {
		throw new Error(
			"The Bundle is too predictable for share-link format version 1",
		);
	}
	return toBase64Url(bytes);
}

/** Reads a Bundle written in share-link format version 1. Throws when `payload` isn't one. */
export function decodeShareV1(payload: string): Bundle {
	const bytes = fromBase64Url(payload);
	const decoder = new Decoder(bytes, budget(bytes.length));
	const bundle = walk(new Model(decoder), () => decoder.room, undefined);
	const { hash } = decoder;
	let read = 0;
	for (let i = 0; i < hashBits; i++) read = (read << 1) | decoder.code(0.5);
	if (read !== hash) throw new Error("The payload was changed");
	decoder.end();
	return checked(bundle);
}

/** `bundle`, when the app could have made it. */
function checked(bundle: Bundle): Bundle {
	const { items, tags, recipes, flowsheets } = bundle;
	if (!areDistinct(items.map(({ id }) => id))) {
		throw new Error("An Item's ID is listed twice");
	}
	if (!areDistinct(tags.map(({ id }) => id))) {
		throw new Error("A Tag's ID is listed twice");
	}
	for (const flowsheet of flowsheets) {
		if (!flowsheet.targets.every(({ amount }) => amount.isPositive())) {
			throw new Error("A Target's amount is 0");
		}
		asWhole(flowsheet, recipes);
	}
	return bundle;
}

function areDistinct(list: unknown[]): boolean {
	return new Set(list).size === list.length;
}
