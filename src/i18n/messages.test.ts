import { describe, it } from "vitest";
import type { PartialMessages } from "./en";
import { createI18n } from "./index";

// These run in the type check (`npm run typecheck`), not in Vitest:
// each `@ts-expect-error` fails the type check if the line under it compiles.
describe("translations", () => {
	const acceptsTranslation = (_messages: PartialMessages) => {};

	it("lets a language other than English lack a key", () => {
		acceptsTranslation({ app: {} });
	});

	it("rejects a translated key that English doesn't have", () => {
		// @ts-expect-error: `app.notAnEnglishKey` isn't an English key.
		acceptsTranslation({ app: { notAnEnglishKey: "" } });
	});

	it("rejects using a key that English doesn't have", () => {
		const { t } = createI18n("en");
		// @ts-expect-error: `app.notAnEnglishKey` isn't an English key.
		t("app.notAnEnglishKey");
	});
});
