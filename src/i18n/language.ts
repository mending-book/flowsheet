export const languages = ["en", "ko"] as const;

export type Language = (typeof languages)[number];

function isLanguage(tag: string): tag is Language {
	return (languages as readonly string[]).includes(tag);
}

/**
 * Picks the interface language from the browser's preferred languages
 * (`navigator.languages`, most preferred first): the first one the app has,
 * or English when it has none of them.
 */
export function pickLanguage(preferred: readonly string[]): Language {
	for (const tag of preferred) {
		const primary = tag.split("-")[0] ?? "";
		if (isLanguage(primary)) return primary;
	}
	return "en";
}
