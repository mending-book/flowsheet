import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { type Bundle, emptyBundle, renameBundle } from "../bundle";
import { createI18n } from "../i18n";
import { bundleOf, pickaxe, target, woodworking } from "../testing/woodworking";
import { BundleTitle } from "./BundleTitle";

/** The Bundle's place in the header as HTML, in English, on a computer or on a phone, with a stand-in Flowsheet menu. */
function titleHtml(bundle: Bundle, { phone = false } = {}): string {
	return renderToString(
		<I18nextProvider i18n={createI18n("en")}>
			<BundleTitle bundle={bundle} phone={phone} onRename={() => {}}>
				<button type="button">{"Menu"}</button>
			</BundleTitle>
		</I18nextProvider>,
	);
}

/** `html`'s text as a player reads it, its tags dropped. */
function textOf(html: string): string {
	return html
		.replace(/<[^>]*>/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** An unnamed Bundle with one Flowsheet, whose Target is a Wooden Pickaxe. */
const unnamed = bundleOf(woodworking, { targets: [target([pickaxe, 1], 1)] });
const named = renameBundle(unnamed, "Wooden Tools");

describe("BundleTitle", () => {
	it("shows a named Bundle's name on a computer as a button to rename it, followed by a slash", () => {
		const html = titleHtml(named);

		expect(textOf(html)).toBe("Wooden Tools / Menu");
		expect(html).toMatch(/<button[^>]*>Wooden Tools<\/button>/);
	});

	it("shows a faint Untitled Bundle on a computer while the Bundle has no name", () => {
		const html = titleHtml(unnamed);

		expect(textOf(html)).toBe("Untitled Bundle / Menu");
		expect(html).toMatch(
			/<button[^>]*class="[^"]*\btext-faint\b[^"]*"[^>]*>Untitled Bundle<\/button>/,
		);
	});

	it("shows the name in ink on a computer, not faint, once the Bundle has one", () => {
		expect(titleHtml(named)).not.toMatch(/\btext-faint\b[^>]*>Wooden Tools</);
	});

	it("only shows the name on a phone, with no button to rename it", () => {
		const html = titleHtml(named, { phone: true });

		expect(textOf(html)).toBe("Wooden Tools / Menu");
		expect(html).not.toMatch(/<button[^>]*>Wooden Tools</);
	});

	it("shows a faint Untitled Bundle on a phone while the Bundle has no name", () => {
		const html = titleHtml(unnamed, { phone: true });

		expect(textOf(html)).toBe("Untitled Bundle / Menu");
		expect(html).toMatch(/class="[^"]*\btext-faint\b[^"]*">Untitled Bundle</);
	});

	it("shows no slash or Flowsheet menu on a phone while the Bundle has no Flowsheet", () => {
		const html = titleHtml(renameBundle(emptyBundle, "Wooden Tools"), {
			phone: true,
		});

		expect(textOf(html)).toBe("Wooden Tools");
	});
});
