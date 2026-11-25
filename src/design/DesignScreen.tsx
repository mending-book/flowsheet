import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	addTarget,
	type Bundle,
	byproductsOf,
	changeFlowsheet,
	defaultRecipe,
	displayName,
	emptyFlowsheet,
	expandItem,
	type Flowsheet,
	type Ingredient,
	type Item,
	type ItemId,
	isAmount,
	isFilled,
	leaveByproduct,
	type Output,
	type Process,
	parseAmount,
	processesRemovedWith,
	type Recipe,
	recipesMaking,
	removeProcess,
	removeTarget,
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
} from "../styles";
import type { Edit } from "../url/useBundleInUrl";

/** The index of the Flowsheet the screen shows: the Bundle's only one, for now (#10 adds more). */
const openFlowsheet = 0;

/**
 * The Design screen: the Flowsheet's Targets, and its results as lists of
 * Processes, Inputs, and Leftovers. The player expands an Input into a Process
 * by picking a Recipe that makes it, and removes a Process to fold its branch
 * back up.
 */
export function DesignScreen({ bundle, edit }: { bundle: Bundle; edit: Edit }) {
	const { t } = useTranslation();
	const flowsheet = bundle.flowsheets[openFlowsheet] ?? emptyFlowsheet;
	const change = (change: (flowsheet: Flowsheet) => Flowsheet) =>
		edit((bundle) => changeFlowsheet(bundle, openFlowsheet, change));

	if (bundle.items.length === 0) {
		return <p className="text-gray-600">{t("design.noItems")}</p>;
	}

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
						edit((bundle) => expandItem(bundle, openFlowsheet, item, recipe))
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
							changeFlowsheet(bundle, openFlowsheet, (flowsheet) =>
								removeProcess(flowsheet, index, bundle.recipes),
							),
						)
					}
				/>
			)}
		</div>
	);
}

/** Names the Bundle's Items as the player sees them. */
function useNames(items: Item[]) {
	const { t } = useTranslation();
	const byId = new Map(items.map((item) => [item.id, item]));
	const nameOf = (id: ItemId) => {
		const item = byId.get(id);
		return item ? displayName(item) : id;
	};
	const amountText = (amount: { toString(): string }, id: ItemId) =>
		t("recipe.amountOf", { amount: amount.toString(), item: nameOf(id) });
	const recipeText = (recipe: Recipe) => {
		const list = (entries: (Ingredient | Output)[]) =>
			entries.map(({ item, amount }) => amountText(amount, item)).join(" + ");
		return t("design.recipe", {
			machine: recipe.machine,
			ingredients: list(recipe.ingredients),
			outputs: list(recipe.outputs),
		});
	};
	return { nameOf, amountText, recipeText };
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
	const { nameOf } = useNames(items);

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
					<input
						id={`${id}-amount`}
						type="number"
						min={1}
						step={1}
						inputMode="numeric"
						value={amount}
						onChange={(event) => setAmount(event.target.value)}
						aria-invalid={amountProblem}
						className={`${fieldClass(amountProblem)} mt-1 w-24`}
					/>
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
	const { nameOf, amountText, recipeText } = useNames(bundle.items);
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
