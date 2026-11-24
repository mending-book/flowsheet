import { useCallback, useEffect, useState } from "react";
import type { Bundle } from "../bundle";
import { decodeBundle, encodeBundle } from "./codec";

export type BundleInUrl =
	| { status: "opening" }
	/** The URL's fragment isn't a Bundle. The URL is left as it is. */
	| { status: "undecodable" }
	| { status: "open"; bundle: Bundle; edited: boolean };

export type Edit = (change: (bundle: Bundle) => Bundle) => void;

/**
 * How long the URL waits after an edit before it is rewritten, so that typing
 * a name rewrites it once rather than on every key. Browsers limit how often a
 * page may rewrite its URL (Safari: 100 times in 30 seconds).
 */
const rewriteDelay = 250;

/**
 * The Bundle in the URL's `#` fragment (ADR-0002). It opens the fragment's
 * Bundle, again whenever the fragment changes, and rewrites the fragment after
 * every edit, replacing the current browser history entry instead of adding
 * one.
 */
export function useBundleInUrl(): [BundleInUrl, Edit] {
	const [state, setState] = useState<BundleInUrl>({ status: "opening" });

	useEffect(() => {
		let active = true;
		let latest = 0;
		const open = async () => {
			const attempt = ++latest;
			setState({ status: "opening" });
			let opened: BundleInUrl;
			try {
				const bundle = await decodeBundle(location.hash.slice(1));
				opened = { status: "open", bundle, edited: false };
			} catch (error) {
				console.error(error);
				opened = { status: "undecodable" };
			}
			if (active && attempt === latest) setState(opened);
		};
		open();
		window.addEventListener("hashchange", open);
		return () => {
			active = false;
			window.removeEventListener("hashchange", open);
		};
	}, []);

	useEffect(() => {
		if (state.status !== "open" || !state.edited) return;
		let current = true;
		const timer = setTimeout(async () => {
			try {
				const fragment = await encodeBundle(state.bundle);
				if (current) history.replaceState(history.state, "", `#${fragment}`);
			} catch (error) {
				console.error(error);
			}
		}, rewriteDelay);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [state]);

	const edit = useCallback<Edit>((change) => {
		setState((state) =>
			state.status === "open"
				? { status: "open", bundle: change(state.bundle), edited: true }
				: state,
		);
	}, []);

	return [state, edit];
}
