import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { createI18n } from "../i18n";
import { solve } from "../solver/solve";
import {
	bundleOf,
	finishedWoodenTools,
	woodworking,
} from "../testing/woodworking";
import { FlowsheetGraph } from "./FlowsheetGraph";
import { flowsheetGraph } from "./graph";
import type { ResultActions } from "./ResultControls";

/** What the player can do in the graph, here doing nothing. */
const noActions: ResultActions = {
	expand: () => {},
	remake: () => false,
	makeWithNewRecipe: () => {},
	reconnect: () => false,
	remove: () => false,
	fixProcess: () => {},
	fixStream: () => {},
};

/**
 * The graph of the finished wooden tools as first drawn, editable or only to
 * read. React Flow draws no nodes on the server, so this is the graph's frame:
 * its dots, the zoom buttons, and whatever React Flow adds.
 */
function graphHtml(actions: ResultActions | null): string {
	const bundle = bundleOf(woodworking, finishedWoodenTools);
	const [flowsheet] = bundle.flowsheets;
	if (!flowsheet) throw new Error("No Flowsheet");
	return renderToString(
		<I18nextProvider i18n={createI18n("en")}>
			<FlowsheetGraph
				graph={flowsheetGraph(bundle, flowsheet, solve(bundle, flowsheet))}
				bundle={bundle}
				flowsheet={flowsheet}
				actions={actions}
			/>
		</I18nextProvider>,
	);
}

/** Where the graph is drawn: editable on a computer, only to read on a phone. */
const screens: [string, ResultActions | null][] = [
	["on a computer", noActions],
	["on a phone", null],
];

describe("FlowsheetGraph", () => {
	it.each(screens)(
		"names the zoom buttons without a browser tooltip %s",
		(_, actions) => {
			const html = graphHtml(actions);

			expect(html).toContain('aria-label="Zoom in"');
			expect(html).toContain('aria-label="Zoom out"');
			expect(html).toContain('aria-label="Show the whole graph"');
			expect(html).not.toMatch(/\stitle="/);
		},
	);

	it.each(screens)("shows no React Flow mark %s", (_, actions) => {
		const html = graphHtml(actions);

		expect(html).toContain("react-flow__renderer");
		expect(html).not.toContain("React Flow");
		expect(html).not.toContain("react-flow__attribution");
	});
});
