import { describe, expect, it } from "vitest";
import { pickLanguage } from "./language";

describe("pickLanguage", () => {
	it("picks Korean when the browser prefers Korean", () => {
		expect(pickLanguage(["ko-KR", "en-US"])).toBe("ko");
	});

	it("picks English when the browser prefers English", () => {
		expect(pickLanguage(["en-US", "ko-KR"])).toBe("en");
	});

	it("skips languages the app doesn't have to reach Korean", () => {
		expect(pickLanguage(["ja-JP", "ko"])).toBe("ko");
	});

	it("falls back to English when the app has none of the browser's languages", () => {
		expect(pickLanguage(["fr-FR", "ja"])).toBe("en");
		expect(pickLanguage([])).toBe("en");
	});
});
