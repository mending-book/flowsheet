import { describe, expect, it } from "vitest";
import type { Bundle } from "../bundle";
import { Fraction } from "../fraction";
import { DecodeError, decodeBundle, encodeBundle } from "./codec";

const log = "a:oak_log";
const nail = "a:nail";
const planks = "a:oak_planks";
const logs = "#a:logs";

/** Oak Planks sawn from any Log and Nails, with a chance of a Nail back. Nails have no display name, and the Tag has one of its own. */
const sawmill: Bundle = {
	name: "Sawmill",
	items: [
		{ id: log, name: "Oak Log", unit: "pieces" },
		{ id: nail, name: "", unit: "mB" },
		{ id: planks, name: "Oak Planks", unit: "pieces", chosenRecipe: 0 },
	],
	tags: [{ id: logs, name: "Any Log", unit: "pieces", items: [planks, log] }],
	recipes: [
		{
			machine: "Saw",
			ingredients: [
				{ tag: logs, amount: 1 },
				{ item: nail, amount: 200 },
			],
			outputs: [
				{ item: planks, amount: 4 },
				{ item: nail, amount: 1, chance: 12.5 },
			],
		},
	],
	flowsheets: [
		{
			name: "Planks",
			mode: "total",
			rateUnit: "minute",
			streams: [
				{ item: planks, stream: 1, fixed: Fraction.of(12) },
				{ item: log, stream: 3 },
			],
			targets: [{ item: planks, stream: 1, amount: Fraction.of(8) }],
			processes: [{ recipe: 0, fixed: { runs: Fraction.of(3) } }],
			draws: [{ process: 0, item: log, stream: 3, tag: logs }],
			puts: [{ process: 0, item: planks, stream: 1 }],
		},
	],
};

/** The text of `sawmill` in format version 2, in order. */
const sawmillTexts = {
	name: "Sawmill" as unknown,
	itemIds: [log, nail, planks] as unknown,
	machines: ["Saw"] as unknown,
	tagIds: [logs] as unknown,
	names: ["Any Log"] as unknown,
	chances: [12.5] as unknown,
	flowsheetNames: ["Planks"] as unknown,
	amounts: ["12", "8", "3"] as unknown,
	/** Nothing follows them. */
	end: undefined as unknown,
};

/** The columns of `sawmill` in format version 2, in order, as bytes. */
const sawmillColumns = {
	recipes: [1],
	recipeMachines: [0],
	ingredientCounts: [2],
	outputCounts: [2],
	/** The Tag, then no Tag. */
	ingredientTags: [1, 0],
	/** Nail, 1 after the start. */
	ingredientItems: [2],
	/** 200 is 72 + 128 × 1. */
	ingredientAmounts: [1, 72 + 128, 1],
	/** Oak Planks, 2 after the start, then Nail, 1 back. */
	outputItems: [4, 1],
	outputAmounts: [4, 1],
	outputChances: [0, 1],
	/** Made from the ID, none, and made from the ID. */
	itemNames: [0, 1, 0],
	itemUnits: [0, 1, 0],
	chosenRecipes: [0, 0, 1],
	/** One of its own. */
	tagNames: [2],
	tagUnits: [0],
	tagItemCounts: [2],
	/** Oak Planks, 2 after the start, then Oak Log, 2 back. */
	tagItems: [4, 3],
	mode: [0],
	rateUnit: [1],
	streams: [2],
	targets: [1],
	processes: [1],
	draws: [1],
	puts: [1],
	streamItems: [2, 0],
	streamNumbers: [1, 3],
	streamsFixed: [1, 0],
	targetStreams: [0],
	processRecipes: [0],
	processFixes: [1],
	drawProcesses: [0],
	drawStreams: [1],
	drawTags: [1],
	putProcesses: [0],
	putStreams: [0],
	end: [] as number[],
};

/** The bytes of `sawmill` in format version 2 before the DEFLATE, with the texts and columns given here in place of its own. */
function bytesOf(changes: Changes = {}): Uint8Array<ArrayBuffer> {
	const texts = { ...sawmillTexts, ...changes.texts };
	const columns = { ...sawmillColumns, ...changes.columns };
	return Uint8Array.from([
		...new TextEncoder().encode(
			JSON.stringify(Object.values(texts).filter((text) => text !== undefined)),
		),
		0,
		...Object.values(columns).flat(),
	]);
}

type Changes = {
	texts?: Partial<typeof sawmillTexts>;
	columns?: Partial<typeof sawmillColumns>;
};

