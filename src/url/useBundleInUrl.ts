import { useCallback, useEffect, useRef, useState } from "react";
import type { Bundle } from "../bundle";
import { decodeBundle, encodeBundle } from "./codec";

export type BundleInUrl =
	| { status: "opening" }
	/** The URL's fragment isn't a Bundle. The URL is left as it is. */
	| { status: "undecodable" }
	| { status: "open"; bundle: Bundle; edited: boolean };

export type Edit = (change: (bundle: Bundle) => Bundle) => void;

/**
 * The least time, in milliseconds, between two rewrites of the URL. Browsers
 * limit how often a page may rewrite its URL (Safari: 100 times in 30 seconds),
 * so edits that come faster, such as typing a name, share one rewrite.
 */
const rewriteInterval = 400;

/**
 * The Bundle in the URL's `#` fragment (ADR-0002). It opens the fragment's
 * Bundle, again whenever the fragment changes, and rewrites the fragment after
 * every edit, replacing the current browser history entry instead of adding
 * one.
 */
export function useBundleInUrl(): [BundleInUrl, Edit] {
	const [state, setState] = useState<BundleInUrl>({ status: "opening" });
	const lastRewrite = useRef(Number.NEGATIVE_INFINITY);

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
		// The first edit after a pause is written at once, so a reload or a copied
		// link right after it keeps it.
		const wait = lastRewrite.current + rewriteInterval - performance.now();
		const timer = setTimeout(
			async () => {
				try {
					const fragment = await encodeBundle(state.bundle);
					if (!current) return;
					history.replaceState(history.state, "", `#${fragment}`);
					lastRewrite.current = performance.now();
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
