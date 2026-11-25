import { useTranslation } from "react-i18next";
import type { Bundle } from "./bundle";

/**
 * Names Flowsheets as the player sees them: by the name the player gave one,
 * or by its place in the Bundle when that name is empty, such as "Flowsheet 2".
 */
export function useFlowsheetNames() {
	const { t } = useTranslation();
	/** What the Flowsheet at `index` is called while it has no name. */
	const numberedName = (index: number) =>
		t("flowsheets.numbered", { number: index + 1 });
	/** What the player sees for the Flowsheet at `index` in `bundle`. */
	const flowsheetName = (bundle: Bundle, index: number) =>
		bundle.flowsheets[index]?.name.trim() || numberedName(index);
	return { flowsheetName, numberedName };
}
