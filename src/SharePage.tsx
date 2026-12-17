import { StrictMode, Suspense, use } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { createI18n } from "./i18n";
import { pickLanguage } from "./i18n/language";
import { columnClass } from "./styles";
import { addressInWorker } from "./url/inWorker";

// Runs once, as the page opens: `src/pages/share.astro` renders this module
// only in the browser.
const app = import.meta.env.BASE_URL;

const i18n = createI18n(pickLanguage(navigator.languages));
document.documentElement.lang = i18n.language;
document.title = i18n.t("app.title");

/**
 * Reads the share link and goes on to the app's page with the Bundle in the
 * app's own URL format, in place of this page in the browser history. False
 * when the link can't be read: it stays, so the player sees it.
 */
async function goToApp(shared: string): Promise<boolean> {
	try {
		location.replace(
			shared === "" ? app : `${app}#${await addressInWorker(shared)}`,
		);
		return true;
	} catch (error) {
		console.error(error);
		return false;
	}
}

const going = goToApp(location.hash.slice(1));

/** Says the share link can't be opened, with a way to the app. */
function CantOpen() {
	const { t } = useTranslation();
	return (
		<main className="p-4 sm:p-8">
			<div
				role="alert"
				className={`${columnClass} space-y-2 rounded-xl border border-danger-line bg-danger-soft p-4`}
			>
				<p>{t("url.undecodable")}</p>
				<a href={app} className="text-accent-ink underline">
					{t("app.recent")}
				</a>
			</div>
		</main>
	);
}

function Outcome() {
	return use(going) ? null : <CantOpen />;
}

/** The page a share link opens (ADR-0015): blank until it goes on to the app. */
export function SharePage() {
	return (
		<StrictMode>
			<I18nextProvider i18n={i18n}>
				<Suspense>
					<Outcome />
				</Suspense>
			</I18nextProvider>
		</StrictMode>
	);
}
