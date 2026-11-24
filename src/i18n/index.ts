import i18next, { type i18n } from "i18next";
import { en, type Messages } from "./en";
import { ko } from "./ko";
import type { Language } from "./language";

export const resources = {
	en: { translation: en },
	ko: { translation: ko },
} satisfies Record<Language, { translation: Messages }>;

/**
 * Creates an i18next instance that shows the interface in `language`.
 * Translations are bundled, so the instance is ready as soon as this returns.
 */
export function createI18n(language: Language): i18n {
	const instance = i18next.createInstance();
	instance.init({
		lng: language,
		fallbackLng: "en",
		resources,
		initAsync: false,
		// React already escapes what it renders.
		interpolation: { escapeValue: false },
	});
	return instance;
}
