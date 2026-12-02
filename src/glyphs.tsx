// Small line drawings for buttons and marks. They take the text's color and
// only decorate: each button they sit in says what it does in words, and a
// mark that means something, such as a done step's check, is labelled.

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

/** A minus, for zooming out. */
export function MinusGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
			<path d="M2.5 8h11" {...line} />
		</svg>
	);
}

/** Four corners, for showing the whole graph. */
export function FitGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
			<path
				d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"
				{...line}
			/>
		</svg>
	);
}

/** A bullseye, which marks a Target: two rings and a dot. */
export function BullseyeGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 shrink-0">
			<g fill="none" stroke="currentColor" strokeWidth={1.6}>
				<circle cx={8} cy={8} r={7} />
				<circle cx={8} cy={8} r={3.5} />
			</g>
			<circle cx={8} cy={8} r={1} fill="currentColor" />
		</svg>
	);
}

/** A check mark, for what is done: a step of the guide, or a Target the Flowsheet meets. */
export function CheckGlyph() {
	return (
		<svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
			<path d="M3 8.5l3.2 3L13 4.5" {...line} strokeWidth={2.2} />
		</svg>
	);
}

/** A small cross on a red dot, for removing what is selected in the graph. */
export function RemoveGlyph() {
	return (
		<svg viewBox="0 0 12 12" aria-hidden="true" className="size-3">
			<path d="M3 3l6 6M9 3l-6 6" {...line} strokeWidth={2} />
		</svg>
	);
}
