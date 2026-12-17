import { type Bundle, emptyBundle } from "../bundle";
import { decodeV1 } from "./v1";
import { decodeV2, encodeV2 } from "./v2";

/** A URL fragment that the app can't decode into a Bundle. */
export class DecodeError extends Error {
	override name = "DecodeError";
}

/** The URL format version the app writes. */
const currentVersion = "2";

/**
 * One decoder per URL format version, each turning its format into the
 * current Bundle (ADR-0004).
 */
const decoders = new Map<string, (payload: string) => Promise<Bundle>>([
	["1", decodeV1],
	["2", decodeV2],
]);

/**
 * Encodes a Bundle as a URL fragment (without the `#`): the current format
 * version, a `.`, then the Bundle in that format version.
 */
export async function encodeBundle(bundle: Bundle): Promise<string> {
	return `${currentVersion}.${await encodeV2(bundle)}`;
}

/**
 * Decodes a URL fragment (without the `#`) written by `encodeBundle` in any
 * format version. An empty fragment is an empty Bundle.
 * Rejects with a `DecodeError` when the fragment isn't a Bundle.
 */
export async function decodeBundle(fragment: string): Promise<Bundle> {
	if (fragment === "") return emptyBundle;
	return decodeVersioned(decoders, fragment);
}

/**
 * Decodes `fragment`: a format version, a `.`, then a Bundle in that version,
 * which its decoder in `decoders` reads. Share links have their own versions
 * (`share.ts`).
 * Rejects with a `DecodeError` when the fragment isn't a Bundle.
 */
export async function decodeVersioned(
	decoders: Map<string, (payload: string) => Promise<Bundle>>,
	fragment: string,
): Promise<Bundle> {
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
