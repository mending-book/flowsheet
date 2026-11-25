import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addFlowsheet,
	addTarget,
	type Bundle,
	byproductsOf,
	changeFlowsheet,
	defaultRecipe,
	deleteFlowsheet,
	displayName,
	emptyFlowsheet,
	expandItem,
	type Flowsheet,
	flowsheetsOf,
	type Item,
	type ItemId,
	isAmount,
	isFilled,
	leaveByproduct,
	type Process,
	parseAmount,
	processesRemovedWith,
	recipesMaking,
	removeProcess,
	removeTarget,
	renameFlowsheet,
	replaceTarget,
	sendByproduct,
	type Target,
} from "../bundle";
import { type Amount, type ProcessProblem, solve } from "../solver/solve";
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
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, at, change));

	return (
		<div className="space-y-8">
			<Targets
				targets={flowsheet.targets}
				items={bundle.items}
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
					onExpand={(item, recipe) =>
						edit((bundle) => expandItem(bundle, at, item, recipe))
					}
					onChooseByproduct={(process, item, destination) =>
						change((flowsheet) =>
							destination === "stream"
								? sendByproduct(flowsheet, process, item)
								: leaveByproduct(flowsheet, process, item),
						)
					}
					onRemove={(index) =>
						edit((bundle) =>
							changeFlowsheet(bundle, at, (flowsheet) =>
								removeProcess(flowsheet, index, bundle.recipes),
							),
						)
					}
				/>
			)}
		</div>
	);
}

function Targets({
	targets,
	items,
	onAdd,
	onChange,
	onRemove,
}: {
	targets: Target[];
	items: Item[];
	onAdd: (target: Target) => void;
	onChange: (index: number, target: Target) => void;
	onRemove: (index: number) => void;
}) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(items);

	return (
		<section aria-labelledby="targets-heading" className="space-y-3">
			<h2 id="targets-heading" className="text-xl font-semibold">
				{t("design.targets")}
			</h2>
			<p className="text-sm text-gray-600">
				{targets.length === 0 ? t("design.noTargets") : t("design.targetsHint")}
			</p>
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
								items={items}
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
			<NewTarget items={items} onAdd={onAdd} />
		</section>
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

/**
 * A Target the player can change. A change applies as soon as it is valid; an
 * amount that isn't is shown with its problem until the field loses focus, and
 * then goes back to the Target's amount.
 */
function TargetRow({
	number,
	target,
	items,
	onChange,
	onRemove,
	removeLabel,
}: {
	number: number;
	target: Target;
	items: Item[];
	onChange: (target: Target) => void;
	onRemove: () => void;
	removeLabel: string;
}) {
	const { t } = useTranslation();
	const id = useId();
	const { unitOf } = useItemText(items);
	const [typed, setTyped] = useState<string | null>(null);
	const problem = typed !== null && !isAmount(parseAmount(typed));

	return (
		<div>
			<div className="flex flex-wrap items-center gap-2">
				<select
					value={target.item}
					onChange={(event) =>
						onChange({ ...target, item: event.target.value })
					}
					aria-label={t("design.itemOf", { number })}
					className={`${fieldClass()} w-64`}
				>
					<ItemOptions items={items} />
				</select>
				<input
					type="number"
					min={1}
					step={1}
					inputMode="numeric"
					value={typed ?? String(target.amount)}
					onChange={(event) => {
						setTyped(event.target.value);
						const amount = parseAmount(event.target.value);
						if (isAmount(amount)) onChange({ ...target, amount });
					}}
					onBlur={() => setTyped(null)}
					aria-label={t("design.amountOf", { number })}
					aria-invalid={problem}
					aria-describedby={problem ? `${id}-problem` : undefined}
					className={`${fieldClass(problem)} w-24`}
				/>
				<UnitSuffix unit={unitOf(target.item)} />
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
					{t("recipe.needsAmount")}
				</p>
			)}
		</div>
	);
}

/** A form that adds a Target. */
function NewTarget({
	items,
	onAdd,
}: {
	items: Item[];
	onAdd: (target: Target) => void;
}) {
	const { t } = useTranslation();
	const id = useId();
	const { unitOf } = useItemText(items);
	const [item, setItem] = useState("");
	const [amount, setAmount] = useState("1");
	const [showProblems, setShowProblems] = useState(false);

	const itemProblem = showProblems && item === "";
	const amountProblem = showProblems && !isAmount(parseAmount(amount));

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const parsed = parseAmount(amount);
		if (item === "" || !isAmount(parsed)) {
			setShowProblems(true);
			return;
		}
		onAdd({ item, amount: parsed });
		setItem("");
		setAmount("1");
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
						onChange={(event) => setItem(event.target.value)}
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
					<span className="mt-1 flex items-center gap-1">
						<input
							id={`${id}-amount`}
							type="number"
							min={1}
							step={1}
							inputMode="numeric"
							value={amount}
							onChange={(event) => setAmount(event.target.value)}
							aria-invalid={amountProblem}
							className={`${fieldClass(amountProblem)} w-24`}
						/>
						<UnitSuffix unit={unitOf(item)} />
					</span>
				</div>
				<button type="submit" className={primaryButtonClass}>
					{t("design.addTarget")}
				</button>
			</div>
			{itemProblem && <p className={problemClass}>{t("design.needsItem")}</p>}
			{amountProblem && (
				<p className={problemClass}>{t("recipe.needsAmount")}</p>
			)}
		</form>
	);
}

/**
 * The solved Flowsheet: each Process with its Runs, or with the problem that
 * leaves it out of the results, then the Inputs and the Leftovers.
 */
