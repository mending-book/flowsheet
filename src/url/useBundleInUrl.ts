import { useCallback, useEffect, useRef, useState } from "react";
import type { Bundle } from "../bundle";
import { decodeBundle, encodeBundle } from "./codec";

export type BundleInUrl =
	| { status: "opening" }
	/** The bare address: the URL has no fragment, or only "#". */
	| { status: "none" }
	/** The URL's fragment isn't a Bundle. The URL is left as it is. */
	| { status: "undecodable" }
	| { status: "open"; bundle: Bundle; edited: boolean };

export type Edit = (change: (bundle: Bundle) => Bundle) => void;

/** Whatever is told what happens to the Bundle in the URL, such as the Recent Bundles. */
export interface UrlWatcher {
	/** The Bundle in the fragment `fragment` was opened. */
	opened(fragment: string, bundle: Bundle): void;
	/** An edit rewrote the fragment from `previous` to `fragment`, which holds `bundle`. */
	rewrote(previous: string, fragment: string, bundle: Bundle): void;
	/** The URL holds no Bundle to open: none, or one that can't be decoded. */
	closed(): void;
}

/**
 * The least time, in milliseconds, between two rewrites of the URL. Browsers
 * limit how often a page may rewrite its URL (Safari: 100 times in 30 seconds),
 * so edits that come faster, such as typing a name, share one rewrite.
 */
const rewriteInterval = 400;

/**
 * What the URL fragment `fragment` (without the `#`) opens as: no Bundle at
 * the bare address, else the Bundle it holds, or none when it can't be
 * decoded.
 */
export async function openFragment(fragment: string): Promise<BundleInUrl> {
	if (fragment === "") return { status: "none" };
	try {
		const bundle = await decodeBundle(fragment);
		return { status: "open", bundle, edited: false };
	} catch (error) {
		console.error(error);
		return { status: "undecodable" };
	}
}

/**
 * The Bundle in the URL's `#` fragment (ADR-0002). It opens the fragment's
 * Bundle, again whenever the fragment changes, and rewrites the fragment after
 * every edit, replacing the current browser history entry instead of adding
 * one. It tells `watcher` about both, and when the URL holds no Bundle to
 * open.
 */
export function useBundleInUrl(watcher: UrlWatcher): [BundleInUrl, Edit] {
	const [state, setState] = useState<BundleInUrl>({ status: "opening" });
	const lastRewrite = useRef(Number.NEGATIVE_INFINITY);
	/** The fragment that holds the open Bundle, as of its last rewrite. */
	const shownFragment = useRef("");

	useEffect(() => {
		let active = true;
		let latest = 0;
		const open = async () => {
			const attempt = ++latest;
			const opening = location.hash.slice(1);
			setState({ status: "opening" });
			const opened = await openFragment(opening);
			if (!active || attempt !== latest) return;
			setState(opened);
			if (opened.status === "open") {
				shownFragment.current = opening;
				watcher.opened(opening, opened.bundle);
			} else {
				watcher.closed();
			}
		};
		open();
		window.addEventListener("hashchange", open);
		return () => {
			active = false;
			window.removeEventListener("hashchange", open);
		};
	}, [watcher]);

	useEffect(() => {
		if (state.status !== "open" || !state.edited) return;
		let current = true;
		// The first edit after a pause is written at once, so a reload or a copied
		// link right after it keeps it.
		const wait = lastRewrite.current + rewriteInterval - performance.now();
		const timer = setTimeout(
			async () => {
				try {
					const rewritten = await encodeBundle(state.bundle);
					if (!current) return;
					history.replaceState(history.state, "", `#${rewritten}`);
					lastRewrite.current = performance.now();
					const previous = shownFragment.current;
					shownFragment.current = rewritten;
					watcher.rewrote(previous, rewritten, state.bundle);
				} catch (error) {
					console.error(error);
				}
			},
			Math.max(0, wait),
		);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [state, watcher]);

	const edit = useCallback<Edit>((change) => {
		setState((state) =>
			state.status === "open"
				? { status: "open", bundle: change(state.bundle), edited: true }
				: state,
		);
	}, []);

	return [state, edit];
}
