import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider, useTranslation } from "react-i18next";
import { createI18n } from "./i18n";
import { pickLanguage } from "./i18n/language";
import { columnClass } from "./styles";
import { addressInWorker } from "./url/inWorker";
import "./index.css";

// The page a share link opens, `share/index.html` (ADR-0015). It reads the
// Bundle in the link, then goes on to the app's page with the Bundle in the
// app's own URL format, in place of this page in the browser history. A link
// it can't read stays, and the page says so.

const app = import.meta.env.BASE_URL;

const i18n = createI18n(pickLanguage(navigator.languages));
document.documentElement.lang = i18n.language;
document.title = i18n.t("app.title");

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

async function open(shared: string): Promise<void> {
	if (shared === "") {
		location.replace(app);
		return;
	}
	try {
		location.replace(`${app}#${await addressInWorker(shared)}`);
	} catch (error) {
		console.error(error);
		const root = document.getElementById("root");
		if (!root) throw new Error("share/index.html has no #root element");
		createRoot(root).render(
			<StrictMode>
				<I18nextProvider i18n={i18n}>
					<CantOpen />
				</I18nextProvider>
			</StrictMode>,
		);
	}
}

open(location.hash.slice(1));
