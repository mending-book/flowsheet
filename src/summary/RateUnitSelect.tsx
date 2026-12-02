import { useTranslation } from "react-i18next";
import { type RateUnit, rateUnits } from "../bundle";
import { fieldClass } from "../styles";

/** A Flowsheet's rate unit to choose: per second, per minute, or per hour. */
export function RateUnitSelect({
	unit,
	onUnit,
	className,
}: {
	unit: RateUnit;
	onUnit: (unit: RateUnit) => void;
	/** How it fits where it sits, such as `text-sm`. */
	className: string;
}) {
	const { t } = useTranslation();

	return (
		<select
			value={unit}
			onChange={(event) => {
				const chosen = rateUnits.find((u) => u === event.target.value);
				if (chosen) onUnit(chosen);
			}}
			aria-label={t("design.rateUnit")}
			className={`${fieldClass()} ${className}`}
		>
			{rateUnits.map((option) => (
				<option key={option} value={option}>
					{t(`design.per.${option}`)}
				</option>
			))}
		</select>
	);
}
