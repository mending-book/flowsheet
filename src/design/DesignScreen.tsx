import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addFlowsheet,
	addTarget,
	type Bundle,
	canChangeMode,
	changeFlowsheet,
	changeMode,
	changeRateUnit,
	deleteFlowsheet,
	displayName,
	emptyFlowsheet,
	type Flowsheet,
	firstStream,
	flowsheetsOf,
	type Item,
	isPutInto,
	type Mode,
	modes,
	parseTargetAmount,
	type RateUnit,
	rateUnits,
	removeTarget,
	renameFlowsheet,
	replaceTarget,
	type Stream,
	streamKey,
	streamsOfItem,
	type Target,
} from "../bundle";
import { approximately, fieldAmount } from "../format";
import { solve } from "../solver/solve";
import {
	buttonClass,
	columnClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
	tabClass,
} from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import type { Edit } from "../url/useBundleInUrl";
import { useFlowsheetNames } from "../useFlowsheetNames";
import { useItemText } from "../useItemText";
import { flowsheetGraph } from "./graph";
import { LazyFlowsheetGraph } from "./LazyFlowsheetGraph";
import {
	MakeInput,
	OutputStreams,
	ProcessFixField,
	RemoveProcessButton,
	type ResultActions,
	recipeAt,
	StreamFixField,
	TimePerRunField,
	useResultActions,
	useResultText,
} from "./ResultControls";
import { chosenStream, type StreamChoice, StreamSelect } from "./StreamSelect";

/**
 * The Design screen: the Bundle's Flowsheets as tabs, and the open
 * Flowsheet's Targets and results.
 */
export function DesignScreen({
	bundle,
	edit,
	openFlowsheet,
	onOpenFlowsheet,
}: {
	bundle: Bundle;
	edit: Edit;
	/** The index of the Flowsheet the screen shows. */
	openFlowsheet: number;
	onOpenFlowsheet: (index: number) => void;
}) {
	const { t } = useTranslation();
	const flowsheets = flowsheetsOf(bundle);
	// Kept within the Flowsheets, so a stale index shows the last one.
	const index = Math.min(openFlowsheet, flowsheets.length - 1);
	const flowsheet = flowsheets[index] ?? emptyFlowsheet;
	// Counts the times the player opened a Flowsheet here, including by adding
	// or deleting one, so each time the open Flowsheet starts with fresh forms.
	const [opened, setOpened] = useState(0);
	const open = (index: number) => {
		onOpenFlowsheet(index);
		setOpened((opened) => opened + 1);
	};

	// The screen keeps its content in the page's column, except the graph, so
	// that can be wider.
	return (
		<div className="space-y-8">
			<div className={columnClass}>
				<FlowsheetTabs
					bundle={bundle}
					edit={edit}
					current={index}
					onOpen={open}
				/>
			</div>
			{bundle.items.length === 0 ? (
				<p className={`${columnClass} text-gray-600`}>{t("design.noItems")}</p>
			) : (
				<FlowsheetDesign
					key={opened}
					bundle={bundle}
					flowsheet={flowsheet}
					at={index}
					edit={edit}
				/>
			)}
		</div>
	);
}

/**
 * A tab for each Flowsheet the player designs, to switch between them or add
 * one, and the name and Delete button of the one at `current`.
 */
