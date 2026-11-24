export const en = {
	app: {
		title: "Flowsheet",
	},
};

/**
 * Every key of the interface text. English has them all, and each `t()` key
 * must be one of them.
 */
export type Messages = typeof en;

/**
 * Another language's text: any of English's keys, and only those.
 * A key the language lacks shows in English.
 */
export type PartialMessages = DeepPartial<Messages>;

type DeepPartial<T> = {
	[K in keyof T]?: T[K] extends string ? string : DeepPartial<T[K]>;
};
