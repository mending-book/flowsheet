import "i18next";
import type { Messages } from "./en";

// Type-checks every `t()` key against the English translations.
declare module "i18next" {
	interface CustomTypeOptions {
		defaultNS: "translation";
		resources: { translation: Messages };
		strictKeyChecks: true;
	}
}