function FlowsheetTabs({
	bundle,
	edit,
	current,
	onOpen,
}: {
	bundle: Bundle;
	edit: Edit;
	current: number;
	onOpen: (index: number) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const { flowsheetName, numberedName } = useFlowsheetNames();
	const count = flowsheetsOf(bundle).length;
	/** Whether the player is choosing the mode of a new Flowsheet. */
	const [adding, setAdding] = useState(false);

	const add = (mode: Mode) => {
		edit((bundle) => addFlowsheet(bundle, mode));
		setAdding(false);
		onOpen(count);
	};

	const remove = () => {
		const name = flowsheetName(bundle, current);
		if (window.confirm(t("flowsheets.confirmDelete", { name }))) {
			edit((bundle) => deleteFlowsheet(bundle, current));
			onOpen(Math.max(0, current - 1));
		}
	};

	return (
		<div className="space-y-4">
			<nav
				aria-label={t("flowsheets.list")}
				className="flex flex-wrap border-b border-gray-300 text-sm"
			>
				{Array.from({ length: count }, (_, i) => (
					<button
						// Flowsheets have no ID, and a tab keeps no state of its own.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						key={i}
						type="button"
						onClick={() => i !== current && onOpen(i)}
						aria-current={i === current ? "true" : undefined}
						className={tabClass(i === current)}
					>
						{flowsheetName(bundle, i)}
					</button>
				))}
				<button
					type="button"
					onClick={() => setAdding(!adding)}
					aria-expanded={adding}
					className="flex items-center gap-1 px-3 py-2 font-medium text-blue-700 hover:text-blue-900"
				>
					<svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
						<path
							d="M8 2v12M2 8h12"
							fill="none"
							stroke="currentColor"
							strokeWidth="1.5"
						/>
					</svg>
					{t("flowsheets.add")}
				</button>
			</nav>
			{adding && (
				<fieldset className="space-y-2 rounded-lg border border-gray-300 p-3">
					<legend className="px-1 text-sm font-medium">
						{t("flowsheets.chooseMode")}
					</legend>
					<div className="flex flex-wrap gap-2">
						{modes.map((mode) => (
							<button
								key={mode}
								type="button"
								onClick={() => add(mode)}
								className={primaryButtonClass}
							>
								{t(`design.${mode}`)}
							</button>
						))}
						<button
							type="button"
							onClick={() => setAdding(false)}
							className={buttonClass}
						>
							{t("flowsheets.cancel")}
						</button>
					</div>
				</fieldset>
			)}
			<div className="flex flex-wrap items-end gap-2">
				<div>
					<label htmlFor={`${id}-name`} className="block text-sm font-medium">
						{t("flowsheets.name")}
					</label>
					<input
						id={`${id}-name`}
						value={bundle.flowsheets[current]?.name ?? ""}
						onChange={(event) =>
							edit((bundle) =>
								renameFlowsheet(bundle, current, event.target.value),
							)
						}
						placeholder={numberedName(current)}
						className={`${fieldClass()} mt-1 w-64`}
					/>
				</div>
				<button
					type="button"
					onClick={remove}
					// A Bundle without Flowsheets shows an empty one, with nothing to delete.
					disabled={bundle.flowsheets.length === 0}
					className={buttonClass}
				>
					{t("flowsheets.delete")}
				</button>
			</div>
		</div>
	);
}

/**
 * One Flowsheet's Targets, and its results as lists of Processes, Inputs, and
 * Leftovers. The player expands an Input into a Process by picking a Recipe
 * that makes it, and removes a Process to fold its branch back up.
 */
function FlowsheetDesign({
	bundle,
	flowsheet,
	at,
	edit,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	/** The index of `flowsheet` among the Flowsheets the player designs. */
	at: number;
	edit: Edit;
}) {
	const { streams } = flowsheet;
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));
	const actions = useResultActions(bundle, flowsheet, at, edit);

	return (
		<div className="space-y-8">
			<div className={columnClass}>
				<Targets
					flowsheet={flowsheet}
					items={bundle.items}
					streams={streams}
					modeCanChange={canChangeMode(bundle, at)}
					onMode={(mode) => edit((bundle) => changeMode(bundle, at, mode))}
					onRateUnit={(unit) =>
						change((flowsheet) => changeRateUnit(flowsheet, unit))
					}
					onAdd={(target) =>
						change((flowsheet) => addTarget(flowsheet, target))
					}
					onChange={(index, target) =>
						change((flowsheet) => replaceTarget(flowsheet, index, target))
					}
					onRemove={(index) =>
						change((flowsheet) => removeTarget(flowsheet, index))
					}
				/>
			</div>
			{(flowsheet.targets.length > 0 || flowsheet.processes.length > 0) && (
				<Results bundle={bundle} flowsheet={flowsheet} actions={actions} />
			)}
		</div>
	);
}

