export const en = {
	app: {
		title: "Flowsheet",
	},
};

/**
 * The keys every language's translations must have: exactly English's keys.
 * A language that lacks a key, or has one English doesn't, fails the type check.
 */
export type Messages = typeof en;
