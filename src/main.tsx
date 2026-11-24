import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import { App } from "./App";
import { createI18n } from "./i18n";
import { pickLanguage } from "./i18n/language";
import "./index.css";

const i18n = createI18n(pickLanguage(navigator.languages));
document.documentElement.lang = i18n.language;
document.title = i18n.t("app.title");

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

createRoot(root).render(
	<StrictMode>
		<I18nextProvider i18n={i18n}>
			<App />
		</I18nextProvider>
	</StrictMode>,
);
