import type { Bundle } from "../bundle";
import { presetFileName, writePreset } from "./preset";

/** How long, in milliseconds, a file's address is kept for the browser to read the file. */
const keepTime = 60_000;

/** Saves `bundle` as a Preset (ADR-0013): the browser downloads its file. */
export function savePreset(bundle: Bundle): void {
	const file = new Blob([writePreset(bundle)], { type: "application/json" });
	const link = document.createElement("a");
	link.href = URL.createObjectURL(file);
	link.download = presetFileName(bundle);
	link.click();
	// Some browsers read the file only after the click is done.
	setTimeout(() => URL.revokeObjectURL(link.href), keepTime);
}
