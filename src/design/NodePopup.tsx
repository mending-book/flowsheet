import { type FormEvent, type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	type Bundle,
	type Flowsheet,
	fixedAmount,
	type ItemId,
	isPutInto,
	outputItems,
	type ProcessFix,
	parseFixedAmount,
	type Recipe,
} from "../bundle";
import { approximately, fieldAmount, formatAmount } from "../format";
import type { Fraction } from "../fraction";
import { IconTile } from "../IconTile";
import { machineIcon } from "../icon";
import { Popup } from "../Popup";
import { madePerRun } from "../solver/solve";
import { fieldClass, primaryButtonClass, problemClass } from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import { useItemText } from "../useItemText";
import type { NodeOf } from "./GraphNodes";
import { type ResultActions, recipeAt, useResultText } from "./ResultControls";

/**
 * A Process, opened from its card: its Recipe, its Runs, and the Fixed amount
 * the player can set in place of the worked-out Runs. In total mode that is
 * its Runs; in rate mode how much of one of its Outputs it makes per the
 * rate unit (ADR-0007), the player picking which Output when it has several.
 */
export function ProcessPopup({
	bundle,
	flowsheet,
	node: { index, runs },
	onFix,
	onClose,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	node: NodeOf<"process">;
	onFix: ResultActions["fixProcess"];
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const { nameOf, nameAndIdOf, unitOf } = useItemText(bundle.items);
	const { per, perUnit, processName } = useResultText(bundle, flowsheet);
	/** The Output the player picked to fix the rate of. */
	const [picked, setPicked] = useState<ItemId | null>(null);
	const process = flowsheet.processes[index];
	if (!process) return null;
	const recipe = recipeAt(bundle, process.recipe);
	const { fixed } = process;
	const fix = (fix: ProcessFix | null) => {
		onFix(index, fix);
		onClose();
	};

	const outputs = outputItems(recipe);
	const fixedRate = fixed && "rate" in fixed ? fixed : null;
	const output = picked ?? fixedRate?.output ?? outputs[0];
	const form = !per ? (
		<FixForm
			label={t("graph.fixedRuns")}
			fixed={fixed && "runs" in fixed ? fixed.runs : undefined}
			worked={runs}
			whole
			onFix={(runs) => fix(runs && { runs })}
			onUnchanged={onClose}
		/>
	) : output === undefined ? null : (
		<FixForm
			// Each Output has its own fixed rate to start from.
			key={output}
			label={t("graph.fixedOutput")}
			fixed={fixedRate?.output === output ? fixedRate.rate : undefined}
			worked={runs.times(madePerRun(recipe, output))}
			whole={false}
			before={
				outputs.length > 1 ? (
					<select
						value={output}
						onChange={(event) => setPicked(event.target.value)}
						aria-label={t("graph.fixedOutputItem")}
						className={`${fieldClass()} max-w-40`}
					>
						{outputs.map((item) => (
							<option key={item} value={item}>
								{nameAndIdOf(item)}
							</option>
						))}
					</select>
				) : (
					<span>{nameOf(output)}</span>
				)
			}
			after={
				<>
					<UnitSuffix unit={unitOf(output)} />
					<span className="text-sm">{per}</span>
				</>
			}
			onFix={(rate) => fix(rate && { output, rate })}
			onUnchanged={onClose}
		/>
	);

	return (
		<Popup
			title={processName(index)}
			icon={<IconTile icon={machineIcon(recipe.machine)} size={28} />}
			onClose={onClose}
		>
			<PopupSection heading={t("graph.recipe")}>
				<RecipeLine recipe={recipe} bundle={bundle} />
			</PopupSection>
			<PopupSection heading={t("graph.runsHeading")}>
				<WorkedOut amount={perUnit(formatAmount(runs))} fixed={!!fixed} />
			</PopupSection>
			{form}
		</Popup>
	);
}

/**
 * A Stream or a Target, opened from its pill: how much its Processes make,
 * and the Fixed amount the player can set in place of it. A Stream no Process
 * puts into has nothing to fix.
 */
export function StreamPopup({
	bundle,
	flowsheet,
	node,
	onFix,
	onClose,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	node: NodeOf<"stream">;
	onFix: ResultActions["fixStream"];
	onClose: () => void;
}) {
	const { t } = useTranslation();
	const { nameOf, iconOf, unitOf } = useItemText(bundle.items);
	const { per, perUnit, quantityText } = useResultText(bundle, flowsheet);
	const { item, made, wanted } = node;
	const stream = { item, stream: node.stream };
	const fixed = fixedAmount(flowsheet, stream);

	return (
		<Popup
			title={nameOf(item)}
			icon={<IconTile icon={iconOf(item)} size={28} />}
			onClose={onClose}
		>
			{wanted && (
				<PopupSection heading={t("graph.target")}>
					<p>
						{perUnit(t("graph.wanted", { amount: quantityText(item, wanted) }))}
					</p>
				</PopupSection>
			)}
			{isPutInto(flowsheet, stream) ? (
				<>
					<PopupSection heading={t("graph.madeHeading")}>
						<WorkedOut
							amount={perUnit(quantityText(item, made))}
							fixed={!!fixed}
						/>
					</PopupSection>
					<FixForm
						label={t("graph.fixedAmount")}
						fixed={fixed}
						worked={made}
						whole={flowsheet.mode === "total"}
						after={
							<>
								<UnitSuffix unit={unitOf(item)} />
								{per && <span className="text-sm">{per}</span>}
							</>
						}
						onFix={(amount) => {
							onFix(stream, amount);
							onClose();
						}}
						onUnchanged={onClose}
					/>
				</>
			) : (
				<p className="text-sm text-muted">{t("graph.nothingToFix")}</p>
			)}
		</Popup>
	);
}

/** A part of a popup, under a small heading such as RECIPE. */
function PopupSection({
	heading,
	children,
}: {
	heading: string;
	children: ReactNode;
}) {
	return (
		<section className="space-y-1">
			<h3 className="text-[11px] font-semibold tracking-wide text-muted uppercase">
				{heading}
			</h3>
			{children}
		</section>
	);
}

/** An amount, and whether it is fixed or worked out from the Targets. */
function WorkedOut({ amount, fixed }: { amount: string; fixed: boolean }) {
	const { t } = useTranslation();
	return (
		<p>
			<span className="font-semibold">{amount}</span>{" "}
			<span className="text-muted">
				{fixed ? t("graph.fixedNote") : t("graph.workedOut")}
			</span>
		</p>
	);
}

/** Signs between a Recipe's Items, the same in every language. */
const plus = "+";
const arrow = "→";

/** A Recipe with its Items' icons: 2 Oak Planks → 4 Stick. */
function RecipeLine({ recipe, bundle }: { recipe: Recipe; bundle: Bundle }) {
	const { t } = useTranslation();
	const { nameOf, iconOf, unitOf } = useItemText(bundle.items);
	const amountOf = (item: ItemId, amount: number, chance?: number) => {
		const text = t("graph.amountOfItem", {
			amount:
				unitOf(item) === "mB" ? `${amount} ${t("units.mB")}` : String(amount),
			item: nameOf(item),
		});
		return chance === undefined
			? text
			: t("recipe.chanceOf", { amount: text, chance: String(chance) });
	};
	const uses = (list: { item: ItemId; amount: number; chance?: number }[]) =>
		list.map(({ item, amount, chance }, i) => (
			// An Item can be listed twice.
			// biome-ignore lint/suspicious/noArrayIndexKey: see above
			<span key={i} className="inline-flex items-center gap-1.5">
				{i > 0 && <span className="text-muted">{plus}</span>}
				<IconTile icon={iconOf(item)} size={18} />
				{amountOf(item, amount, chance)}
			</span>
		));
	return (
		<p className="flex flex-wrap items-center gap-x-2 gap-y-1">
			{uses(recipe.ingredients)}
			<span className="text-muted">{arrow}</span>
			{uses(recipe.outputs)}
		</p>
	);
}

/**
 * A field for a Fixed amount, and a Fix button: a whole number of 0 or above
 * when it must be `whole`, otherwise a decimal. It starts at the fixed
 * amount, or empty with the worked-out amount shown in grey. Fix fixes the
 * amount typed, or unfixes it when the field is empty; an amount that isn't
 * one shows its problem. Fix without changing the field changes nothing, so
 * a fixed amount shown rounded stays exact.
 */
function FixForm({
	label,
	fixed,
	worked,
	whole,
	before,
	after,
	onFix,
	onUnchanged,
}: {
	label: string;
	fixed: Fraction | undefined;
	/** The worked-out amount. */
	worked: Fraction;
	whole: boolean;
	/** What comes between the label and the field, such as what it is an amount of. */
	before?: ReactNode;
	/** What follows the field, such as the unit. */
	after?: ReactNode;
	onFix: (amount: Fraction | null) => void;
	onUnchanged: () => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const start = fixed ? fieldAmount(fixed) : null;
	const [typed, setTyped] = useState(start?.text ?? "");
	const [problem, setProblem] = useState(false);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (typed.trim() === "") return onFix(null);
		if (typed === start?.text) return onUnchanged();
		const amount = parseFixedAmount(typed, whole);
		if (amount) onFix(amount);
		else setProblem(true);
	};

	return (
		<form onSubmit={submit} noValidate className="space-y-1.5">
			<div className="flex flex-wrap items-center gap-2">
				<label htmlFor={id} className="font-semibold">
					{label}
				</label>
				{before}
				<span className="flex items-center gap-1">
					{start?.approximate && typed === start.text && (
						<span>{approximately}</span>
					)}
					<input
						id={id}
						type="number"
						min={0}
						step={whole ? 1 : "any"}
						inputMode={whole ? "numeric" : "decimal"}
						value={typed}
						placeholder={formatAmount(worked)}
						onChange={(event) => {
							setTyped(event.target.value);
							setProblem(false);
						}}
						aria-invalid={problem}
						aria-describedby={problem ? `${id}-problem` : `${id}-hint`}
						className={`${fieldClass(problem)} w-28`}
					/>
					{after}
				</span>
				<button type="submit" className={primaryButtonClass}>
					{t("graph.fix")}
				</button>
			</div>
			{problem && (
				<p id={`${id}-problem`} className={problemClass}>
					{whole ? t("graph.needsWhole") : t("graph.needsNumber")}
				</p>
			)}
			<p id={`${id}-hint`} className="text-xs text-muted">
				{t("graph.fixHint")}
			</p>
		</form>
	);
}
