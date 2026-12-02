import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	type Flowsheet,
	type Item,
	type ItemId,
	type Mode,
	modes,
	parseTargetAmount,
	type RateUnit,
	rateUnits,
	type Target,
} from "../bundle";
import { approximately, fieldAmount } from "../format";
import type { Fraction } from "../fraction";
import { CloseGlyph, PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { dragsItem, droppedItem } from "../items/itemDrag";
import { buttonClass, fieldClass, problemClass } from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import { useItemText } from "../useItemText";
import { AddTargetPopup } from "./AddTargetPopup";
import {
	amountInputMode,
	useAmountProblem,
	useShortRate,
} from "./targetAmount";

/**
 * The Targets at the top of the left panel: the Flowsheet's mode, a row per
 * Target with its amount, and a way to add one: Add Target, or dragging an
 * Item's tile here from the Items grid.
 */
export function Targets({
	flowsheet,
	items,
	modeCanChange,
	dragged,
	onMode,
	onRateUnit,
	onAdd,
	onChange,
	onRemove,
}: {
	flowsheet: Flowsheet;
	items: Item[];
	/** Whether the Flowsheet can still change its mode (ADR-0007). */
	modeCanChange: boolean;
	/** The Item whose tile the player is dragging, if any. */
	dragged: ItemId | null;
	onMode: (mode: Mode) => void;
	onRateUnit: (unit: RateUnit) => void;
	onAdd: (target: Target) => void;
	onChange: (index: number, target: Target) => void;
	onRemove: (index: number) => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(items);
	const { mode, rateUnit, targets, streams } = flowsheet;
	/** Whether Add Target is open, and the Item picked in it when it opens. */
	const [adding, setAdding] = useState<{ item: ItemId | null } | null>(null);

	return (
		<section
			aria-labelledby="targets-heading"
			onDragOver={(event) => {
				if (!dragsItem(event)) return;
				event.preventDefault();
				event.dataTransfer.dropEffect = "copy";
			}}
			onDrop={(event) => {
				const item = droppedItem(event);
				if (item === null) return;
				event.preventDefault();
				setAdding({ item });
			}}
			className="relative space-y-3 p-4"
		>
			<div className="flex flex-wrap items-center gap-2">
				<h2 id="targets-heading" className="text-base font-semibold">
					{t("design.targets")}
				</h2>
				<ModeControl
					mode={mode}
					rateUnit={rateUnit}
					canChange={modeCanChange}
					onMode={onMode}
					onRateUnit={onRateUnit}
				/>
			</div>
			{targets.length === 0 ? (
				<p className="text-muted">{t("design.noTargets")}</p>
			) : (
				<ul className="space-y-1.5">
					{targets.map((target, index) => (
						// Targets have no ID. A row keeps only a half-typed amount, and only
						// while its field has focus, so a shifted index loses nothing.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<li key={index}>
							<TargetRow
								target={target}
								mode={mode}
								rateUnit={rateUnit}
								items={items}
								onChange={(amount) => onChange(index, { ...target, amount })}
								onRemove={() => onRemove(index)}
							/>
						</li>
					))}
				</ul>
			)}
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<button
					type="button"
					onClick={() => setAdding({ item: null })}
					className={`${buttonClass} flex items-center gap-1`}
				>
					<PlusGlyph />
					{t("design.addTarget")}
				</button>
				<span className="text-xs text-muted">{t("summary.dragHint")}</span>
			</div>
			{/* Over the Targets while an Item tile is dragged, which drops on them. */}
			{dragged !== null && (
				<div className="absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-drop-line bg-accent-soft p-4 text-center font-medium text-accent-ink">
					{t("summary.dropToAdd", { item: nameOf(dragged) })}
				</div>
			)}
			{adding && (
				<AddTargetPopup
					items={items}
					streams={streams}
					mode={mode}
					rateUnit={rateUnit}
					picked={adding.item}
					onAdd={(target) => {
						onAdd(target);
						setAdding(null);
					}}
					onClose={() => setAdding(null)}
				/>
			)}
		</section>
	);
}

/**
 * The Flowsheet's mode beside the heading: a Total | Rate toggle while it can
 * still change it, and a pill once it keeps it. In rate mode the rate unit
 * follows, which can always change.
 */
function ModeControl({
	mode,
	rateUnit,
	canChange,
	onMode,
	onRateUnit,
}: {
	mode: Mode;
	rateUnit: RateUnit;
	canChange: boolean;
	onMode: (mode: Mode) => void;
	onRateUnit: (unit: RateUnit) => void;
}) {
	const { t } = useTranslation();
	/** The look of the mode `option` when it is the Flowsheet's: gray for Total, indigo for Rate. */
	const currentClass = (option: Mode) =>
		option === "rate" ? "bg-runs-soft text-runs" : "bg-hover text-muted";

	return (
		<div className="flex items-center gap-1.5 text-xs">
			{canChange ? (
				<fieldset className="flex rounded-md border border-line-strong bg-surface p-0.5">
					<legend className="sr-only">{t("design.mode")}</legend>
					{modes.map((option) => (
						<button
							key={option}
							type="button"
							aria-pressed={mode === option}
							onClick={() => onMode(option)}
							className={`rounded px-2 py-0.5 font-medium ${
								mode === option
									? currentClass(option)
									: "text-muted hover:bg-hover"
							}`}
						>
							{t(`design.${option}`)}
						</button>
					))}
				</fieldset>
			) : (
				<span
					title={t("design.modeKept")}
					className={`rounded-full px-2 py-0.5 font-medium ${currentClass(mode)}`}
				>
					{t(`design.${mode}`)}
				</span>
			)}
			{mode === "rate" && (
				<select
					value={rateUnit}
					onChange={(event) => {
						const unit = rateUnits.find((u) => u === event.target.value);
						if (unit) onRateUnit(unit);
					}}
					aria-label={t("design.rateUnit")}
					className={`${fieldClass()} py-0.5`}
				>
					{rateUnits.map((unit) => (
						<option key={unit} value={unit}>
							{t(`design.per.${unit}`)}
						</option>
					))}
				</select>
			)}
		</div>
	);
}

/**
 * A Target: its Item, and its amount, which the player can change. A change
 * applies as soon as it is valid; an amount that isn't is shown with its
 * problem until the field loses focus, and then goes back to the Target's
 * amount. A rate that no decimal can write, such as 1/60 per second after a
 * change of rate unit, shows rounded, marked with ≈.
 */
function TargetRow({
	target,
	mode,
	rateUnit,
	items,
	onChange,
	onRemove,
}: {
	target: Target;
	mode: Mode;
	rateUnit: RateUnit;
	items: Item[];
	onChange: (amount: Fraction) => void;
	onRemove: () => void;
}) {
	const { t } = useTranslation();
	const { iconOf, nameOf, nameAndIdOf, unitOf } = useItemText(items);
	const { suffix } = useShortRate(rateUnit);
	const id = useId();
	const [typed, setTyped] = useState<string | null>(null);
	const problem = typed !== null && !parseTargetAmount(typed, mode);
	const problemText = useAmountProblem(mode);
	const fieldValue = fieldAmount(target.amount);
	const name = nameOf(target.item);

	return (
		<div>
			<div className="flex items-center gap-2">
				<IconTile icon={iconOf(target.item)} size={22} />
				<span
					title={nameAndIdOf(target.item)}
					className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]"
				>
					{name}
				</span>
				{/* Kept in place while hidden, so the fields of all rows line up. */}
				{mode === "rate" && (
					<span
						className={
							typed === null && fieldValue.approximate ? "" : "invisible"
						}
					>
						{approximately}
					</span>
				)}
				<input
					type="text"
					inputMode={amountInputMode(mode)}
					value={typed ?? fieldValue.text}
					onChange={(event) => {
						setTyped(event.target.value);
						const amount = parseTargetAmount(event.target.value, mode);
						if (amount) onChange(amount);
					}}
					onBlur={() => setTyped(null)}
					aria-label={t("summary.amountOf", { item: name })}
					aria-invalid={problem}
					aria-describedby={problem ? `${id}-problem` : undefined}
					className={`${fieldClass(problem)} w-12 px-1.5 text-right`}
				/>
				<UnitSuffix unit={unitOf(target.item)} />
				{mode === "rate" && <span className="text-muted">{suffix}</span>}
				<button
					type="button"
					onClick={onRemove}
					aria-label={t("design.removeTargetOf", { item: name })}
					title={t("design.removeTargetOf", { item: name })}
					className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-danger-soft hover:text-danger"
				>
					<CloseGlyph />
				</button>
			</div>
			{problem && (
				<p id={`${id}-problem`} className={problemClass}>
					{problemText}
				</p>
			)}
		</div>
	);
}
