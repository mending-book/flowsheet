import { useTranslation } from "react-i18next";
import type { Unit } from "./bundle";

/** Shows "mB" after the amount field of a fluid, and nothing for an Item counted in pieces. */
export function UnitSuffix({ unit }: { unit: Unit }) {
	const { t } = useTranslation();
	return unit === "mB" ? (
		<span className="text-sm text-gray-600">{t("units.mB")}</span>
	) : null;
}
