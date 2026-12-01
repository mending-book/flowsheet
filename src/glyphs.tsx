// Small line drawings for buttons. They take the text's color and only
// decorate: each button they sit in says what it does in words.

const line = {
	fill: "none",
	stroke: "currentColor",
	strokeWidth: 1.5,
	strokeLinecap: "round",
	strokeLinejoin: "round",
} as const;

/** A plus, for buttons that add something. */
export function PlusGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
			<path d="M8 2.5v11M2.5 8h11" {...line} />
		</svg>
	);
}

/** A downward chevron, for a button that opens a list under it. */
export function ChevronGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 text-muted">
			<path d="M4 6l4 4 4-4" {...line} />
		</svg>
	);
}

/** Two chain links, for Copy link. */
export function LinkGlyph() {
	return (
		<svg
			viewBox="0 0 16 16"
			aria-hidden="true"
			className="size-4 text-ink-soft"
		>
			<path
				d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 014.5 9l1-1"
				{...line}
			/>
		</svg>
	);
}

/** A cross, for a button that closes what it sits in. */
export function CloseGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
			<path d="M3.5 3.5l9 9M12.5 3.5l-9 9" {...line} />
		</svg>
	);
}
