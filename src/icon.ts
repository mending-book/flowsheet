import type { Item } from "./bundle";

/**
 * What stands for an Item or a Machine until real pictures exist: a few
 * letters of its name on a color.
 */
export interface Icon {
	initials: string;
	/** A CSS color, for the letters and, lighter, the tile behind them. */
	color: string;
}

/**
 * How many colors Items are told apart by: `--color-item-0` and on, in
 * `index.css`. A prime number spreads IDs over them more evenly.
 */
export const itemColorCount = 13;

/**
 * The Item's icon: the initials of its name, or, while it has none, of its ID
 * without the namespace (`minecraft:oak_planks` → OP), on the Item's color.
 * The color comes from the ID alone, so an Item keeps it wherever it shows,
 * on every load and after a change of name.
 */
export function itemIcon(item: Item): Icon {
	const name = item.name.trim();
	const path = item.id.slice(item.id.lastIndexOf(":") + 1);
	const color = hash(item.id) % itemColorCount;
	return {
		initials: initials(name || path || item.id),
		color: `var(--color-item-${color})`,
	};
}

/** The icon of every Tag: a `#`, as its ID starts with, on gray. */
export const tagIcon: Icon = { initials: "#", color: "var(--color-machine)" };

/** A Machine's icon: the initials of its name, on gray. */
export function machineIcon(machine: string): Icon {
	return { initials: initials(machine), color: "var(--color-machine)" };
}

/** The 32-bit FNV-1a hash of `text`'s UTF-16 code units. */
function hash(text: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

/**
 * The first letters of the first two words of `text` as capitals, or the
 * first two letters of its only word, the first as a capital. Spaces, `_`,
 * and `-` part words.
 */
function initials(text: string): string {
	const words = text.split(/[\s_-]+/).filter((word) => word !== "");
	const capital = (word: string) => word.charAt(0).toUpperCase();
	if (words.length === 1) {
		const word = words[0] ?? "";
		return capital(word) + word.slice(1, 2);
	}
	return words.slice(0, 2).map(capital).join("");
}
