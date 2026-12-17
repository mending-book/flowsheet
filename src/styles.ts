// The look of shared parts. Their colors are the tokens in index.css.

export const buttonClass =
	"rounded-lg border border-line-strong bg-surface px-3 py-1 text-sm hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50";

export const primaryButtonClass =
	"rounded-lg bg-accent px-3 py-1 text-sm font-medium text-on-accent hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50";

/** A button in the header, as tall as the Flowsheet menu's. */
export const headerButtonClass =
	"flex min-h-10 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-medium hover:bg-hover";

/** A header button that shows only an icon, such as Copy link on a phone. */
export const headerIconButtonClass = `${headerButtonClass} w-10 shrink-0 justify-center px-0`;

/** A button that reads like a link, such as "+ New Flowsheet". */
export const textButtonClass =
	"flex items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-accent-ink hover:bg-accent-soft";

/** A square button that shows only an icon, such as a popup's ×. */
export const iconButtonClass =
	"flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-hover";

/** A text field, with a red border while it has a problem. */
export function fieldClass(problem = false): string {
	const border = problem ? "border-danger-line" : "border-line-strong";
	return `rounded-md border ${border} bg-surface px-2 py-1`;
}

/** The text that says what a field's problem is. */
export const problemClass = "mt-1 text-sm text-danger";

/** A white card on the slate background. */
export const cardClass = "rounded-xl border border-line bg-surface shadow-card";

/** A column of text, such as the one that says a link can't be opened. */
export const columnClass = "mx-auto w-full max-w-3xl";

/**
 * The frame the Flowsheet's graph is drawn in, also while its code loads. It
 * fills the space the workspace gives the graph.
 */
export const graphFrameClass = "h-full w-full overflow-hidden bg-canvas";

/** A button that asks before deleting something, such as Delete Item. */
export const dangerOutlineButtonClass =
	"rounded-lg border border-danger-line bg-surface px-3 py-1 text-sm font-medium text-danger hover:bg-danger-soft";

/** The button that deletes, in the warning that asks first. */
export const dangerButtonClass =
	"rounded-lg bg-danger-line px-3 py-1 text-sm font-medium text-on-accent hover:bg-danger-hover";

/** A field's label in a popup's form: 13 pixels, semibold, 6 pixels above the field. */
export const popupLabelClass =
	"mb-1.5 block text-[13px] font-semibold text-ink-soft";
