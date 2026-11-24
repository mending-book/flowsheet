import { renderToString } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { App } from "./App";
import { createI18n } from "./i18n";
import { languages } from "./i18n/language";

describe("App", () => {
	it.each(languages)("shows the app's title in %s", (language) => {
		const html = renderToString(
			<I18nextProvider i18n={createI18n(language)}>
				<App />
			</I18nextProvider>,
		);

		expect(html).toMatch(/<h1[^>]*>Flowsheet<\/h1>/);
	});
});
