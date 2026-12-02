import type { Bundle, Flowsheet } from "../bundle";

/** A step of the guide shown where the graph goes while it has nothing to draw. */
export type GuideStep = "recipes" | "target" | "gather";

/** The guide's steps in order, each with whether the player has done it. */
export function guideSteps(
	bundle: Bundle,
	flowsheet: Flowsheet,
): { step: GuideStep; done: boolean }[] {
	return [
		{ step: "recipes", done: bundle.recipes.length > 0 },
		{ step: "target", done: flowsheet.targets.length > 0 },
		// Never done: it says what to do next, once the graph shows.
		{ step: "gather", done: false },
	];
}
