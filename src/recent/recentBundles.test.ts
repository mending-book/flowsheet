import { describe, expect, it } from "vitest";
import { type Bundle, emptyBundle, emptyFlowsheet } from "../bundle";
import { createRecentStore } from "./recentBundles";

const brass: Bundle = {
	name: "",
	items: [
		{ id: "create:zinc_ingot", name: "아연 주괴", unit: "pieces" },
		{ id: "create:brass_ingot", name: "황동 주괴", unit: "pieces" },
	],
	tags: [],
	recipes: [],
	flowsheets: [],
};

/** Browser storage that keeps everything in memory, as `localStorage` would. */
function memoryStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => {
			values.set(key, value);
		},
	};
}

describe("Recent Bundles", () => {
	it("lists a Bundle when it is opened", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);

		store.opened("1.brass", brass);

		expect(store.snapshot().list).toEqual([
			{ fragment: "1.brass", edited: 1000 },
		]);
	});

	it("keeps the list after the tab is closed", () => {
		const storage = memoryStorage();
		createRecentStore(
			() => storage,
			() => 1000,
		).opened("1.brass", brass);
		createRecentStore(
			() => storage,
			() => 2000,
		).opened("1.andesite", brass);

		const reopened = createRecentStore(
			() => storage,
			() => 3000,
		);

		expect(reopened.snapshot().list).toEqual([
			{ fragment: "1.andesite", edited: 2000 },
			{ fragment: "1.brass", edited: 1000 },
		]);
	});

	it("keeps one entry for a Bundle opened again", () => {
		const storage = memoryStorage();
		createRecentStore(
			() => storage,
			() => 1000,
		).opened("1.brass", brass);
		createRecentStore(
			() => storage,
			() => 2000,
		).opened("1.andesite", brass);

		const store = createRecentStore(
			() => storage,
			() => 3000,
		);
		store.opened("1.brass", brass);

		expect(store.snapshot().list).toEqual([
			{ fragment: "1.andesite", edited: 2000 },
			{ fragment: "1.brass", edited: 1000 },
		]);
	});

	it("moves a Bundle's entry along with its edits", () => {
		const storage = memoryStorage();
		let time = 1000;
		const store = createRecentStore(
			() => storage,
			() => time,
		);
		store.opened("1.brass", brass);
		createRecentStore(
			() => storage,
			() => 2000,
		).opened("1.andesite", brass);

		time = 3000;
		store.rewrote("1.brass", "1.brass-edited", brass);

		expect(store.snapshot().list).toEqual([
			{ fragment: "1.brass-edited", edited: 3000 },
			{ fragment: "1.andesite", edited: 2000 },
		]);
	});

	it("gives each tab its own entry when two tabs edit the same link", () => {
		const storage = memoryStorage();
		const first = createRecentStore(
			() => storage,
			() => 2000,
		);
		const second = createRecentStore(
			() => storage,
			() => 3000,
		);
		first.opened("1.brass", brass);
		second.opened("1.brass", brass);

		first.rewrote("1.brass", "1.brass-first", brass);
		second.rewrote("1.brass", "1.brass-second", brass);

		expect(second.snapshot().list).toEqual([
			{ fragment: "1.brass-second", edited: 3000 },
			{ fragment: "1.brass-first", edited: 2000 },
		]);
	});

	it("marks no Bundle open once the tab's URL holds none", () => {
		const store = createRecentStore(
			() => memoryStorage(),
			() => 1000,
		);
		store.opened("1.brass", brass);

		store.closed();

		expect(store.snapshot().current).toBeNull();
	});

	it("leaves out a Bundle with nothing in it", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);

		store.opened("", emptyBundle);

		expect(store.snapshot().list).toEqual([]);
	});

	it("lists a Bundle that holds only a Flowsheet", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);

		store.opened("1.tools", { ...emptyBundle, flowsheets: [emptyFlowsheet] });

		expect(store.snapshot().list).toEqual([
			{ fragment: "1.tools", edited: 1000 },
		]);
	});

	it("drops a Bundle's entry when its edits leave nothing in it", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);
		store.opened("1.brass", brass);

		store.rewrote("1.brass", "1.empty", emptyBundle);

		expect(store.snapshot().list).toEqual([]);
	});

	it("keeps one entry when an edit makes a Bundle the same as another listed one", () => {
		const storage = memoryStorage();
		let time = 1000;
		const store = createRecentStore(
			() => storage,
			() => time,
		);
		store.opened("1.brass", brass);
		createRecentStore(
			() => storage,
			() => 2000,
		).opened("1.andesite", brass);

		time = 3000;
		store.rewrote("1.brass", "1.andesite", brass);

		expect(store.snapshot().list).toEqual([
			{ fragment: "1.andesite", edited: 3000 },
		]);
	});

	it("keeps the 20 most recently edited Bundles", () => {
		const storage = memoryStorage();
		let time = 0;
		const store = createRecentStore(
			() => storage,
			() => time,
		);

		for (time = 1; time <= 21; time++) store.opened(`1.bundle-${time}`, brass);

		const { list } = store.snapshot();
		expect(list).toHaveLength(20);
		expect(list[0]).toEqual({ fragment: "1.bundle-21", edited: 21 });
		expect(list.at(-1)).toEqual({ fragment: "1.bundle-2", edited: 2 });
	});

	it("removes an entry the player removes", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);
		store.opened("1.brass", brass);
		store.opened("1.andesite", brass);

		store.remove("1.brass");

		expect(
			createRecentStore(
				() => storage,
				() => 2000,
			).snapshot().list,
		).toEqual([{ fragment: "1.andesite", edited: 1000 }]);
	});

	it("knows which entry holds the Bundle open in its tab", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);
		const other = createRecentStore(
			() => storage,
			() => 1000,
		);

		store.opened("1.brass", brass);
		other.opened("1.andesite", brass);
		store.rewrote("1.brass", "1.brass-edited", brass);

		expect(store.snapshot().current).toBe("1.brass-edited");
		expect(other.snapshot().current).toBe("1.andesite");
	});

	it("tells its subscribers when the list changes, until they unsubscribe", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);
		const seen: string[][] = [];
		const unsubscribe = store.subscribe(() => {
			seen.push(store.snapshot().list.map((entry) => entry.fragment));
		});

		store.opened("1.brass", brass);
		store.rewrote("1.brass", "1.brass-edited", brass);
		unsubscribe();
		store.remove("1.brass-edited");

		expect(seen).toEqual([["1.brass"], ["1.brass-edited"]]);
	});

	it("shows what other tabs changed while nothing watched the list", () => {
		const storage = memoryStorage();
		const store = createRecentStore(
			() => storage,
			() => 1000,
		);
		store.opened("1.brass", brass);
		createRecentStore(
			() => storage,
			() => 2000,
		).opened("1.andesite", brass);

		store.subscribe(() => {});

		expect(store.snapshot().list).toEqual([
			{ fragment: "1.andesite", edited: 2000 },
			{ fragment: "1.brass", edited: 1000 },
		]);
	});

	it("stores the list under a key that names the app", () => {
		// Other sites served from the same address share browser storage.
		const keys = new Set<string>();
		const storage = memoryStorage();
		const store = createRecentStore(
			() => ({
				getItem: storage.getItem,
				setItem: (key: string, value: string) => {
					keys.add(key);
					storage.setItem(key, value);
				},
			}),
			() => 1000,
		);

		store.opened("1.brass", brass);

		expect([...keys]).toEqual(["flowsheet:recent-bundles"]);
	});

	it("is empty when browser storage is blocked", () => {
		const store = createRecentStore(
			() => {
				throw new DOMException("Access is denied", "SecurityError");
			},
			() => 1000,
		);

		store.opened("1.brass", brass);
		store.rewrote("1.brass", "1.brass-edited", brass);
		store.remove("1.brass-edited");

		expect(store.snapshot().list).toEqual([]);
	});

	it("keeps the most recent Bundles that fit when browser storage is full", () => {
		const storage = memoryStorage();
		// Room for two of these entries, not three.
		const full = {
			getItem: storage.getItem,
			setItem: (key: string, value: string) => {
				if (value.length > 150) {
					throw new DOMException(
						"The quota has been exceeded.",
						"QuotaExceededError",
					);
				}
				storage.setItem(key, value);
			},
		};
		let time = 0;
		const store = createRecentStore(
			() => full,
			() => time,
		);
		const long = (name: string) => `1.${name.repeat(38)}`;

		for (const name of ["a", "b", "c"]) {
			time++;
			store.opened(long(name), brass);
		}

		expect(store.snapshot().list).toEqual([
			{ fragment: long("c"), edited: 3 },
			{ fragment: long("b"), edited: 2 },
		]);
	});

	it.each([
		["text that isn't JSON", "not json", []],
		["JSON that isn't a list", '{"fragment":"1.brass","edited":1000}', []],
		[
			"entries it can't read",
			'[{"fragment":"1.brass","edited":1000},{"fragment":7},"1.andesite",null]',
			[{ fragment: "1.brass", edited: 1000 }],
		],
	])(
		"skips what it can't read when browser storage holds %s",
		(_, stored, list) => {
			const storage = memoryStorage();
			storage.setItem("flowsheet:recent-bundles", stored);

			expect(
				createRecentStore(
					() => storage,
					() => 2000,
				).snapshot().list,
			).toEqual(list);
		},
	);
});
