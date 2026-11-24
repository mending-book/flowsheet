import { describe, it } from "vitest";
import type { Messages } from "./en";

// These run in the type check (`npm run typecheck`), not in Vitest:
// each `@ts-expect-error` fails the type check if the line under it compiles.
describe("Messages", () => {
	const acceptsMessages = (_messages: Messages) => {};

	it("rejects a language that lacks a key", () => {
		// @ts-expect-error: `app.title` is missing.
		acceptsMessages({ app: {} });
	});

	it("rejects a key that English doesn't have", () => {
		// @ts-expect-error: `app.notAnEnglishKey` isn't an English key.
		acceptsMessages({ app: { title: "Flowsheet", notAnEnglishKey: "" } });
	});
});
