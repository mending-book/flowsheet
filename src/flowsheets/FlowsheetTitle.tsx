import { useTranslation } from "react-i18next";
import type { Flowsheet, Mode, RateUnit } from "../bundle";
import { EditableName } from "../EditableName";
import { RateUnitSelect } from "../summary/RateUnitSelect";

/**
 * The top of the left panel: the open Flowsheet's name, which the player
 * renames there, and its mode.
 */
export function FlowsheetTitle({
	flowsheet,
	numberedName,
	onRename,
	onRateUnit,
}: {
	flowsheet: Flowsheet;
	/** What the Flowsheet is called while its name is empty, such as "Flowsheet 2". */
	numberedName: string;
	onRename: (name: string) => void;
	onRateUnit: (unit: RateUnit) => void;
}) {
	const { t } = useTranslation();

	return (
		<div className="flex items-center gap-2 p-4">
			{/* Pulled left by the name's border and padding, so it lines up with
			    the panel's headings below it. */}
			<h2 className="-ml-[7px] min-w-0 flex-1">
				<EditableName
					name={flowsheet.name}
					unnamed={numberedName}
					label={t("flowsheets.name")}
					textClass="text-lg font-bold"
					onRename={onRename}
				/>
			</h2>
			<ModeControl
				mode={flowsheet.mode}
				rateUnit={flowsheet.rateUnit}
				onRateUnit={onRateUnit}
			/>
		</div>
	);
}

/**
 * The Flowsheet's mode, which it keeps (ADR-0007): a gray Total pill, or an
 * indigo Rate pill followed by the rate unit, which can always change.
 */
function ModeControl({
	mode,
	rateUnit,
	onRateUnit,
}: {
	mode: Mode;
	rateUnit: RateUnit;
	onRateUnit: (unit: RateUnit) => void;
}) {
	const { t } = useTranslation();

	return (
		<div className="flex shrink-0 items-center gap-1.5 text-xs">
			<span
				className={`rounded-full px-2 py-0.5 font-medium ${
					mode === "rate" ? "bg-runs-soft text-runs" : "bg-hover text-muted"
				}`}
			>
				{t(`design.${mode}`)}
			</span>
			{mode === "rate" && (
				<RateUnitSelect
					unit={rateUnit}
					onUnit={onRateUnit}
					className="py-0.5"
				/>
			)}
		</div>
	);
}
