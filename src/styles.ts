export const buttonClass =
	"rounded border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50";

export const primaryButtonClass =
	"rounded bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";

/** A tab, underlined while it is the current one. */
export function tabClass(current: boolean): string {
	const look = current
		? "border-blue-600 text-blue-700"
		: "border-transparent text-gray-600 hover:text-gray-900";
	return `-mb-px border-b-2 px-3 py-2 font-medium ${look}`;
}

/** A text field, with a red border while it has a problem. */
export function fieldClass(problem = false): string {
	const border = problem ? "border-red-600" : "border-gray-300";
	return `rounded border ${border} bg-white px-2 py-1`;
}

/** The text that says what a field's problem is. */
export const problemClass = "mt-1 text-sm text-red-700";

/**
 * The page's column. Screens keep their content in it; the Design screen's
 * graph alone spans the whole window.
 */
export const columnClass = "mx-auto w-full max-w-3xl";

/** The frame the Flowsheet's graph is drawn in, also while its code loads. */
export const graphFrameClass =
	"h-80 w-full overflow-hidden rounded-lg border border-gray-300 bg-gray-50 sm:h-[480px]";
