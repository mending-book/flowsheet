import { afterEach, describe, expect, it, vi } from "vitest";
import { type Fetch, type FetchedPreset, fetchPreset } from "./fetchPreset";
import { type Preset, writePreset } from "./preset";

const url = "https://presets.example/vanilla.json";

const vanilla: Preset = {
	items: [{ id: "minecraft:stick", name: "Stick", unit: "pieces" }],
	tags: [],
	recipes: [
		{
			machine: "Crafting Table",
			ingredients: [],
			outputs: [{ item: "minecraft:stick", amount: 4 }],
		},
	],
};

/** What `fetch` was asked for. */
interface FetchCall {
	url: string;
	init: RequestInit;
}

/** A `fetch` that answers each request with `respond`, and the requests it was asked for. */
function server(respond: (call: FetchCall) => Response | Promise<Response>) {
	const requests: FetchCall[] = [];
	const fetch: Fetch = async (url, init) => {
		const request = { url, init };
		requests.push(request);
		return respond(request);
	};
	return { fetch, requests };
}

/** An answer of `body`, from `at` once any redirects are followed. */
function answer(
	body: BodyInit | null,
	{ status = 200, at = url }: { status?: number; at?: string } = {},
): Response {
	const response = new Response(body, { status });
	Object.defineProperty(response, "url", { value: at });
	return response;
}

/** Fetches `url` from `fetch`, never cancelled. */
function fetchFrom(fetch: Fetch, from = url) {
	return fetchPreset(from, fetch, new AbortController().signal);
}

describe("fetchPreset", () => {
	it("reads the Preset in the file at the URL, sending no cookies and no referrer", async () => {
		const { fetch, requests } = server(() => answer(writePreset(vanilla)));

		expect(await fetchFrom(fetch)).toEqual({ preset: vanilla });
		expect(requests).toMatchObject([
			{ url, init: { credentials: "omit", referrerPolicy: "no-referrer" } },
		]);
	});

	it.each([
		"http://presets.example/vanilla.json",
		"ftp://presets.example/vanilla.json",
		"presets.example/vanilla.json",
		"https:/",
		"javascript:alert(1)",
	])("sends nothing for %s, which isn't an https URL", async (from) => {
		const { fetch, requests } = server(() => answer(writePreset(vanilla)));

		expect(await fetchFrom(fetch, from)).toEqual({ problem: "notHttps" });
		expect(requests).toEqual([]);
	});

	it("can't reach a URL that gets no answer, which is how a browser tells of a wrong address, no connection, and a site that doesn't let other sites read it", async () => {
		const { fetch } = server(() => {
			throw new TypeError("Failed to fetch");
		});

		expect(await fetchFrom(fetch)).toEqual({ problem: "unreachable" });
	});

	it("can't reach a URL that redirects to one that isn't https", async () => {
		const { fetch } = server(() =>
			answer(writePreset(vanilla), {
				at: "http://presets.example/vanilla.json",
			}),
		);

		expect(await fetchFrom(fetch)).toEqual({ problem: "unreachable" });
	});

	it("reads a Preset from where an https URL redirects to another https URL", async () => {
		const { fetch } = server(() =>
			answer(writePreset(vanilla), { at: "https://cdn.example/v2.json" }),
		);

		expect(await fetchFrom(fetch)).toEqual({ preset: vanilla });
	});

	it.each([404, 403, 500])(
		"says the file isn't there when the answer is %i",
		async (status) => {
			const { fetch } = server(() => answer("Not Found", { status }));

			expect(await fetchFrom(fetch)).toEqual({ problem: "notThere", status });
		},
	);

	it.each<[string, BodyInit | null]>([
		["a page", "<!doctype html><title>Presets</title>"],
		["JSON of something else", '{"name": "vanilla"}'],
		["nothing", null],
		["bytes that aren't UTF-8 text", new Uint8Array([0x7b, 0xff, 0xfe, 0x7d])],
	])(
		"says that %s isn't a Preset, with the reason for whoever made it",
		async (_, body) => {
			const { fetch } = server(() => answer(body));

			expect(await fetchFrom(fetch)).toEqual({
				problem: "notPreset",
				reason: expect.any(String),
			});
		},
	);

	it("says that a Preset of a newer format needs a newer version of the app", async () => {
		const { fetch } = server(() => answer('{"flowsheetPreset": 2}'));

		expect(await fetchFrom(fetch)).toEqual({
			problem: "newerFormat",
			reason: expect.any(String),
		});
	});

	describe("size", () => {
		const fiveMB = 5 * 1024 * 1024;

		it("reads a file of 5 MB", async () => {
			const file = writePreset(vanilla).padEnd(fiveMB, " ");
			const { fetch } = server(() => answer(file));

			expect(await fetchFrom(fetch)).toEqual({ preset: vanilla });
		});

		it("stops reading past 5 MB, whatever Content-Length says", async () => {
			const chunk = 64 * 1024;
			let sent = 0;
			let stopped = false;
			const endless = new ReadableStream<Uint8Array>({
				pull: (controller) => {
					sent += chunk;
					controller.enqueue(new Uint8Array(chunk).fill(0x20));
				},
				cancel: () => {
					stopped = true;
				},
			});
			const { fetch } = server(() => {
				const response = answer(endless);
				response.headers.set("Content-Length", "299000");
				return response;
			});

			expect(await fetchFrom(fetch)).toEqual({ problem: "tooLarge" });
			expect(stopped).toBe(true);
			expect(sent).toBeLessThanOrEqual(fiveMB + 2 * chunk);
		});
	});

	describe("waiting", () => {
		/** A server that never answers, as `fetch` does until its request is cancelled. */
		const silent = () =>
			server(
				({ init }) =>
					new Promise<Response>((_, reject) => {
						init.signal?.addEventListener("abort", () =>
							reject(init.signal?.reason),
						);
					}),
			);

		afterEach(() => {
			vi.useRealTimers();
		});

		it("gives up after 30 seconds, as on a URL that gets no answer", async () => {
			vi.useFakeTimers();
			const { fetch, requests } = silent();
			let fetched: FetchedPreset | undefined;
			fetchFrom(fetch).then((result) => {
				fetched = result;
			});

			await vi.advanceTimersByTimeAsync(29_999);
			expect(fetched).toBeUndefined();
			await vi.advanceTimersByTimeAsync(1);
			expect(fetched).toEqual({ problem: "unreachable" });
			expect(requests[0]?.init.signal?.aborted).toBe(true);
		});

		it("cancels the request when it is cancelled, and gives nothing", async () => {
			const { fetch, requests } = silent();
			const cancel = new AbortController();
			const fetched = fetchPreset(url, fetch, cancel.signal);

			cancel.abort();

			await expect(fetched).rejects.toThrow(DOMException);
			expect(requests[0]?.init.signal?.aborted).toBe(true);
		});
	});
});
