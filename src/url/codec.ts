import { type Bundle, emptyBundle } from "../bundle";
import { decodeV1 } from "./v1";
import { decodeV2Deflate, encodeV2Deflate } from "./v2";
import { decodeV2Mixing, encodeV2Mixing } from "./v2/mixing";

/** A URL fragment that the app can't decode into a Bundle. */
export class DecodeError extends Error {
	override name = "DecodeError";
}

/** The URL format version the app writes. */
const currentVersion = "2";

/**
 * The modes of version 2 (ADR-0015), each a way to write the same Bundle, by
 * the first character of the payload, which the reader reads first. The
 * address bar's mode, with DEFLATE, is fast. Copy link's, with a compressor of
 * our own, is about half as long but slow to write and to read.
 */
const addressMode = "d";
const linkMode = "m";
const v2Modes = new Map<string, (payload: string) => Promise<Bundle>>([
	[addressMode, decodeV2Deflate],
	[linkMode, async (payload) => decodeV2Mixing(payload)],
]);

/**
 * One decoder per URL format version, each turning its format into the
 * current Bundle (ADR-0004).
 */
const decoders = new Map<string, (payload: string) => Promise<Bundle>>([
	["1", decodeV1],
	["2", decodeV2],
]);

/** Reads version 2's mode, then the rest of `payload` in that mode. */
async function decodeV2(payload: string): Promise<Bundle> {
	const decode = v2Modes.get(payload.slice(0, 1));
	if (!decode) throw new Error("The payload has no known mode");
	return decode(payload.slice(1));
}

/**
 * Encodes a Bundle as a URL fragment (without the `#`) for the address bar:
 * the current format version, a `.`, the address bar's mode, then the Bundle
 * in that mode.
 */
export async function encodeBundle(bundle: Bundle): Promise<string> {
	return `${currentVersion}.${addressMode}${await encodeV2Deflate(bundle)}`;
}

/**
 * Decodes a URL fragment (without the `#`) written by `encodeBundle` in any
 * format version. An empty fragment is an empty Bundle.
 * Rejects with a `DecodeError` when the fragment isn't a Bundle.
 */
export async function decodeBundle(fragment: string): Promise<Bundle> {
	if (fragment === "") return emptyBundle;
	const dot = fragment.indexOf(".");
	const version = fragment.slice(0, dot);
	const decode = decoders.get(version);
	if (dot === -1 || !decode) {
		throw new DecodeError("The URL fragment has no known format version");
	}
	try {
		return await decode(fragment.slice(dot + 1));
	} catch (cause) {
		throw new DecodeError(`The URL fragment isn't a format-${version} Bundle`, {
			cause,
		});
	}
}

/**
 * The URL fragment Copy link copies for the Bundle in the fragment `address`:
 * in the mode made for links, unless the address bar's mode is shorter or the
 * mode for links can't hold the Bundle. Writing a large Bundle takes most of a
 * second, so the app calls this in a web worker.
 * Rejects with a `DecodeError` when `address` isn't a Bundle.
 */
export async function linkFragment(address: string): Promise<string> {
	const bundle = await decodeBundle(address);
	const inAddress = await encodeBundle(bundle);
	let link: string;
	try {
		link = `${currentVersion}.${linkMode}${encodeV2Mixing(bundle)}`;
	} catch (error) {
		console.error(error);
		return inAddress;
	}
	return link.length < inAddress.length ? link : inAddress;
}

/**
 * The URL fragment the address bar shows once the link fragment `link` is
 * open: the same Bundle in the address bar's mode when the link is in the mode
 * made for links, which is slow to read and to write; otherwise the link
 * itself. Reading a large Bundle takes most of a second, so the app calls
 * this in a web worker.
 * Rejects with a `DecodeError` when `link` is in that mode and isn't a Bundle.
 */
export async function addressFragment(link: string): Promise<string> {
	if (!isInLinkMode(link)) return link;
	return encodeBundle(await decodeBundle(link));
}

/** Whether the URL fragment `fragment` is in the mode made for links. */
export function isInLinkMode(fragment: string): boolean {
	return fragment.startsWith(`${currentVersion}.${linkMode}`);
}

/** The link worker's tasks, by name: `linkFragment` and `addressFragment`. */
export const linkTasks = { link: linkFragment, address: addressFragment };
