import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { type Bundle, emptyBundle, emptyFlowsheet } from "../bundle";
import { createI18n } from "../i18n";
import { bundleOf, pickaxe, target, woodworking } from "../testing/woodworking";
import { Workspace } from "./Workspace";

/** The workspace as HTML, in English, on a computer or on a phone. */
function workspaceHtml(bundle: Bundle, { phone = false } = {}): string {
	return renderToString(
		<I18nextProvider i18n={createI18n("en")}>
			<Workspace
				bundle={bundle}
				edit={() => {}}
				at={0}
				timesOpened={0}
				phone={phone}
			/>
		</I18nextProvider>,
	);
}

/** `html`'s text as a player reads it, its tags dropped. */
function textOf(html: string): string {
	return html
		.replace(/<[^>]*>/g, " ")
		.replaceAll("&#x27;", "'")
		.replaceAll("&amp;", "&")
		.replace(/\s+/g, " ")
		.trim();
}

/** On a computer, the left panel's text and, beside it, the text where the graph goes. */
function computerText(bundle: Bundle): { panel: string; graph: string } {
	const [panel = "", graph = ""] = workspaceHtml(bundle).split("</aside>");
	return { panel: textOf(panel), graph: textOf(graph) };
}

/** A new Bundle, with one empty Flowsheet in total mode. */
const newBundle: Bundle = { ...emptyBundle, flowsheets: [emptyFlowsheet] };

/** A Bundle whose Flowsheet has a Target: a Wooden Pickaxe. */
const withTarget = bundleOf(woodworking, {
	targets: [target([pickaxe, 1], 1)],
});

describe("Workspace", () => {
	it("shows a new Bundle the guide where the graph goes", () => {
		const { graph } = computerText(newBundle);

		expect(graph).toContain("Plan what to make");
		expect(graph).toContain(
			"Add the Items and Recipes you use. Open an Item to add a Recipe that makes it.",
		);
		expect(graph).toContain(
			"Add a Target: what you want to make, and how much.",
		);
		expect(graph).toContain(
			"Click GATHER in the graph to make what you'd otherwise gather.",
		);
	});

	it("shows only the graph where the graph goes once the Flowsheet has a Target", () => {
		const { graph } = computerText(withTarget);

		expect(graph).toBe("");
	});

	it("leaves a new Bundle's Targets, Gather, Leftovers, and Items empty under their headings, with the Flowsheet's mode beside its Targets", () => {
		const { panel } = computerText(newBundle);

		expect(panel).toBe("Targets Total Add Target Gather Leftovers Items");
	});

	it("shows a Bundle with no Flowsheet only its Items, and nothing where the graph goes", () => {
		expect(computerText(emptyBundle)).toEqual({ panel: "Items", graph: "" });
	});
});

describe("Workspace on a phone", () => {
	it("leaves a new Bundle's Targets, Gather, and Leftovers empty under their headings, and nothing follows the graph", () => {
		const text = textOf(workspaceHtml(newBundle, { phone: true }));

		expect(text).toBe("Targets · Total Gather Left over Graph");
	});

	it("shows nothing of a Bundle with no Flowsheet", () => {
		expect(workspaceHtml(emptyBundle, { phone: true })).toBe("");
	});
});
