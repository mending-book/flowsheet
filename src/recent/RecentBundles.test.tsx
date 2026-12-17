import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { createI18n } from "../i18n";
import { bundleOf, woodworking } from "../testing/woodworking";
import { RecentBundles } from "./RecentBundles";
import { createRecentStore } from "./recentBundles";

describe("RecentBundles", () => {
	it("has Save as Preset in the open Bundle's row, and Remove in the others", () => {
		const values = new Map<string, string>();
		const recent = createRecentStore(
			() => ({
				getItem: (key) => values.get(key) ?? null,
				setItem: (key, value) => values.set(key, value),
			}),
			Date.now,
		);
		const bundle = bundleOf(woodworking, {});
		recent.opened("2.other", bundle);
		recent.opened("2.open", bundle);

		const html = renderToString(
			<I18nextProvider i18n={createI18n("en")}>
				<RecentBundles
					recent={recent}
					onOpen={() => {}}
					onNew={() => {}}
					onClose={() => {}}
				/>
			</I18nextProvider>,
		);
		/** The text of each button in each row. */
		const buttons = html
			.split("<li>")
			.slice(1)
			.map((row) =>
				[...row.matchAll(/<button[^>]*>([^<]*)</g)].map(([, text]) => text),
			);

		expect(buttons).toEqual([["Save as Preset"], ["Remove"]]);
	});
});
