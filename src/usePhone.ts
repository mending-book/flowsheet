import { useSyncExternalStore } from "react";

/**
 * Below this width the app is for reading a Flowsheet on a phone. It is
 * Tailwind's `md` breakpoint, 768 pixels, so `max-md:` styles agree with it.
 */
const phoneQuery = "(width < 48rem)";

function subscribe(onChange: () => void) {
	const query = window.matchMedia(phoneQuery);
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

/**
 * Whether the window is as narrow as a phone's, below 768 pixels wide, where
 * the app shows the open Flowsheet to read and leaves editing to a computer.
 * It follows the window as it is resized or turned. Rendered on a server, as
 * in tests, the window is wide.
 */
export function usePhone(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => window.matchMedia(phoneQuery).matches,
		() => false,
	);
}
