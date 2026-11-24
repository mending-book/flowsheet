import { type Bundle, emptyBundle } from "../bundle";
import { decodeV1, encodeV1 } from "./v1";

/** A URL fragment that the app can't decode into a Bundle. */
export class DecodeError extends Error {
	override name = "DecodeError";
}

/**
 * Encodes a Bundle as a URL fragment (without the `#`), in the current URL
 * format version.
 */
export async function encodeBundle(bundle: Bundle): Promise<string> {
	return `1.${await encodeV1(bundle)}`;
}

/**
 * One decoder per URL format version, each turning its format into the
 * current Bundle (ADR-0004).
 */
const decoders = new Map<string, (payload: string) => Promise<Bundle>>([
	["1", decodeV1],
]);

/**
 * Decodes a URL fragment (without the `#`): the format version, a `.`, then
 * the Bundle in that format version. An empty fragment is an empty Bundle.
 * Rejects with a `DecodeError` when the fragment isn't a Bundle.
 */
export async function decodeBundle(fragment: string): Promise<Bundle> {
	if (fragment === "") return emptyBundle;
	const dot = fragment.indexOf(".");
	const decode = decoders.get(fragment.slice(0, dot));
	if (dot === -1 || !decode) {
		throw new DecodeError("The URL fragment has no known format version");
	}
	try {
		return await decode(fragment.slice(dot + 1));
	} catch (cause) {
		throw new DecodeError(
			`The URL fragment isn't a format-${fragment.slice(0, dot)} Bundle`,
			{
				cause,
			},
		);
	}
}
