import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addFlowsheet,
	addTarget,
	type Bundle,
	byproductsOf,
	changeFlowsheet,
	changeMode,
	changeRateUnit,
	changeTimePerRun,
	defaultRecipe,
	deleteFlowsheet,
	displayName,
	emptyFlowsheet,
	expandItem,
	type Flowsheet,
	firstStream,
	flowsheetsOf,
	type Item,
	type ItemId,
	isFilled,
	leaveByproduct,
	type Mode,
	modes,
	newStream,
	type Process,
	parseTargetAmount,
	parseTimePerRun,
	processesRemovedWith,
	type RateUnit,
	type Recipe,
	rateUnits,
	recipesMaking,
	removeProcess,
	removeTarget,
	renameFlowsheet,
	replaceTarget,
	type Stream,
	sendByproduct,
	streamKey,
	streamsOf,
	streamsOfItem,
	type Target,
} from "../bundle";
import { approximately, fieldAmount, formatAmount } from "../format";
import type { Fraction } from "../fraction";
import {
	type Leftover,
	type ProcessProblem,
	type StreamAmount,
	solve,
} from "../solver/solve";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
	tabClass,
} from "../styles";
import { UnitSuffix } from "../UnitSuffix";
import type { Edit } from "../url/useBundleInUrl";
import { useFlowsheetNames } from "../useFlowsheetNames";
import { useItemText } from "../useItemText";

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

	return (
		<div className="space-y-8">
			<FlowsheetTabs
				bundle={bundle}
				edit={edit}
				current={index}
				onOpen={open}
			/>
			{bundle.items.length === 0 ? (
				<p className="text-gray-600">{t("design.noItems")}</p>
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

	const add = () => {
		edit(addFlowsheet);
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
					onClick={add}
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
	const streams = streamsOf(flowsheet, bundle.recipes);
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));

	return (
		<div className="space-y-8">
			<Targets
				flowsheet={flowsheet}
				items={bundle.items}
				streams={streams}
				onMode={(mode) => change((flowsheet) => changeMode(flowsheet, mode))}
				onRateUnit={(unit) =>
					change((flowsheet) => changeRateUnit(flowsheet, unit))
				}
				onAdd={(target) => change((flowsheet) => addTarget(flowsheet, target))}
				onChange={(index, target) =>
					change((flowsheet) => replaceTarget(flowsheet, index, target))
				}
				onRemove={(index) =>
					change((flowsheet) => removeTarget(flowsheet, index))
				}
			/>
			{(flowsheet.targets.length > 0 || flowsheet.processes.length > 0) && (
				<Results
					bundle={bundle}
					flowsheet={flowsheet}
					streams={streams}
					onExpand={(stream, recipe, draws) =>
						edit((bundle) => expandItem(bundle, at, stream, recipe, draws))
					}
					onChooseByproduct={(process, item, destination) =>
						change((flowsheet) =>
							destination === "leftover"
								? leaveByproduct(flowsheet, process, item)
								: sendByproduct(flowsheet, process, {
										item,
										stream: destination,
									}),
						)
					}
					onRemove={(index) =>
						edit((bundle) =>
							changeFlowsheet(bundle, at, (flowsheet) =>
								removeProcess(flowsheet, index, bundle.recipes),
							),
						)
					}
					onTimePerRun={(index, time) =>
						change((flowsheet) => changeTimePerRun(flowsheet, index, time))
					}
				/>
			)}
		</div>
	);
}

/**
 * Which Stream of an Item a new use of it draws from: one of the Item's
 * Streams, by its number, or a new Stream.
 */
type StreamChoice = number | "new";

/** The number of the Stream of `item` that `choice` picks, among `streams`. */
function chosenStream(
	choice: StreamChoice,
	streams: Stream[],
	item: ItemId,
): number {
	return choice === "new" ? newStream(streams, item) : choice;
}

/** Picks one of the Streams of `item` in `streams`, or a new Stream of it. */
function StreamSelect({
	id,
	item,
	items,
	streams,
	value,
	onChange,
	className,
}: {
	id: string;
	item: ItemId;
	items: Item[];
	streams: Stream[];
	value: StreamChoice;
	onChange: (choice: StreamChoice) => void;
	className: string;
}) {
	const { t } = useTranslation();
	const { streamName } = useItemText(items);

	return (
		<select
			id={id}
			value={String(value)}
			onChange={({ target }) =>
				onChange(target.value === "new" ? "new" : Number(target.value))
			}
			className={className}
		>
			{streamsOfItem(streams, item).map((stream) => (
				<option key={stream.stream} value={stream.stream}>
					{streamName(stream)}
				</option>
			))}
			<option value="new">{t("design.newStream")}</option>
		</select>
	);
}

function Targets({
	flowsheet: { mode, rateUnit, targets },
	items,
	streams,
	onMode,
	onRateUnit,
	onAdd,
	onChange,
	onRemove,
}: {
	flowsheet: Flowsheet;
	items: Item[];
	streams: Stream[];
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

/** Total mode or rate mode, and in rate mode the rate unit. */
function ModePicker({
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
	const id = useId();

	return (
		<div className="flex flex-wrap items-center gap-x-6 gap-y-2">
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
 * The solved Flowsheet: each Process with its Runs, and in rate mode its
 * Machines and its time per Run, or with the problem that leaves it out of
 * the results; then the Inputs and the Leftovers.
 */
function Results({
	bundle,
	flowsheet,
	streams,
	onExpand,
	onChooseByproduct,
	onRemove,
	onTimePerRun,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	streams: Stream[];
	onExpand: (
		stream: Stream,
		recipe: number,
		draws: Record<ItemId, number>,
	) => void;
	/** Chooses where the `item` Byproduct of the Process at index `process` goes. */
	onChooseByproduct: (
		process: number,
		item: ItemId,
		destination: Destination,
	) => void;
	/** Removes the Process at `index`, and every Process that then no longer leads to a Target. */
	onRemove: (index: number) => void;
	onTimePerRun: (process: number, time: Fraction | null) => void;
}) {
	const { t } = useTranslation();
	const { nameOf, recipeText, streamName, streamAmountText } = useItemText(
		bundle.items,
	);
	const solution = solve(bundle, flowsheet);
	const rateMode = flowsheet.mode === "rate";
	const per = t(`design.per.${flowsheet.rateUnit}`);
	/** The Recipe at `index` in the Bundle. */
	const recipeAt = (index: number) => {
		const recipe = bundle.recipes[index];
		if (!recipe) throw new Error(`The Bundle has no Recipe ${index}`);
		return recipe;
	};
	/** The Recipe at `index` in the Bundle, written out. */
	const recipeTextAt = (index: number) => recipeText(recipeAt(index));
	/** The Process at `index`, named by the Stream it fills. */
	const processName = (index: number) => {
		const process = flowsheet.processes[index];
		if (!process) throw new Error(`No Process ${index}`);
		return streamName(process);
	};
	/**
	 * An amount the Flowsheet uses or makes, in its Stream or, for a Byproduct
	 * left over, of its Item: in rate mode, per the rate unit.
	 */
	const resultText = (amount: Leftover) =>
		rateMode
			? t("design.amountPer", { amount: streamAmountText(amount), per })
			: streamAmountText(amount);

	/** Why a Process is left out of the results. */
	const problemText = (problem: ProcessProblem, process: Process): string => {
		switch (problem.kind) {
			case "interdependent":
				return t("design.interdependent", {
					processes: problem.processes.map(processName).join(", "),
				});
			case "loop": {
				// The last Stream flows back into the first, so the first is named again.
				const names = problem.streams.map(streamName);
				return t("design.loop", { loop: [...names, names[0]].join(" → ") });
			}
			case "noLongerMakes":
				return t("design.noLongerMakes", { item: nameOf(process.item) });
		}
	};

	/** Asks the player first, naming the Processes the removal takes with it. */
	const remove = (index: number) => {
		const others = processesRemovedWith(flowsheet, index, bundle.recipes)
			.filter((removed) => removed !== index)
			.map(processName);
		const question = [
			t("design.confirmRemoveProcess", { item: processName(index) }),
			...(others.length > 0
				? [t("design.alsoRemoved", { processes: others.join(", ") })]
				: []),
		].join("\n\n");
		if (window.confirm(question)) onRemove(index);
	};

	return (
		<>
			<section aria-labelledby="processes-heading" className="space-y-3">
				<h2 id="processes-heading" className="text-xl font-semibold">
					{t("design.processes")}
				</h2>
				{flowsheet.processes.length === 0 ? (
					<p className="text-gray-600">{t("design.noProcesses")}</p>
				) : (
					<ul className="space-y-2">
						{flowsheet.processes.map((process, index) => {
							const recipe = recipeAt(process.recipe);
							const result = solution.processes[index];
							if (!result) throw new Error(`No result for Process ${index}`);
							const problem = result.kind === "runs" ? null : result;
							return (
								<li
									key={streamKey(process)}
									className={`space-y-2 rounded-lg border px-4 py-2 ${problem ? "border-red-300 bg-red-50" : "border-gray-300"}`}
								>
									<div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
										{/* Two Processes can use the same Recipe, so each is named by the Stream it fills. */}
										<div className="space-y-1">
											<h3 className="font-semibold" title={process.item}>
												{streamName(process)}
											</h3>
											<p className="text-sm text-gray-600">
												{recipeText(recipe)}
											</p>
											{/* Shown on a Process left out too, so a choice that makes a Loop can be undone. */}
											{byproductsOf(process, recipe).map((item) => (
												<ByproductChoice
													key={item}
													item={item}
													items={bundle.items}
													streams={streams}
													destination={
														process.sentByproducts?.[item] ?? "leftover"
													}
													onChoose={(destination) =>
														onChooseByproduct(index, item, destination)
													}
												/>
											))}
										</div>
										<div className="flex items-center gap-3">
											{result.kind === "runs" && (
												<RunsAndMachines
													runs={result.runs}
													machines={result.machines}
													per={rateMode ? per : null}
												/>
											)}
											<button
												type="button"
												onClick={() => remove(index)}
												aria-label={t("design.removeProcessOf", {
													item: streamName(process),
												})}
												className={buttonClass}
											>
												{t("design.remove")}
											</button>
										</div>
									</div>
									{problem && (
										<p className={problemClass}>
											{problemText(problem, process)}
										</p>
									)}
									{rateMode && (
										<TimePerRunField
											process={process}
											recipe={recipe}
											item={streamName(process)}
											onChange={(time) => onTimePerRun(index, time)}
										/>
									)}
								</li>
							);
						})}
					</ul>
				)}
			</section>

			<section aria-labelledby="inputs-heading" className="space-y-3">
				<h2 id="inputs-heading" className="text-xl font-semibold">
					{t("design.inputs")}
				</h2>
				<p className="text-sm text-gray-600">{t("design.inputsHint")}</p>
				<ul className="space-y-3">
					{solution.inputs.map((input) => (
						<InputRow
							key={streamKey(input)}
							input={input}
							text={resultText(input)}
							bundle={bundle}
							streams={streams}
							// A Process left out of the results still fills its Stream, so
							// the player fixes or removes it instead of adding another.
							chosen={
								isFilled(flowsheet, input)
									? undefined
									: defaultRecipe(bundle, input.item)
							}
							recipeTextAt={recipeTextAt}
							onExpand={(recipe, draws) => onExpand(input, recipe, draws)}
						/>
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
							<li
								key={
									leftover.stream === undefined
										? leftover.item
										: streamKey({ ...leftover, stream: leftover.stream })
								}
								title={leftover.item}
							>
								{resultText(leftover)}
							</li>
						))}
					</ul>
				)}
			</section>
		</>
	);
}

/** A Process's Runs, and its Machines when it has a Machine count. */
function RunsAndMachines({
	runs,
	machines,
	per,
}: {
	runs: Fraction;
	machines: Fraction | null;
	/** In rate mode the rate unit, such as "per minute"; null in total mode. */
	per: string | null;
}) {
	const { t } = useTranslation();
	const text = formatAmount(runs);

	return (
		<span className="flex gap-3 font-semibold">
			<span>
				{per
					? t("design.runsPer", { runs: text, per })
					: t("design.runs", { runs: text })}
			</span>
			{machines && (
				<span>{t("design.machines", { machines: machines.toString() })}</span>
			)}
		</span>
	);
}

/**
 * A Process's own time per Run, which counts its Machines in place of its
 * Recipe's. Left empty, the Process follows its Recipe, whose time shows as
 * the placeholder. A time that isn't valid is shown with its problem until
 * the field loses focus, and then goes back to the Process's time.
 */
function TimePerRunField({
	process,
	recipe,
	item,
	onChange,
}: {
	process: Process;
	recipe: Recipe;
	/** The name of the Item the Process was added for. */
	item: string;
	/** Called with the Process's own time per Run, or null to follow its Recipe. */
	onChange: (time: Fraction | null) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const [typed, setTyped] = useState<string | null>(null);
	const problem =
		typed !== null && typed.trim() !== "" && !parseTimePerRun(typed);
	const ownTime = process.timePerRun
		? fieldAmount(process.timePerRun).text
		: "";
	const recipeTime = recipe.timePerRun
		? fieldAmount(recipe.timePerRun).text
		: null;

	return (
		<div className="text-sm">
			<div className="flex flex-wrap items-center gap-2">
				<label htmlFor={id} className="font-medium">
					{t("design.timePerRun")}
				</label>
				<input
					id={id}
					type="number"
					min={0}
					step="any"
					inputMode="decimal"
					value={typed ?? ownTime}
					placeholder={recipeTime ?? ""}
					onChange={(event) => {
						const text = event.target.value;
						setTyped(text);
						if (text.trim() === "") onChange(null);
						else {
							const time = parseTimePerRun(text);
							if (time) onChange(time);
						}
					}}
					onBlur={() => setTyped(null)}
					aria-label={t("design.timePerRunOf", { item })}
					aria-invalid={problem}
					aria-describedby={problem ? `${id}-problem` : undefined}
					className={`${fieldClass(problem)} w-20`}
				/>
				<span>{t("design.seconds")}</span>
				<span className="text-gray-600">
					{recipeTime
						? t("design.recipeTime", { time: recipeTime })
						: t("design.recipeNoTime")}
				</span>
			</div>
			{problem && (
				<p id={`${id}-problem`} className={problemClass}>
					{t("recipe.needsTimePerRun")}
				</p>
			)}
		</div>
	);
}

/** A Recipe in the Bundle, at `index`, written out as `text`. */
interface RecipeChoice {
	index: number;
	text: string;
}

/**
 * Expands an Input into a Process: with its Default Recipe, written out under
 * the button, or with one of the `others` that make it, picked from a list.
 * An Item that only one Recipe makes has no other Recipe to choose instead,
 * so its button says just "its Recipe", and no list follows it.
 */
function MakeWith({
	itemName,
	recipe,
	others,
	onMake,
}: {
	itemName: string;
	recipe: RecipeChoice;
	others: RecipeChoice[];
	onMake: (recipe: number) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const several = others.length > 0;

	return (
		<div className="ml-4 space-y-1">
			<div className="flex flex-wrap gap-2">
				<button
					type="button"
					onClick={() => onMake(recipe.index)}
					aria-label={
						several
							? t("design.makeWithDefaultOf", { item: itemName })
							: t("design.makeOf", { item: itemName })
					}
					aria-describedby={`${id}-recipe`}
					className={buttonClass}
				>
					{several ? t("design.makeWithDefault") : t("design.make")}
				</button>
				{several && (
					<select
						value=""
						onChange={(event) => onMake(Number(event.target.value))}
						aria-label={t("design.makeWithAnotherOf", { item: itemName })}
						className={`${fieldClass()} max-w-full text-sm`}
					>
						<option value="" disabled>
							{t("design.makeWithAnother")}
						</option>
						{others.map(({ index, text }) => (
							<option key={index} value={index}>
								{text}
							</option>
						))}
					</select>
				)}
			</div>
			<p id={`${id}-recipe`} className="text-sm text-gray-600">
				{recipe.text}
			</p>
		</div>
	);
}

/**
 * An Input, which the player can expand into a Process with its Default
 * Recipe, `chosen`, or another Recipe that makes its Item. When some of the
 * Recipe's Ingredients need an Item that already has a Stream, the player
 * first picks the Stream each of them draws from: by default the Item's first
 * Stream, or a new one. Every other Ingredient draws from a new Stream.
 */
function InputRow({
	input,
	text,
	bundle,
	streams,
	chosen,
	recipeTextAt,
	onExpand,
}: {
	input: StreamAmount;
	/** `input` written out: in rate mode, per the rate unit. */
	text: string;
	bundle: Bundle;
	streams: Stream[];
	/** Its Default Recipe, or none when it can't be expanded. */
	chosen: number | undefined;
	recipeTextAt: (index: number) => string;
	onExpand: (recipe: number, draws: Record<ItemId, number>) => void;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName } = useItemText(bundle.items);
	const id = useId();
	/** The Recipe picked, and the Stream picked for each Ingredient whose Item has a Stream. */
	const [picked, setPicked] = useState<{
		recipe: number;
		choices: Map<ItemId, StreamChoice>;
	} | null>(null);

	/** The Items the Recipe at `recipe` has as Ingredients. */
	const ingredientItems = (recipe: number) => [
		...new Set(bundle.recipes[recipe]?.ingredients.map(({ item }) => item)),
	];
	const make = (recipe: number, choices: Map<ItemId, StreamChoice>) => {
		const draws = ingredientItems(recipe).map((item) => {
			const choice = choices.get(item) ?? firstStream(streams, item);
			return [item, chosenStream(choice, streams, item)];
		});
		setPicked(null);
		onExpand(recipe, Object.fromEntries(draws));
	};
	const pick = (recipe: number) => {
		const choices = new Map<ItemId, StreamChoice>(
			ingredientItems(recipe)
				.filter((item) => streamsOfItem(streams, item).length > 0)
				.map((item) => [item, firstStream(streams, item)]),
		);
		if (choices.size === 0) make(recipe, choices);
		else setPicked({ recipe, choices });
	};

	return (
		<li className="space-y-1">
			<p title={input.item}>{text}</p>
			{chosen !== undefined && (
				<MakeWith
					itemName={streamName(input)}
					recipe={{ index: chosen, text: recipeTextAt(chosen) }}
					others={recipesMaking(bundle, input.item)
						.filter((index) => index !== chosen)
						.map((index) => ({ index, text: recipeTextAt(index) }))}
					onMake={pick}
				/>
			)}
			{picked !== null && (
				<fieldset className="ml-4 space-y-2 rounded-lg border border-gray-300 p-3">
					<legend className="px-1 text-sm font-medium">
						{t("design.chooseStreams")}
					</legend>
					<p className="text-sm text-gray-600">{recipeTextAt(picked.recipe)}</p>
					{[...picked.choices].map(([item, choice]) => (
						<div key={item} className="flex flex-wrap items-center gap-2">
							<label htmlFor={`${id}-${item}`} className="w-40 text-sm">
								{nameOf(item)}
							</label>
							<StreamSelect
								id={`${id}-${item}`}
								item={item}
								items={bundle.items}
								streams={streams}
								value={choice}
								onChange={(choice) =>
									setPicked({
										...picked,
										choices: new Map(picked.choices).set(item, choice),
									})
								}
								className={`${fieldClass()} w-48 text-sm`}
							/>
						</div>
					))}
					<div className="flex gap-2">
						<button
							type="button"
							onClick={() => make(picked.recipe, picked.choices)}
							className={primaryButtonClass}
						>
							{t("design.confirmMake")}
						</button>
						<button
							type="button"
							onClick={() => setPicked(null)}
							className={buttonClass}
						>
							{t("design.cancel")}
						</button>
					</div>
				</fieldset>
			)}
		</li>
	);
}

/**
 * Where a Byproduct goes: into the Stream of its Item with this number, or
 * left as a Leftover.
 */
type Destination = number | "leftover";

/**
 * Where one Byproduct of a Process goes, which the player can change: left
 * over, or sent into one of its Item's Streams. While the Item has no Stream,
 * the Byproduct can go into the Item's first one.
 */
function ByproductChoice({
	item,
	items,
	streams,
	destination,
	onChoose,
}: {
	/** The Byproduct's Item. */
	item: ItemId;
	items: Item[];
	streams: Stream[];
	destination: Destination;
	onChoose: (destination: Destination) => void;
}) {
	const { t } = useTranslation();
	const { nameOf, streamName } = useItemText(items);
	const id = useId();
	const itemStreams = streamsOfItem(streams, item);
	const into =
		itemStreams.length > 0
			? itemStreams
			: [{ item, stream: firstStream(streams, item) }];

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<label htmlFor={id}>
				{t("design.byproductOf", { item: nameOf(item) })}
			</label>
			<select
				id={id}
				value={String(destination)}
				onChange={({ target }) =>
					onChoose(
						target.value === "leftover" ? "leftover" : Number(target.value),
					)
				}
				className={`${fieldClass()} max-w-full`}
			>
				<option value="leftover">{t("design.leaveAsLeftover")}</option>
				{into.map((stream) => (
					<option key={stream.stream} value={stream.stream}>
						{t("design.sendIntoStream", { stream: streamName(stream) })}
					</option>
				))}
			</select>
		</div>
	);
}
