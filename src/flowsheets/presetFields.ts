import type { FetchedPreset } from "../preset/fetchPreset";
import { mergePresets } from "../preset/mergePresets";
import type { Preset } from "../preset/preset";

/** A field of the New Bundle popup for a Preset's URL. */
export interface PresetField {
	/** Tells the field apart from the others while fields come and go. */
	key: number;
	/** The URL entered in it last, without the spaces around it. Empty for none. */
	url: string;
	/** What fetching `url` came to. Missing while it loads, and when there is no URL. */
	fetched?: FetchedPreset;
}

/** The Preset `field` has loaded, if it has. */
function loadedPreset({ fetched }: PresetField): Preset | undefined {
	return fetched && "preset" in fetched ? fetched.preset : undefined;
}

/**
 * Whether the Presets let the new Bundle be created: none of `fields` is
 * loading or has a problem. An empty field is ignored.
 */
export function presetsReady(fields: PresetField[]): boolean {
	return fields.every((field) => field.url === "" || loadedPreset(field));
}

/**
 * What the new Bundle starts with: everything in the Presets of `fields` that
 * have loaded, merged in the order of their fields (`mergePresets`).
 */
export function mergeLoaded(fields: PresetField[]): Preset {
	return mergePresets(fields.flatMap((field) => loadedPreset(field) ?? []));
}

/**
 * `field` once the player has entered `text` in it: its URL, which is then
 * loading. A URL that is loading or has loaded already leaves the field as it
 * is, so nothing is fetched again; one with a problem is fetched again.
 */
export function enterUrl(field: PresetField, text: string): PresetField {
	const url = text.trim();
	const loading = !field.fetched;
	if (url === field.url && (loading || loadedPreset(field))) return field;
	return { key: field.key, url };
}
