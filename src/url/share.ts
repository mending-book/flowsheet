import type { Bundle } from "../bundle";
import { decodeBundle, decodeVersioned, encodeBundle } from "./codec";
import { decodeShareV1, encodeShareV1 } from "./share/v1";

// Share links, which Copy link writes (ADR-0015): the whole Bundle, about half
// as long as in the app's address, at a page of their own (`share/index.html`)
// and in their own format versions. Writing or reading a large Bundle takes
// most of a second, so both are done in a web worker (`inWorker.ts`).

/**
 * The address of the share link with the fragment `fragment`: the page
 * `share/index.html` under the app's address. Every share link has it,
 * forever (ADR-0004).
 */
export function shareHref(fragment: string): string {
	return `${import.meta.env.BASE_URL}share/#${fragment}`;
}

/** The share-link format version Copy link writes. */
const currentVersion = "1";

/**
 * One decoder per share-link format version, each turning its format into
 * the current Bundle (ADR-0004).
 */
const decoders = new Map<string, (payload: string) => Promise<Bundle>>([
	["1", async (payload) => decodeShareV1(payload)],
]);

/**
 * Encodes a Bundle as a share link's fragment (without the `#`): the current
 * share-link format version, a `.`, then the Bundle in that version.
 * Throws when that version can't hold the Bundle.
 */
export function encodeShared(bundle: Bundle): string {
	return `${currentVersion}.${encodeShareV1(bundle)}`;
}

/**
 * Decodes a share link's fragment (without the `#`) in any share-link format
 * version. Rejects with a `DecodeError` when it isn't a Bundle.
 */
export function decodeShared(fragment: string): Promise<Bundle> {
	return decodeVersioned(decoders, fragment);
}

/**
 * The share link's fragment for the Bundle in the page's fragment `address`.
 * Rejects with a `DecodeError` when `address` isn't a Bundle, and with
 * another error when the share-link format can't hold it.
 */
export async function shareFragment(address: string): Promise<string> {
	return encodeShared(await decodeBundle(address));
}

/**
 * The page's fragment for the Bundle in the share link's fragment `shared`.
 * Rejects with a `DecodeError` when `shared` isn't a Bundle.
 */
export async function addressFragment(shared: string): Promise<string> {
	return encodeBundle(await decodeShared(shared));
}

/** The share worker's tasks, by name: `shareFragment` and `addressFragment`. */
export const shareTasks = { share: shareFragment, address: addressFragment };
