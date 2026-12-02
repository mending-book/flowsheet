import {
	type FormEvent,
	type Ref,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
	type Item,
	type ItemId,
	type Mode,
	modes,
	type RateUnit,
} from "../bundle";
import { CloseGlyph, PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { itemIcon } from "../icon";
import { Popup } from "../Popup";
import { ItemPanel } from "../recipes/ItemDropdown";
import type { NamedItem } from "../recipes/recipeDraft";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";
import { RateUnitSelect } from "../summary/RateUnitSelect";
import {
	amountInputMode,
	useAmountProblem,
	useShortRate,
} from "../summary/targetAmount";
import { UnitSuffix } from "../UnitSuffix";
import { useItemText } from "../useItemText";
import {
	type CreatedFlowsheet,
	type FlowsheetDraft,
	flowsheetFromDraft,
	newTargetItemIds,
	type TargetDraft,
} from "./flowsheetDraft";

/** A field's label: 13 pixels, semibold, 6 pixels above the field. */
const labelClass = "mb-1.5 block text-[13px] font-semibold text-ink-soft";

/**
 * Sets up a new Flowsheet: its name, its mode, which it keeps (ADR-0007), and
 * its Targets, if any. A Target's Item is one of the Bundle's, or a new Item
 * by the name the player searched for, added on Create. Create stays off while
 * a Target's amount has a problem. It also sets up a new Bundle under that
 * `title`, whose Name field then names the Bundle and not its first Flowsheet.
 */
export function NewFlowsheetPopup({
	title,
	items,
	placeholder,
	onCreate,
	onClose,
}: {
	/** "New Flowsheet", or "New Bundle" for a new Bundle and its first Flowsheet. */
	title: string;
	/** The Bundle's Items, to pick Targets from. */
	items: Item[];
	/**
	 * What the Name field shows while it is empty: what the Flowsheet is called
	 * while it has no name, such as "Flowsheet 2", or "Untitled Bundle" for a
	 * new Bundle.
	 */
	placeholder: string;
	onCreate: (created: CreatedFlowsheet) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const nameRef = useRef<HTMLInputElement>(null);
	const addRef = useRef<HTMLButtonElement>(null);
	const lastAmountRef = useRef<HTMLInputElement>(null);
	const [draft, setDraft] = useState<FlowsheetDraft>({
		name: "",
		mode: "total",
		rateUnit: "minute",
		targets: [],
	});
	/** Whether the search list under + Add Target is open. */
	const [searching, setSearching] = useState(false);
	/** How many Targets the player has picked, so the newest one's amount gets the focus. */
	const [picked, setPicked] = useState(0);

	const created = flowsheetFromDraft(items, draft);
	const problems = "problems" in created ? created.problems : [];
	const newItemId = newTargetItemIds(items, draft);

	// The popup gives the focus to its first button, ×. The player starts with
	// the name.
	useEffect(() => nameRef.current?.focus(), []);

	useEffect(() => {
		if (picked === 0) return;
		lastAmountRef.current?.focus();
		lastAmountRef.current?.select();
	}, [picked]);

	const change = (changed: Partial<FlowsheetDraft>) =>
		setDraft((draft) => ({ ...draft, ...changed }));

	const changeTargets = (change: (targets: TargetDraft[]) => TargetDraft[]) =>
		setDraft((draft) => ({ ...draft, targets: change(draft.targets) }));

	const pick = (item: NamedItem) => {
		changeTargets((targets) => [...targets, { item, amount: "1" }]);
		setSearching(false);
		setPicked((picked) => picked + 1);
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!("problems" in created)) onCreate(created);
	};

	return (
		<Popup title={title} onClose={onClose}>
			<form onSubmit={submit} noValidate className="space-y-4.5">
				<div>
					<label htmlFor={`${id}-name`} className={labelClass}>
						{t("flowsheets.name")}
					</label>
					<input
						ref={nameRef}
						id={`${id}-name`}
						value={draft.name}
						onChange={(event) => change({ name: event.target.value })}
						placeholder={placeholder}
						className={`${fieldClass()} w-full`}
					/>
				</div>
				<fieldset>
					<legend className={labelClass}>{t("design.mode")}</legend>
					<ModeChoice
						mode={draft.mode}
						rateUnit={draft.rateUnit}
						onMode={(mode) => change({ mode })}
						onRateUnit={(rateUnit) => change({ rateUnit })}
					/>
				</fieldset>
				<fieldset>
					<legend className={labelClass}>{t("design.targets")}</legend>
					{draft.targets.length > 0 && (
						<ul className="mb-2">
							{draft.targets.map((target, index) => (
								// A row keeps no state of its own, so a shifted index loses nothing.
								// biome-ignore lint/suspicious/noArrayIndexKey: see above
								<li key={index}>
									<TargetDraftRow
										target={target}
										items={items}
										newItemId={newItemId}
										mode={draft.mode}
										rateUnit={draft.rateUnit}
										problem={problems.includes(index)}
										amountRef={
											index === draft.targets.length - 1
												? lastAmountRef
												: undefined
										}
										onAmount={(amount) =>
											changeTargets((targets) =>
												targets.map((target, i) =>
													i === index ? { ...target, amount } : target,
												),
											)
										}
										onRemove={() =>
											changeTargets((targets) =>
												targets.filter((_, i) => i !== index),
											)
										}
									/>
								</li>
							))}
						</ul>
					)}
					<button
						ref={addRef}
						type="button"
						onClick={() => setSearching(!searching)}
						aria-expanded={searching}
						aria-controls={searching ? `${id}-search` : undefined}
						className={`${buttonClass} flex items-center gap-1`}
					>
						<PlusGlyph />
						{t("design.addTarget")}
					</button>
					{searching && (
						<div className="mt-2">
							<ItemPanel
								id={`${id}-search`}
								items={items}
								chosen={null}
								newItemId={newItemId}
								onChoose={pick}
								onClose={() => {
									setSearching(false);
									addRef.current?.focus();
								}}
							/>
						</div>
					)}
				</fieldset>
				<div className="flex justify-end gap-2">
					<button type="button" onClick={onClose} className={buttonClass}>
						{t("app.cancel")}
					</button>
					<button
						type="submit"
						disabled={problems.length > 0}
						className={primaryButtonClass}
					>
						{t("flowsheets.create")}
					</button>
				</div>
			</form>
		</Popup>
	);
}

/**
 * A two-part Total | Rate switch, the chosen part light blue, and in rate mode
 * the rate unit after it.
 */
function ModeChoice({
	mode,
	rateUnit,
	onMode,
	onRateUnit,
}: {
	mode: Mode;
	rateUnit: RateUnit;
	onMode: (mode: Mode) => void;
	onRateUnit: (unit: RateUnit) => void;
}) {
	const { t } = useTranslation();

	return (
		<div className="flex flex-wrap items-center gap-2">
			<div className="flex rounded-lg border border-line-strong bg-surface p-0.5">
				{modes.map((option) => (
					<button
						key={option}
						type="button"
						aria-pressed={mode === option}
						onClick={() => onMode(option)}
						className={`rounded-md px-3 py-1 text-sm font-medium ${
							mode === option
								? "bg-accent-soft text-accent"
								: "text-muted hover:bg-hover"
						}`}
					>
						{t(`design.${option}`)}
					</button>
				))}
			</div>
			{mode === "rate" && (
				<RateUnitSelect
					unit={rateUnit}
					onUnit={onRateUnit}
					className="text-sm"
				/>
			)}
		</div>
	);
}

/**
 * A Target the player is setting up, 36 pixels tall: its Item's icon and name,
 * its amount, per the rate unit in rate mode, and × to remove it. A problem
 * with the amount shows under it.
 */
function TargetDraftRow({
	target,
	items,
	newItemId,
	mode,
	rateUnit,
	problem,
	amountRef,
	onAmount,
	onRemove,
}: {
	target: TargetDraft;
	items: Item[];
	/** The ID a new Item named `name` gets on Create. */
	newItemId: (name: string) => ItemId;
	mode: Mode;
	rateUnit: RateUnit;
	/** Whether its amount can't be a Target's in `mode`. */
	problem: boolean;
	amountRef?: Ref<HTMLInputElement> | undefined;
	onAmount: (amount: string) => void;
	onRemove: () => void;
}) {
	const { t } = useTranslation();
	const rowId = useId();
	const { iconOf, nameOf, unitOf } = useItemText(items);
	const { suffix } = useShortRate(rateUnit);
	const problemText = useAmountProblem(mode);
	const { item } = target;
	const name = "id" in item ? nameOf(item.id) : item.newName.trim();
	const icon =
		"id" in item
			? iconOf(item.id)
			: itemIcon({ id: newItemId(item.newName), name, unit: "pieces" });

	return (
		<div>
			<div className="flex min-h-9 items-center gap-2">
				<IconTile icon={icon} size={22} />
				<span className="min-w-0 flex-1 truncate text-sm">{name}</span>
				<input
					ref={amountRef}
					type="text"
					inputMode={amountInputMode(mode)}
					value={target.amount}
					onChange={(event) => onAmount(event.target.value)}
					aria-label={t("summary.amountOf", { item: name })}
					aria-invalid={problem}
					aria-describedby={problem ? `${rowId}-problem` : undefined}
					className={`${fieldClass(problem)} w-16 text-right text-sm`}
				/>
				{"id" in item && <UnitSuffix unit={unitOf(item.id)} />}
				{mode === "rate" && (
					<span className="text-sm text-muted">{suffix}</span>
				)}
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
				<p id={`${rowId}-problem`} className={`${problemClass} mb-1`}>
					{problemText}
				</p>
			)}
		</div>
	);
}
