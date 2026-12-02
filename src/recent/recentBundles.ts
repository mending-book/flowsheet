import { isBlank } from "../bundle";
import type { UrlWatcher } from "../url/useBundleInUrl";

/** An entry of the Recent Bundles: one Bundle, by its URL. */
export interface RecentEntry {
	/** The URL fragment that holds the Bundle, without the `#`. */
	fragment: string;
	/** When it was last edited, in milliseconds since the Unix epoch. */
	edited: number;
}

export interface RecentSnapshot {
	/** The most recently edited first. */
	list: RecentEntry[];
	/** The fragment of the Bundle open in this tab, or null while none is. */
	current: string | null;
}

/** The part of browser storage the list uses. */
export type RecentStorage = Pick<Storage, "getItem" | "setItem">;

/**
 * The Recent Bundles: the list of Bundles, kept in browser storage so closing a tab
 * doesn't lose work. It watches the URL of its tab: each opened Bundle gets one
 * entry, which follows the Bundle's edits. A Bundle with nothing in it gets
 * none.
 */
export interface RecentStore extends UrlWatcher {
	snapshot(): RecentSnapshot;
	/** Calls `listener` whenever the snapshot changes, until the returned function is called. */
	subscribe(listener: () => void): () => void;
	/** Removes the entry of the Bundle in `fragment`. */
	remove(fragment: string): void;
}

const key = "flowsheet:recent-bundles";

/**
 * How many Bundles the list keeps. A Bundle's URL can run to tens of
 * thousands of characters, and the browser storage it shares with other sites
 * of the same address holds a few megabytes.
 */
const maxRecent = 20;

export function createRecentStore(
	storage: () => RecentStorage,
	now: () => number,
): RecentStore {
	// Browser storage can be blocked, so reading it can throw: the list is then empty.
	const read = (): RecentEntry[] => {
		try {
			return parse(storage().getItem(key));
		} catch {
			return [];
		}
	};
	let current: string | null = null;
	let snapshot: RecentSnapshot = { list: read(), current };
	const listeners = new Set<() => void>();
	/** Re-reads the list from browser storage, and tells the listeners. */
	const refresh = () => {
		snapshot = { list: read(), current };
		for (const listener of listeners) listener();
	};
	// Other tabs of the app change the list too.
	const onStorage = (event: StorageEvent) => {
		if (event.key === key || event.key === null) refresh();
	};
	/**
	 * Writes `all` to browser storage, and shows what it then holds. When the
	 * storage is full, the least recently edited Bundles are left out until the
	 * rest fit, but never all of them. When it is blocked, nothing changes.
	 */
	const save = (all: RecentEntry[]) => {
		const list = all.slice(0, maxRecent);
		for (let count = list.length; count >= Math.min(list.length, 1); count--) {
			try {
				storage().setItem(key, JSON.stringify(list.slice(0, count)));
				break;
			} catch {
				// Full or blocked: try with one Bundle fewer.
			}
		}
		refresh();
	};
	return {
		snapshot: () => snapshot,
		subscribe(listener) {
			if (listeners.size === 0) {
				// Nothing heard other tabs' changes while no one listened.
				snapshot = { list: read(), current };
				if (typeof window !== "undefined") {
					window.addEventListener("storage", onStorage);
				}
			}
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
				if (listeners.size === 0 && typeof window !== "undefined") {
					window.removeEventListener("storage", onStorage);
				}
			};
		},
		opened(fragment, bundle) {
			current = fragment;
			const old = read();
			save(
				isBlank(bundle) || old.some((entry) => entry.fragment === fragment)
					? old
					: [{ fragment, edited: now() }, ...old],
			);
		},
		// The entry that holds `previous` moves to `fragment`. When none does (the
		// player removed it, or another tab editing the same link moved it on),
		// `fragment` gets a new entry, so each tab keeps its own.
		rewrote(previous, fragment, bundle) {
			current = fragment;
			const others = read().filter(
				(entry) => entry.fragment !== previous && entry.fragment !== fragment,
			);
			save(isBlank(bundle) ? others : [{ fragment, edited: now() }, ...others]);
		},
		closed() {
			current = null;
			refresh();
		},
		remove(fragment) {
			save(read().filter((entry) => entry.fragment !== fragment));
		},
	};
}

/**
 * The list stored as `json`, without what isn't a list entry: anything other
 * code wrote under the same key, or a later version's format.
 * Throws when `json` isn't JSON.
 */
function parse(json: string | null): RecentEntry[] {
	const stored: unknown = JSON.parse(json ?? "[]");
	if (!Array.isArray(stored)) return [];
	return stored.filter(
		(entry): entry is RecentEntry =>
			typeof entry?.fragment === "string" && typeof entry.edited === "number",
	);
}
