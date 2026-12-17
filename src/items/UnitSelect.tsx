import { useTranslation } from "react-i18next";
import type { Unit } from "../bundle";
import { fieldClass } from "../styles";

/** Picks how an Item is counted, or how a Tag's amounts read: in pieces, or in mB for a fluid. */
export function UnitSelect({
	unit,
	onChange,
	id,
	className = "",
}: {
	unit: Unit;
	onChange: (unit: Unit) => void;
	id?: string;
	className?: string;
}) {
	const { t } = useTranslation();

	return (
		<select
			id={id}
			value={unit}
			onChange={(event) =>
				onChange(event.target.value === "mB" ? "mB" : "pieces")
			}
			className={`${fieldClass()} ${className}`}
		>
			<option value="pieces">{t("units.pieces")}</option>
			<option value="mB">{t("units.mB")}</option>
		</select>
	);
}
