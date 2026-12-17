import { type ReadPreset, readPreset } from "./preset";

/** The browser's `fetch`, or one that stands in for it. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/**
 * What fetching a Preset's URL came to: the Preset, or why it can't be used.
 * A file that isn't a Preset, or is of a newer format, says why as
 * `readPreset` does.
 */
export type FetchedPreset =
	| ReadPreset
	| { problem: "notHttps" | "unreachable" | "tooLarge" }
	/** The server answered with an error, such as 404. */
	| { problem: "notThere"; status: number };

/** How long, in milliseconds, a Preset's file may take to arrive before it is given up on. */
const timeLimit = 30_000;

/**
 * Fetches the Preset at `url` with `fetch`. The file comes from a stranger's
 * server, so only an `https` URL is fetched, and the request carries no
 * cookies and no referrer. It is given up on after 30 seconds, as a URL that
 * gets no answer, and cancelled when `signal` aborts: then it throws the
 * signal's reason. Every value in the file goes through `readPreset`.
 */
export async function fetchPreset(
	url: string,
	fetch: Fetch,
	signal: AbortSignal,
): Promise<FetchedPreset> {
	if (!isHttps(url)) return { problem: "notHttps" };
	signal.throwIfAborted();
	const stop = new AbortController();
	const cancel = () => stop.abort(signal.reason);
	signal.addEventListener("abort", cancel);
	const timer = setTimeout(() => stop.abort(), timeLimit);
	try {
		return await fetchFile(url, fetch, stop.signal);
	} catch {
		signal.throwIfAborted();
		// Given up on, or no answer. The browser doesn't say why: a wrong
		// address, no connection, or a site that doesn't let others read it.
		return { problem: "unreachable" };
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", cancel);
	}
}

/** Fetches the Preset at `url`. Throws when no answer comes, or the answer stops. */
async function fetchFile(
	url: string,
	fetch: Fetch,
	signal: AbortSignal,
): Promise<FetchedPreset> {
	const response = await fetch(url, {
		credentials: "omit",
		referrerPolicy: "no-referrer",
		signal,
	});
	// After redirects too.
	if (!isHttps(response.url)) {
		discard(response);
		return { problem: "unreachable" };
	}
	if (!response.ok) {
		discard(response);
		return { problem: "notThere", status: response.status };
	}
	const bytes = await readAtMost(response, sizeLimit);
	if (!bytes) return { problem: "tooLarge" };
	let text: string;
	try {
		text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return { problem: "notPreset", reason: "The file isn't UTF-8 text" };
	}
	return readPreset(text);
}

/**
 * The most bytes a Preset's file may have. Vanilla Minecraft and Create together
 * come to about 0.6 MB, or 0.9 MB indented.
 */
const sizeLimit = 5 * 1024 * 1024;

/**
 * The body of `response`, counted while it is read, or null when it has more
 * than `limit` bytes: reading stops there. `Content-Length` can be missing or
 * give the compressed size, so it isn't enough.
 */
async function readAtMost(
	response: Response,
	limit: number,
): Promise<Uint8Array | null> {
	if (!response.body) return new Uint8Array();
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (let read = await reader.read(); !read.done; read = await reader.read()) {
		size += read.value.byteLength;
		if (size > limit) {
			reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(read.value);
	}
	const bytes = new Uint8Array(size);
	let at = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, at);
		at += chunk.byteLength;
	}
	return bytes;
}

/** Stops reading the body of `response`, which won't be used. */
function discard(response: Response): void {
	response.body?.cancel().catch(() => {});
}

/** Whether `url` is a whole URL that starts with `https:`. */
function isHttps(url: string): boolean {
	try {
		return new URL(url).protocol === "https:";
	} catch {
		return false;
	}
}