function Targets({
	flowsheet: { mode, rateUnit, targets },
	items,
	streams,
	modeCanChange,
	onMode,
	onRateUnit,
	onAdd,
	onChange,
	onRemove,
}: {
	flowsheet: Flowsheet;
	items: Item[];
	streams: Stream[];
	/** Whether the Flowsheet can still change its mode (ADR-0007). */
	modeCanChange: boolean;
	onMode: (mode: Mode) => void;
	onRateUnit: (unit: RateUnit) => void;
	onAdd: (target: Target) => void;
	onChange: (index: number, target: Target) => void;
	onRemove: (index: number) => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(items);
	const per = t(`design.per.${rateUnit}`);

	const hint =
		targets.length === 0
			? t("design.noTargets")
			: mode === "rate"
				? t("design.targetsRateHint", { per })
				: t("design.targetsHint");

	return (
		<section aria-labelledby="targets-heading" className="space-y-3">
			<h2 id="targets-heading" className="text-xl font-semibold">
				{t("design.targets")}
			</h2>
			<ModePicker
				mode={mode}
				rateUnit={rateUnit}
				canChange={modeCanChange}
				onMode={onMode}
				onRateUnit={onRateUnit}
			/>
			<p className="text-sm text-gray-600">{hint}</p>
			{targets.length > 0 && (
				<ul className="space-y-2">
					{targets.map((target, index) => (
						// Targets have no ID. A row keeps only a half-typed amount, and only
						// while its field has focus, so a shifted index loses nothing.
						// biome-ignore lint/suspicious/noArrayIndexKey: see above
						<li key={index}>
							<TargetRow
								number={index + 1}
								target={target}
								mode={mode}
								per={per}
								items={items}
								streams={streams}
								onChange={(target) => onChange(index, target)}
								onRemove={() => onRemove(index)}
								removeLabel={t("design.removeTargetOf", {
									item: nameOf(target.item),
								})}
							/>
						</li>
					))}
				</ul>
			)}
			<NewTarget
				items={items}
				streams={streams}
				mode={mode}
				per={per}
				onAdd={onAdd}
			/>
		</section>
	);
}

/**
 * Total mode or rate mode, which the player picks only while the Flowsheet
 * can still change its mode, and in rate mode the rate unit.
 */
function ModePicker({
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
	const id = useId();

	return (
		<div className="flex flex-wrap items-center gap-x-6 gap-y-2">
			{canChange ? (
				<fieldset className="flex flex-wrap items-center gap-x-3">
					{/* Floated, so the legend sits in line with the choices. */}
					<legend className="float-left text-sm font-medium">
						{t("design.mode")}
					</legend>
					{modes.map((option) => (
						<label key={option} className="flex items-center gap-1">
							<input
								type="radio"
								name={`${id}-mode`}
								checked={mode === option}
								onChange={() => onMode(option)}
							/>
							{t(`design.${option}`)}
						</label>
					))}
				</fieldset>
			) : (
				<p className="text-sm">
					<span className="font-medium">{t("design.mode")}</span>{" "}
					{t(`design.${mode}`)}{" "}
					<span className="text-gray-600">{t("design.modeKept")}</span>
				</p>
			)}
			{mode === "rate" && (
				<div className="flex items-center gap-2">
					<label htmlFor={`${id}-unit`} className="text-sm font-medium">
						{t("design.rateUnit")}
					</label>
					<select
						id={`${id}-unit`}
						value={rateUnit}
						onChange={(event) => {
							const unit = rateUnits.find((u) => u === event.target.value);
							if (unit) onRateUnit(unit);
						}}
						className={fieldClass()}
					>
						{rateUnits.map((unit) => (
							<option key={unit} value={unit}>
								{t(`design.per.${unit}`)}
							</option>
						))}
					</select>
				</div>
			)}
		</div>
	);
}

/** The Bundle's Items to pick from, with an empty first choice when `placeholder` is given. */
function ItemOptions({
	items,
	placeholder,
}: {
	items: Item[];
	placeholder?: string;
}) {
	return (
		<>
			{placeholder !== undefined && (
				<option value="" disabled>
					{placeholder}
				</option>
			)}
			{items.map((item) => (
				<option key={item.id} value={item.id}>
					{displayName(item)}
				</option>
			))}
		</>
	);
}

/** What the player has to fix in a Target amount in `mode`. */
function useAmountProblem(mode: Mode): string {
	const { t } = useTranslation();
	return mode === "total" ? t("recipe.needsAmount") : t("design.needsRate");
}

/** The attributes of a Target amount field in `mode`. */
function amountFieldProps(mode: Mode) {
	return mode === "total"
		? ({ min: 1, step: 1, inputMode: "numeric" } as const)
		: ({ min: 0, step: "any", inputMode: "decimal" } as const);
}

/**
 * A Target the player can change. A change applies as soon as it is valid; an
 * amount that isn't is shown with its problem until the field loses focus, and
 * then goes back to the Target's amount. A rate that no decimal can write, such
 * as 1/60 per second after a change of rate unit, shows rounded, marked with ≈.
 * A Target changed to another Item draws from that Item's first Stream. When
 * its Item has several Streams, the row names the one it draws from.
 */
function TargetRow({
	number,
	target,
	mode,
	per,
	items,
	streams,
	onChange,
	onRemove,
	removeLabel,
}: {
	number: number;
	target: Target;
	mode: Mode;
	/** The rate unit, such as "per minute". */
	per: string;
	items: Item[];
	streams: Stream[];
	onChange: (target: Target) => void;
	onRemove: () => void;
	removeLabel: string;
}) {
	const { t } = useTranslation();
	const { streamName, unitOf } = useItemText(items);
	const id = useId();
	const [typed, setTyped] = useState<string | null>(null);
	const problem = typed !== null && !parseTargetAmount(typed, mode);
	const problemText = useAmountProblem(mode);
	const fieldValue = fieldAmount(target.amount);
	const separate = streamsOfItem(streams, target.item).length > 1;

	return (
		<div>
			<div className="flex flex-wrap items-center gap-2">
				<select
					value={target.item}
					onChange={({ target: { value: item } }) =>
						onChange({ ...target, item, stream: firstStream(streams, item) })
					}
					aria-label={t("design.itemOf", { number })}
					className={`${fieldClass()} w-64`}
				>
					<ItemOptions items={items} />
				</select>
				<span className="flex items-center gap-1">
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
						type="number"
						{...amountFieldProps(mode)}
						value={typed ?? fieldValue.text}
						onChange={(event) => {
							setTyped(event.target.value);
							const amount = parseTargetAmount(event.target.value, mode);
							if (amount) onChange({ ...target, amount });
						}}
						onBlur={() => setTyped(null)}
						aria-label={t("design.amountOf", { number })}
						aria-invalid={problem}
						aria-describedby={problem ? `${id}-problem` : undefined}
						className={`${fieldClass(problem)} w-24`}
					/>
					<UnitSuffix unit={unitOf(target.item)} />
				</span>
				{mode === "rate" && <span className="text-sm">{per}</span>}
				{separate && (
					<span className="text-sm text-gray-600">
						{t("design.drawsFrom", {
							stream: streamName(target),
						})}
					</span>
				)}
				<button
					type="button"
					onClick={onRemove}
					aria-label={removeLabel}
					className={buttonClass}
				>
					{t("design.remove")}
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

/**
 * A form that adds a Target. When its Item already has a Stream, the Target
 * draws from that Stream, or from another the player picks, which can be a new
 * one.
 */
function NewTarget({
	items,
	streams,
	mode,
	per,
	onAdd,
}: {
	items: Item[];
	streams: Stream[];
	mode: Mode;
	/** The rate unit, such as "per minute". */
	per: string;
	onAdd: (target: Target) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const { unitOf } = useItemText(items);
	const [item, setItem] = useState("");
	const [amount, setAmount] = useState("1");
	/** The Stream the player picked, or null for the Item's first Stream. */
	const [stream, setStream] = useState<StreamChoice | null>(null);
	const [showProblems, setShowProblems] = useState(false);
	const problemText = useAmountProblem(mode);

	const itemProblem = showProblems && item === "";
	const amountProblem = showProblems && !parseTargetAmount(amount, mode);
	const hasStream = streamsOfItem(streams, item).length > 0;
	const choice = stream ?? firstStream(streams, item);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const parsed = parseTargetAmount(amount, mode);
		if (item === "" || !parsed) {
			setShowProblems(true);
			return;
		}
		onAdd({
			item,
			amount: parsed,
			stream: chosenStream(choice, streams, item),
		});
		setItem("");
		setAmount("1");
		setStream(null);
		setShowProblems(false);
	};

	return (
		<form onSubmit={submit} noValidate>
			<div className="flex flex-wrap items-end gap-2">
				<div>
					<label htmlFor={`${id}-item`} className="block text-sm font-medium">
						{t("design.item")}
					</label>
					<select
						id={`${id}-item`}
						value={item}
						onChange={(event) => {
							setItem(event.target.value);
							setStream(null);
						}}
						aria-invalid={itemProblem}
						className={`${fieldClass(itemProblem)} mt-1 w-64`}
					>
						<ItemOptions items={items} placeholder={t("design.chooseItem")} />
					</select>
				</div>
				<div>
					<label htmlFor={`${id}-amount`} className="block text-sm font-medium">
						{t("design.amount")}
					</label>
					<div className="mt-1 flex items-center gap-2">
						<input
							id={`${id}-amount`}
							type="number"
							{...amountFieldProps(mode)}
							value={amount}
							onChange={(event) => setAmount(event.target.value)}
							aria-invalid={amountProblem}
							className={`${fieldClass(amountProblem)} w-24`}
						/>
						<UnitSuffix unit={unitOf(item)} />
						{mode === "rate" && <span className="text-sm">{per}</span>}
					</div>
				</div>
				{hasStream && (
					<div>
						<label
							htmlFor={`${id}-stream`}
							className="block text-sm font-medium"
						>
							{t("design.stream")}
						</label>
						<StreamSelect
							id={`${id}-stream`}
							item={item}
							items={items}
							streams={streams}
							value={choice}
							onChange={setStream}
							className={`${fieldClass()} mt-1 w-48`}
						/>
					</div>
				)}
				<button type="submit" className={primaryButtonClass}>
					{t("design.addTarget")}
				</button>
			</div>
			{itemProblem && <p className={problemClass}>{t("design.needsItem")}</p>}
			{amountProblem && <p className={problemClass}>{problemText}</p>}
		</form>
	);
}

/**
 * The solved Flowsheet, drawn as a graph and listed: each Process with its
 * Runs, the Stream each of its Outputs goes into, and in rate mode its
 * Machines and its time per Run; then the Inputs and the Leftovers. The graph
 * spans the window; the lists stay in the page's column.
 */
function Results({
	bundle,
	flowsheet,
	actions,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	actions: ResultActions;
}) {
	const { t } = useTranslation();
	const { recipeText, streamName } = useItemText(bundle.items);
	const {
		per,
		perUnit,
		processName,
		resultText,
		quantityText,
		processResultTexts,
	} = useResultText(bundle, flowsheet);
	const solution = solve(bundle, flowsheet);
	/** The Streams a Process puts into, which the player can fix. */
	const fixable = solution.streams.filter((balance) =>
		isPutInto(flowsheet, balance),
	);

	return (
		<>
			<section aria-labelledby="graph-heading" className="space-y-3">
				<div className={`${columnClass} space-y-1`}>
					<h2 id="graph-heading" className="text-xl font-semibold">
						{t("graph.heading")}
					</h2>
					<p className="text-sm text-gray-600">{t("graph.hint")}</p>
				</div>
				<LazyFlowsheetGraph
					graph={flowsheetGraph(bundle, flowsheet, solution)}
					bundle={bundle}
					flowsheet={flowsheet}
					actions={actions}
				/>
			</section>

			<div className={`${columnClass} space-y-8`}>
				<section aria-labelledby="processes-heading" className="space-y-3">
					<h2 id="processes-heading" className="text-xl font-semibold">
						{t("design.processes")}
					</h2>
					{flowsheet.processes.length === 0 ? (
						<p className="text-gray-600">{t("design.noProcesses")}</p>
					) : (
						<ul className="space-y-2">
							{flowsheet.processes.map((process, index) => {
								const recipe = recipeAt(bundle, process.recipe);
								const result = solution.processes[index];
								if (!result) throw new Error(`No result for Process ${index}`);
								const name = processName(index);
								return (
									<li
										// Processes have no ID. A row keeps only a half-typed time per
										// Run, and only while its field has focus.
										// biome-ignore lint/suspicious/noArrayIndexKey: see above
										key={index}
										className="space-y-2 rounded-lg border border-gray-300 px-4 py-2"
									>
										<div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
											<div className="space-y-1">
												<h3 className="font-semibold">{name}</h3>
												<p className="text-sm text-gray-600">
													{recipeText(recipe)}
												</p>
												<OutputStreams
													bundle={bundle}
													flowsheet={flowsheet}
													process={process}
													index={index}
													onChoose={actions.chooseOutputStream}
												/>
											</div>
											<div className="flex items-center gap-3">
												<span className="flex gap-3 font-semibold">
													{processResultTexts(index, result).map((text) => (
														<span key={text}>{text}</span>
													))}
												</span>
												<RemoveProcessButton
													name={name}
													onRemove={() => actions.remove(index)}
												/>
											</div>
										</div>
										<ProcessFixField
											bundle={bundle}
											flowsheet={flowsheet}
											index={index}
											result={result}
											onFix={actions.fixProcess}
										/>
										{per && (
											<TimePerRunField
												process={process}
												recipe={recipe}
												name={name}
												onChange={(time) =>
													actions.changeTimePerRun(index, time)
												}
											/>
										)}
									</li>
								);
							})}
						</ul>
					)}
				</section>

				{fixable.length > 0 && (
					<section aria-labelledby="streams-heading" className="space-y-3">
						<h2 id="streams-heading" className="text-xl font-semibold">
							{t("design.streams")}
						</h2>
						<p className="text-sm text-gray-600">{t("design.streamsHint")}</p>
						<ul className="space-y-2">
							{fixable.map((balance) => (
								<li
									key={streamKey(balance)}
									className="space-y-1 rounded-lg border border-gray-300 px-4 py-2"
								>
									<div className="flex flex-wrap items-baseline justify-between gap-x-4">
										<h3 className="font-semibold" title={balance.item}>
											{streamName(balance)}
										</h3>
										<span className="text-sm">
											{t("design.made", {
												amount: perUnit(
													quantityText(balance.item, balance.made),
												),
											})}
										</span>
									</div>
									<StreamFixField
										bundle={bundle}
										flowsheet={flowsheet}
										balance={balance}
										onFix={actions.fixStream}
									/>
								</li>
							))}
						</ul>
					</section>
				)}

				<section aria-labelledby="inputs-heading" className="space-y-3">
					<h2 id="inputs-heading" className="text-xl font-semibold">
						{t("design.inputs")}
					</h2>
					<p className="text-sm text-gray-600">{t("design.inputsHint")}</p>
					<ul className="space-y-3">
						{solution.inputs.map((input) => (
							<li key={streamKey(input)} className="space-y-1">
								<p title={input.item}>{resultText(input)}</p>
								<MakeInput
									bundle={bundle}
									flowsheet={flowsheet}
									input={input}
									onExpand={actions.expand}
									className="ml-4"
								/>
							</li>
						))}
					</ul>
				</section>

				<section aria-labelledby="leftovers-heading" className="space-y-3">
					<h2 id="leftovers-heading" className="text-xl font-semibold">
						{t("design.leftovers")}
					</h2>
					{solution.leftovers.length === 0 ? (
						<p className="text-gray-600">{t("design.noLeftovers")}</p>
					) : (
						<ul className="space-y-1">
							{solution.leftovers.map((leftover) => (
								<li key={streamKey(leftover)} title={leftover.item}>
									{resultText(leftover)}
								</li>
							))}
						</ul>
					)}
				</section>
			</div>
		</>
	);
}
