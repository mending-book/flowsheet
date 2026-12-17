import { type Bundle, emptyBundle } from "../bundle";
import { decodeV1 } from "./v1";
import { decodeV2, encodeV2 } from "./v2";
import { decodeV3, encodeV3 } from "./v3";

/** A URL fragment that the app can't decode into a Bundle. */
export class DecodeError extends Error {
	override name = "DecodeError";
}

/** The URL format version the app writes in the address bar. */
const addressVersion = "2";
/** The URL format version Copy link writes, shorter but slow to write and read (ADR-0015). */
const linkVersion = "3";

/**
 * One decoder per URL format version, each turning its format into the
 * current Bundle (ADR-0004).
 */
const decoders = new Map<string, (payload: string) => Promise<Bundle>>([
	["1", decodeV1],
	["2", decodeV2],
	["3", async (payload) => decodeV3(payload)],
]);

/**
 * Encodes a Bundle as a URL fragment (without the `#`) for the address bar:
 * its format version, a `.`, then the Bundle in that format version.
 */
export async function encodeBundle(bundle: Bundle): Promise<string> {
	return `${addressVersion}.${await encodeV2(bundle)}`;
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
 * in the format version made for links, unless the address bar's own version
 * is shorter or that version can't hold the Bundle. Writing a large Bundle
 * takes most of a second, so the app calls this in a web worker.
 * Rejects with a `DecodeError` when `address` isn't a Bundle.
 */
export async function linkFragment(address: string): Promise<string> {
	const bundle = await decodeBundle(address);
	const inAddress = await encodeBundle(bundle);
	let link: string;
	try {
		link = `${linkVersion}.${encodeV3(bundle)}`;
	} catch (error) {
		console.error(error);
		return inAddress;
	}
	return link.length < inAddress.length ? link : inAddress;
}

/**
 * The URL fragment the address bar shows once the link fragment `link` is
 * open: the same Bundle in the address bar's version when the link is in the
 * version made for links, which is slow to read and to write; otherwise the
 * link itself. Reading a large Bundle takes most of a second, so the app
 * calls this in a web worker.
 * Rejects with a `DecodeError` when `link` is in that version and isn't a Bundle.
 */
export async function addressFragment(link: string): Promise<string> {
	if (!isInLinkVersion(link)) return link;
	return encodeBundle(await decodeBundle(link));
}

/** Whether the URL fragment `fragment` is in the format version made for links. */
export function isInLinkVersion(fragment: string): boolean {
	return fragment.startsWith(`${linkVersion}.`);
}

/** The link worker's tasks, by name: `linkFragment` and `addressFragment`. */
export const linkTasks = { link: linkFragment, address: addressFragment };