/** `bytes` as a fragment in version 2's address-bar mode: raw DEFLATE, then base64url. */
async function version2(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
	const compressed = new Blob([bytes])
		.stream()
		.pipeThrough(new CompressionStream("deflate-raw"));
	const base64 = btoa(
		String.fromCharCode(
			...new Uint8Array(await new Response(compressed).arrayBuffer()),
		),
	);
	return `2.d${base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

/** The bytes in a fragment in version 2's address-bar mode, which `version2` would write. */
async function readVersion2(fragment: string): Promise<Uint8Array> {
	const base64 = fragment
		.replace(/^2\.d/, "")
		.replace(/-/g, "+")
		.replace(/_/g, "/");
	const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
	const inflated = new Blob([bytes])
		.stream()
		.pipeThrough(new DecompressionStream("deflate-raw"));
	return new Uint8Array(await new Response(inflated).arrayBuffer());
}

describe("URL format version 2", () => {
	it("writes the texts and then the columns, without a name that can be made from its ID", async () => {
		expect(await readVersion2(await encodeBundle(sawmill))).toEqual(bytesOf());
	});

	it("opens what it wrote", async () => {
		expect(await decodeBundle(await version2(bytesOf()))).toEqual(sawmill);
	});

	it("can't be opened in a mode it doesn't have, or without a mode", async () => {
		const payload = (await version2(bytesOf())).slice("2.d".length);

		for (const fragment of [`2.x${payload}`, `2.${payload}`, "2."]) {
			await expect(decodeBundle(fragment)).rejects.toThrow(DecodeError);
		}
	});

	it("forgets a Default Recipe that doesn't make its Item, as an edit of the Recipe would", async () => {
		const fragment = await version2(
			bytesOf({ columns: { chosenRecipes: [1, 0, 1] } }),
		);
		expect(await decodeBundle(fragment)).toEqual(sawmill);
	});

	it.each<[string, Changes]>([
		["a Bundle name that isn't text", { texts: { name: 7 } }],
		["Items that aren't a list", { texts: { itemIds: log } }],
		["an Item ID that isn't text", { texts: { itemIds: [log, 7, planks] } }],
		["an empty Item ID", { texts: { itemIds: [log, "", planks] } }],
		["an Item ID listed twice", { texts: { itemIds: [log, planks, planks] } }],
		["a Tag ID without its #", { texts: { tagIds: ["a:logs"] } }],
		["a Tag ID of only a #", { texts: { tagIds: ["#"] } }],
		[
			"a Tag ID listed twice",
			{
				texts: { tagIds: [logs, logs] },
				columns: {
					tagNames: [2, 0],
					tagUnits: [0, 0],
					tagItemCounts: [2, 0],
				},
			},
		],
		["a Machine that isn't text", { texts: { machines: [7] } }],
		["a Machine not listed", { columns: { recipeMachines: [1] } }],
		["a name that isn't text", { texts: { names: [7] } }],
		["fewer names than it needs", { texts: { names: [] } }],
		["more names than it needs", { texts: { names: ["Any Log", "Log"] } }],
		["an unknown way to name an Item", { columns: { itemNames: [0, 3, 0] } }],
		["a Flowsheet name that isn't text", { texts: { flowsheetNames: [7] } }],
		["an unknown unit", { columns: { itemUnits: [0, 2, 0] } }],
		["an unknown unit of a Tag", { columns: { tagUnits: [2] } }],
		["a Default Recipe not listed", { columns: { chosenRecipes: [0, 0, 2] } }],
		[
			"a Recipe without Outputs",
			{
				columns: {
					outputCounts: [0],
					outputItems: [],
					outputAmounts: [],
					outputChances: [],
				},
			},
		],
		[
			"an Ingredient of a Tag not listed",
			{ columns: { ingredientTags: [2, 0] } },
		],
		[
			"an Ingredient of an Item not listed",
			{ columns: { ingredientItems: [6] } },
		],
		[
			"an Output of an Item before the first",
			{ columns: { outputItems: [4, 5] } },
		],
		["an Ingredient's amount of 0", { columns: { ingredientAmounts: [1, 0] } }],
		["an Output's amount of 0", { columns: { outputAmounts: [0, 1] } }],
		[
			"an amount too large to be exact",
			{
				columns: {
					outputAmounts: [255, 255, 255, 255, 255, 255, 255, 127, 1],
				},
			},
		],
		["a chance not listed", { columns: { outputChances: [0, 2] } }],
		["a chance of 0", { texts: { chances: [0] } }],
		["a chance of 100", { texts: { chances: [100] } }],
		["a chance that isn't a number", { texts: { chances: ["12.5"] } }],
		["a Tag with an Item not listed", { columns: { tagItems: [4, 2] } }],
		["a Tag with an Item twice", { columns: { tagItems: [4, 0] } }],
		["an unknown mode", { columns: { mode: [2] } }],
		["an unknown rate unit", { columns: { rateUnit: [3] } }],
		["a Stream of an Item not listed", { columns: { streamItems: [2, 3] } }],
		["a Stream numbered 0", { columns: { streamNumbers: [1, 0] } }],
		[
			"a Stream listed twice",
			{ columns: { streamItems: [2, 2], streamNumbers: [1, 1] } },
		],
		[
			"a Stream that is neither fixed nor not",
			{ columns: { streamsFixed: [2, 0] } },
		],
		[
			"a Stream that nothing connects to and no Target takes from",
			{
				columns: {
					draws: [0],
					drawProcesses: [],
					drawStreams: [],
					drawTags: [],
				},
			},
		],
		["a Target of a Stream not listed", { columns: { targetStreams: [2] } }],
		["a Target amount of 0", { texts: { amounts: ["12", "0", "3"] } }],
		["an amount below 0", { texts: { amounts: ["-12", "8", "3"] } }],
		["an amount that isn't text", { texts: { amounts: [12, "8", "3"] } }],
		[
			"an amount written as a decimal",
			{ texts: { amounts: ["12.0", "8", "3"] } },
		],
		[
			"an amount not in lowest terms",
			{ columns: { mode: [1] }, texts: { amounts: ["2/4", "8", "3"] } },
		],
		["fewer amounts than it needs", { texts: { amounts: ["12", "8"] } }],
		[
			"more amounts than it needs",
			{ texts: { amounts: ["12", "8", "3", "1"] } },
		],
		[
			"a Target amount that isn't whole in total mode",
			{ texts: { amounts: ["12", "1/2", "3"] } },
		],
		[
			"a fixed amount of a Stream that isn't whole in total mode",
			{ texts: { amounts: ["1/2", "8", "3"] } },
		],
		[
			"a fixed amount of a Stream no Process puts into",
			{ columns: { streamsFixed: [0, 1] } },
		],
		[
			"a fixed Process whose Runs aren't whole",
			{ texts: { amounts: ["12", "8", "3/2"] } },
		],
		["a Process fixed at its Runs in rate mode", { columns: { mode: [1] } }],
		[
			"a Process fixed by an Output in total mode",
			{ columns: { processFixes: [4] } },
		],
		[
			"a Process fixed by an Item its Recipe doesn't make",
			{ columns: { mode: [1], processFixes: [2] } },
		],
		[
			"a Process fixed by an Item not listed",
			{ columns: { mode: [1], processFixes: [5] } },
		],
		["a Process of a Recipe not listed", { columns: { processRecipes: [1] } }],
		["a draw of a Process not listed", { columns: { drawProcesses: [1] } }],
		["a draw from a Stream not listed", { columns: { drawStreams: [2] } }],
		["a draw for a Tag not listed", { columns: { drawTags: [2] } }],
		[
			"a draw listed twice",
			{
				columns: {
					draws: [2],
					drawProcesses: [0, 0],
					drawStreams: [1, 1],
					drawTags: [1, 1],
				},
			},
		],
		["a put of a Process not listed", { columns: { putProcesses: [1] } }],
		["a put into a Stream not listed", { columns: { putStreams: [2] } }],
		[
			"an Output that goes into two Streams",
			{
				columns: {
					streamItems: [2, 2],
					puts: [2],
					putProcesses: [0, 0],
					putStreams: [0, 1],
				},
			},
		],
		["a text too many", { texts: { end: [] } }],
		["fewer numbers than it needs", { columns: { putStreams: [] } }],
		["more numbers than it needs", { columns: { end: [0] } }],
		["a number that is cut off", { columns: { putStreams: [128] } }],
		[
			"more Recipes than any list can have",
			{ columns: { recipes: [255, 255, 255, 255, 255, 255, 255, 15] } },
		],
	])("refuses %s", async (_, changes) => {
		await expect(
			decodeBundle(await version2(bytesOf(changes))),
		).rejects.toThrow(DecodeError);
	});

	it("refuses text without an end, and text that isn't a list", async () => {
		const bytes = (text: string) => new TextEncoder().encode(text);
		for (const text of ["[]", '{"name":""}\0', "null\0", "\0"]) {
			await expect(decodeBundle(await version2(bytes(text)))).rejects.toThrow(
				DecodeError,
			);
		}
	});

	it("keeps a draw of an Item and one for a Tag from the same Stream apart", async () => {
		const both = bytesOf({
			columns: {
				draws: [2],
				drawProcesses: [0, 0],
				drawStreams: [1, 1],
				drawTags: [1, 0],
			},
		});
		const opened = await decodeBundle(await version2(both));
		expect(opened.flowsheets[0]?.draws).toEqual([
			{ process: 0, item: log, stream: 3, tag: logs },
			{ process: 0, item: log, stream: 3 },
		]);
	});
});
