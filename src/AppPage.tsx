import { StrictMode } from "react";
import { I18nextProvider } from "react-i18next";
import { App } from "./App";
import { createI18n } from "./i18n";
import { pickLanguage } from "./i18n/language";
import { createRecentStore } from "./recent/recentBundles";

// Runs once, as the page opens: `src/pages/index.astro` renders this module
// only in the browser.
const i18n = createI18n(pickLanguage(navigator.languages));
document.documentElement.lang = i18n.language;
document.title = i18n.t("app.title");

// Reading `localStorage` throws where the browser blocks storage for the page.
const recent = createRecentStore(() => localStorage, Date.now);
// The bare address, with no Bundle in the URL, starts on the Recent Bundles,
// listed or not, and their + New Bundle.
const showRecent = location.hash === "";

/** The app's page: the app in the player's language. */
export function AppPage() {
	return (
		<StrictMode>
			<I18nextProvider i18n={i18n}>
				<App recent={recent} showRecent={showRecent} />
			</I18nextProvider>
		</StrictMode>
	);
}
