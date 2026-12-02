import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { type Bundle, emptyBundle } from "../bundle";
import { createI18n } from "../i18n";
import { bundleOf, pickaxe, target, woodworking } from "../testing/woodworking";
import { Workspace } from "./Workspace";

/** The workspace's text as a player reads it, its tags dropped. */
function workspaceText(bundle: Bundle, { phone = false } = {}): string {
	const html = renderToString(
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
	return html
		.replace(/<[^>]*>/g, " ")
		.replaceAll("&#x27;", "'")
		.replaceAll("&amp;", "&")
		.replace(/\s+/g, " ");
}

describe("Workspace", () => {
	it("shows a new Bundle the guide where the graph goes", () => {
		const text = workspaceText(emptyBundle);

		expect(text).toContain("Plan what to make");
		expect(text).toContain(
			"Add the Items and Recipes you use. Open an Item to add a Recipe that makes it.",
		);
		expect(text).toContain(
			"Add a Target: what you want to make, and how much.",
		);
		expect(text).toContain(
			"Click GATHER in the graph to make what you'd otherwise gather.",
		);
	});

	it("shows the graph instead of the guide once the Flowsheet has a Target", () => {
		const text = workspaceText(
			bundleOf(woodworking, { targets: [target([pickaxe, 1], 1)] }),
		);

		expect(text).not.toContain("Plan what to make");
	});

	it("puts nothing under the graph", () => {
		const text = workspaceText(
			bundleOf(woodworking, { targets: [target([pickaxe, 1], 1)] }),
		);

		expect(text).not.toContain("Click a card, a Target, or a connection");
	});
});

describe("Workspace's left panel", () => {
	it("leaves a new Bundle's Targets, Gather, Leftovers, and Items empty under their headings", () => {
		const text = workspaceText(emptyBundle);

		for (const heading of [
			"Targets",
			"Add Target",
			"Gather",
			"Leftovers",
			"Items",
		]) {
			expect(text).toContain(heading);
		}
		expect(text).not.toContain("or drag an Item here");
		expect(text).not.toContain("No Targets yet.");
		expect(text).not.toContain("Nothing to gather.");
		expect(text).not.toContain("Nothing is left over.");
		expect(text).not.toContain("No Items yet.");
	});
});

describe("Workspace on a phone", () => {
	it("shows the graph under its heading and nothing after it", () => {
		const text = workspaceText(
			bundleOf(woodworking, { targets: [target([pickaxe, 1], 1)] }),
			{ phone: true },
		);

		expect(text.trim()).toMatch(/ Graph$/);
	});

	it("leaves a new Bundle's Targets, Gather, and Left over empty under their headings", () => {
		const text = workspaceText(emptyBundle, { phone: true });

		for (const heading of ["Targets · Total", "Gather", "Left over"]) {
			expect(text).toContain(heading);
		}
		expect(text).not.toContain("No Targets yet.");
		expect(text).not.toContain("Nothing to gather.");
		expect(text).not.toContain("Nothing is left over.");
	});
});
