import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Flowsheet, Mode, RateUnit } from "../bundle";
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
	return (
		<div className="flex items-center gap-2 p-4">
			<FlowsheetName
				name={flowsheet.name}
				numberedName={numberedName}
				onRename={onRename}
			/>
			<ModeControl
				mode={flowsheet.mode}
				rateUnit={flowsheet.rateUnit}
				onRateUnit={onRateUnit}
			/>
		</div>
	);
}

/**
 * Both looks of the name, one line of 18-pixel bold text with the same border
 * and padding, so clicking it turns it into a text field of the same size. A
 * name too long for that line is cut short until clicked.
 */
const nameClass =
	"w-full rounded-md border px-1.5 py-0.5 text-left text-lg font-bold";

/**
 * The Flowsheet's name, as a heading. Clicking it turns it into a text field:
 * Enter or leaving the field saves what is typed, trimmed, and Escape cancels.
 * An empty name shows the numbered name, and is saved as empty.
 */
function FlowsheetName({
	name,
	numberedName,
	onRename,
}: {
	name: string;
	numberedName: string;
	onRename: (name: string) => void;
}) {
	const { t } = useTranslation();
	const [editing, setEditing] = useState(false);
	const field = useRef<HTMLInputElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	/** Whether leaving the field, as Escape does, drops what is typed. */
	const cancelled = useRef(false);
	/**
	 * Whether the name takes the focus back once the field closes, as it does
	 * after Enter or Escape, but not after a click elsewhere.
	 */
	const refocus = useRef(false);

	useEffect(() => {
		if (editing) {
			field.current?.select();
		} else if (refocus.current) {
			refocus.current = false;
			button.current?.focus();
		}
	}, [editing]);

	return (
		// Pulled left by the border and padding, so the name lines up with the
		// panel's headings below it.
		<h2 className="-ml-[7px] min-w-0 flex-1">
			{editing ? (
				<input
					ref={field}
					defaultValue={name}
					placeholder={numberedName}
					aria-label={t("flowsheets.name")}
					onKeyDown={(event) => {
						if (event.key !== "Enter" && event.key !== "Escape") return;
						// Enter or Escape that ends a Korean syllable only ends the syllable.
						if (event.nativeEvent.isComposing) return;
						// The name takes the focus before the key is done, and Enter
						// would then click it open again.
						event.preventDefault();
						cancelled.current = event.key === "Escape";
						refocus.current = true;
						event.currentTarget.blur();
					}}
					onBlur={(event) => {
						const typed = event.currentTarget.value.trim();
						if (!cancelled.current && typed !== name) onRename(typed);
						cancelled.current = false;
						setEditing(false);
					}}
					className={`${nameClass} border-line-strong bg-surface`}
				/>
			) : (
				<button
					ref={button}
					type="button"
					onClick={() => setEditing(true)}
					className={`${nameClass} block truncate border-transparent hover:bg-hover`}
				>
					{name.trim() || numberedName}
				</button>
			)}
		</h2>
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