function Results({
	bundle,
	flowsheet,
	onExpand,
	onChooseByproduct,
	onRemove,
}: {
	bundle: Bundle;
	flowsheet: Flowsheet;
	onExpand: (item: ItemId, recipe: number) => void;
	/** Chooses where the `item` Byproduct of the Process at index `process` goes. */
	onChooseByproduct: (
		process: number,
		item: ItemId,
		destination: Destination,
	) => void;
	/** Removes the Process at `index`, and every Process that then no longer leads to a Target. */
	onRemove: (index: number) => void;
}) {
	const { t } = useTranslation();
	const { nameOf, amountText, recipeText } = useItemText(bundle.items);
	const solution = solve(bundle, flowsheet);
	/** The Recipe at `index` in the Bundle. */
	const recipeAt = (index: number) => {
		const recipe = bundle.recipes[index];
		if (!recipe) throw new Error(`The Bundle has no Recipe ${index}`);
		return recipe;
	};
	/** The Recipe at `index` in the Bundle, written out. */
	const recipeTextAt = (index: number) => recipeText(recipeAt(index));
	/** The Process at `index`, named by the Item it was added for. */
	const processName = (index: number) => {
		const process = flowsheet.processes[index];
		if (!process) throw new Error(`No Process ${index}`);
		return nameOf(process.item);
	};

	/** Why a Process is left out of the results. */
	const problemText = (problem: ProcessProblem, process: Process): string => {
		switch (problem.kind) {
			case "interdependent":
				return t("design.interdependent", {
					processes: problem.processes.map(processName).join(", "),
				});
			case "loop": {
				// The last Item flows back into the first, so the first is named again.
				const names = problem.items.map(nameOf);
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

	const amounts = (list: Amount[], empty: string) =>
		list.length === 0 ? (
			<p className="text-gray-600">{empty}</p>
		) : (
			<ul className="space-y-1">
				{list.map(({ item, amount }) => (
					<li key={item} title={item}>
						{amountText(amount, item)}
					</li>
				))}
			</ul>
		);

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
							const result = solution.processes[index];
							if (!result) throw new Error(`No result for Process ${index}`);
							const problem = result.kind === "runs" ? null : result;
							return (
								<li
									key={process.item}
									className={`rounded-lg border px-4 py-2 ${problem ? "border-red-300 bg-red-50" : "border-gray-300"}`}
								>
									<div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
										{/* Two Processes can use the same Recipe, so each is named by the Item it was added for. */}
										<div className="space-y-1">
											<h3 className="font-semibold" title={process.item}>
												{nameOf(process.item)}
											</h3>
											<p className="text-sm text-gray-600">
												{recipeTextAt(process.recipe)}
											</p>
											{/* Shown on a Process left out too, so a choice that makes a Loop can be undone. */}
											{byproductsOf(process, recipeAt(process.recipe)).map(
												(item) => (
													<ByproductChoice
														key={item}
														name={nameOf(item)}
														destination={
															process.sentByproducts?.includes(item)
																? "stream"
																: "leftover"
														}
														onChoose={(destination) =>
															onChooseByproduct(index, item, destination)
														}
													/>
												),
											)}
										</div>
										<div className="flex items-center gap-3">
											{result.kind === "runs" && (
												<span className="font-semibold">
													{t("design.runs", { runs: result.runs.toString() })}
												</span>
											)}
											<button
												type="button"
												onClick={() => remove(index)}
												aria-label={t("design.removeProcessOf", {
													item: nameOf(process.item),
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
					{solution.inputs.map(({ item, amount }) => {
						// A Process left out of the results still fills its Stream, so
						// the player fixes or removes it instead of adding another.
						const chosen = isFilled(flowsheet, item)
							? undefined
							: defaultRecipe(bundle, item);
						return (
							<li key={item} className="space-y-1">
								<p title={item}>{amountText(amount, item)}</p>
								{chosen !== undefined && (
									<MakeWith
										itemName={nameOf(item)}
										recipe={{ index: chosen, text: recipeTextAt(chosen) }}
										others={recipesMaking(bundle, item)
											.filter((index) => index !== chosen)
											.map((index) => ({ index, text: recipeTextAt(index) }))}
										onMake={(recipe) => onExpand(item, recipe)}
									/>
								)}
							</li>
						);
					})}
				</ul>
			</section>

			<section aria-labelledby="leftovers-heading" className="space-y-3">
				<h2 id="leftovers-heading" className="text-xl font-semibold">
					{t("design.leftovers")}
				</h2>
				{amounts(solution.leftovers, t("design.noLeftovers"))}
			</section>
		</>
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

/** Where a Byproduct goes: into the Stream of its Item, or left as a Leftover. */
type Destination = "stream" | "leftover";

/** Where one Byproduct of a Process goes, which the player can change. */
function ByproductChoice({
	name,
	destination,
	onChoose,
}: {
	/** The Byproduct's Item, as the player sees it. */
	name: string;
	destination: Destination;
	onChoose: (destination: Destination) => void;
}) {
	const { t } = useTranslation();
	const id = useId();

	return (
		<div className="flex flex-wrap items-center gap-2 text-sm">
			<label htmlFor={id}>{t("design.byproductOf", { item: name })}</label>
			<select
				id={id}
				value={destination}
				// The options' values are the two Destinations.
				onChange={(event) => onChoose(event.target.value as Destination)}
				className={`${fieldClass()} max-w-full`}
			>
				<option value="leftover">{t("design.leaveAsLeftover")}</option>
				<option value="stream">
					{t("design.sendIntoStream", { item: name })}
				</option>
			</select>
		</div>
	);
}
