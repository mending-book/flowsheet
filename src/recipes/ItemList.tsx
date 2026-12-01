import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	type Item,
	type ItemId,
	type ItemIdProblem,
	idFromName,
	isItemName,
	itemIdProblem,
	type NewItem,
	type Unit,
} from "../bundle";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";
import { useItemText } from "../useItemText";

/**
 * The Bundle's Items, each with an ID, a display name, and a unit the player
 * can change. The player can add Items before any Recipe uses them, and delete
 * the ones no Recipe uses.
 */
export function ItemList({
	items,
	used,
	onAdd,
	onNewRecipe,
	newRecipeDisabled,
	onChangeId,
	onRename,
	onSetUnit,
	onDelete,
}: {
	items: Item[];
	/** The Items a Recipe uses, which can't be deleted. */
	used: Set<ItemId>;
	onAdd: (item: NewItem) => void;
	/** Opens the Recipe editor on a new Recipe that makes the Item. */
	onNewRecipe: (id: ItemId) => void;
	/** Whether the Recipe editor is open already, so no new Recipe can start. */
	newRecipeDisabled: boolean;
	/** Changes the ID of the Item `from` to `to`, which no other Item has. */
	onChangeId: (from: ItemId, to: ItemId) => void;
	onRename: (id: ItemId, name: string) => void;
	onSetUnit: (id: ItemId, unit: Unit) => void;
	onDelete: (id: ItemId) => void;
}) {
	const { t } = useTranslation();
	const { nameAndIdOf } = useItemText(items);

	return (
		<section aria-labelledby="items-heading" className="space-y-3">
			<h2 id="items-heading" className="text-xl font-semibold">
				{t("items.heading")}
			</h2>
			{items.length === 0 ? (
				<p className="text-gray-600">{t("items.empty")}</p>
			) : (
				<>
					<p className="text-sm text-gray-600">
						{t("items.hint")} {t("items.idHint")}
					</p>
					<table className="w-full text-left text-sm">
						<thead>
							<tr className="border-b border-gray-300">
								<th className="py-1 pr-4 font-medium">{t("items.id")}</th>
								<th className="py-1 pr-4 font-medium">{t("items.name")}</th>
								<th className="py-1 pr-4 font-medium">{t("items.unit")}</th>
								<th className="py-1">
									<span className="sr-only">{t("items.delete")}</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{items.map((item, index) => (
								// Keyed by place, so a row keeps its fields, and their focus,
								// when its ID changes. A row keeps only a half-typed ID or
								// name, and only while its field has focus, so a shifted
								// index loses nothing.
								// biome-ignore lint/suspicious/noArrayIndexKey: see above
								<tr key={index} className="border-b border-gray-100 align-top">
									<td className="py-1 pr-4">
										<ItemIdField
											item={item}
											items={items}
											onChange={(to) => onChangeId(item.id, to)}
										/>
									</td>
									<td className="py-1 pr-4">
										<ItemNameField
											item={item}
											onChange={(name) => onRename(item.id, name)}
										/>
									</td>
									<td className="py-1 pr-4">
										<UnitSelect
											unit={item.unit}
											onChange={(unit) => onSetUnit(item.id, unit)}
											label={t("items.unitOf", { id: item.id })}
										/>
									</td>
									<td className="flex gap-2 py-1">
										<button
											type="button"
											onClick={() => onNewRecipe(item.id)}
											disabled={newRecipeDisabled}
											aria-label={t("items.newRecipeFor", {
												item: nameAndIdOf(item.id),
											})}
											className={buttonClass}
										>
											{t("items.newRecipe")}
										</button>
										<button
											type="button"
											onClick={() => onDelete(item.id)}
											disabled={used.has(item.id)}
											aria-label={t("items.deleteOf", { id: item.id })}
											className={buttonClass}
										>
											{t("items.delete")}
										</button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</>
			)}
			<AddItemForm items={items} onAdd={onAdd} />
		</section>
	);
}

/**
 * Writes why `id` can't be an Item's ID, as the player reads it: "Stick
 * already has this ID." or "An Item needs an ID."
 */
function useIdProblemText(items: Item[]) {
	const { t } = useTranslation();
	const { nameOf } = useItemText(items);
	return (problem: ItemIdProblem, id: ItemId) =>
		problem === "taken"
			? t("items.idTaken", { item: nameOf(id) })
			: t("items.needsId");
}

/**
 * An Item's ID, which the player can change. A change applies when the field
 * loses focus or the player presses Enter, unless the new ID is empty or
 * another Item's, which the field says while the player types. Such a change
 * isn't applied: losing focus, or pressing Escape, goes back to the Item's ID.
 */
function ItemIdField({
	item,
	items,
	onChange,
}: {
	item: Item;
	items: Item[];
	onChange: (to: ItemId) => void;
}) {
	const { t } = useTranslation();
	const fieldId = useId();
	const problemText = useIdProblemText(items);
	/** The ID the player is typing, or null while they aren't. */
	const [typed, setTyped] = useState<string | null>(null);
	const to = typed === null ? item.id : typed.trim();
	const problem = typed === null ? null : itemIdProblem(items, to, item.id);

	const apply = () => {
		if (!problem && to !== item.id) onChange(to);
		setTyped(null);
	};

	return (
		<>
			<input
				value={typed ?? item.id}
				onChange={(event) => setTyped(event.target.value)}
				onBlur={apply}
				onKeyDown={(event) => {
					if (event.key === "Enter" && !problem) apply();
					if (event.key === "Escape") setTyped(null);
				}}
				aria-label={t("items.idOf", { id: item.id })}
				aria-invalid={problem !== null}
				aria-describedby={problem ? `${fieldId}-problem` : undefined}
				autoCapitalize="none"
				autoCorrect="off"
				spellCheck={false}
				className={`${fieldClass(problem !== null)} w-full min-w-40 font-mono`}
			/>
			{problem && (
				<p id={`${fieldId}-problem`} className={problemClass}>
					{problemText(problem, to)}
				</p>
			)}
		</>
	);
}

/**
 * An Item's display name, which the player can change; another Item can have
 * the same one. A change applies as the player types, unless the name is
 * empty, which the field says. Such a change isn't applied: losing focus goes
 * back to the Item's name.
 */
function ItemNameField({
	item,
	onChange,
}: {
	item: Item;
	onChange: (name: string) => void;
}) {
	const { t } = useTranslation();
	const fieldId = useId();
	/** The name the player is typing, or null while they aren't. */
	const [typed, setTyped] = useState<string | null>(null);
	const problem = typed !== null && !isItemName(typed);

	return (
		<>
			<input
				value={typed ?? item.name}
				onChange={(event) => {
					setTyped(event.target.value);
					if (isItemName(event.target.value)) onChange(event.target.value);
				}}
				onBlur={() => setTyped(null)}
				placeholder={item.id}
				aria-label={t("items.nameOf", { id: item.id })}
				aria-invalid={problem}
				aria-describedby={problem ? `${fieldId}-problem` : undefined}
				className={`${fieldClass(problem)} w-full`}
			/>
			{problem && (
				<p id={`${fieldId}-problem`} className={problemClass}>
					{t("items.needsName")}
				</p>
			)}
		</>
	);
}

/**
 * A form that adds an Item to the Bundle by its display name, with the ID the
 * player types, or else one made from the name.
 */
function AddItemForm({
	items,
	onAdd,
}: {
	items: Item[];
	onAdd: (item: NewItem) => void;
}) {
	const { t } = useTranslation();
	const formId = useId();
	const idProblemText = useIdProblemText(items);
	const [name, setName] = useState("");
	const [id, setId] = useState("");
	const [unit, setUnit] = useState<Unit>("pieces");
	const [showProblem, setShowProblem] = useState(false);

	const typedId = id.trim();
	/** The ID the Item gets: the one the player typed, or else one made from its name. */
	const newId = typedId || idFromName(items, name);
	const hasName = isItemName(name);
	const idProblem = itemIdProblem(items, newId);
	const nameInvalid = showProblem && !hasName;
	const idInvalid = showProblem && hasName && idProblem !== null;

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!hasName || idProblem) {
			setShowProblem(true);
			return;
		}
		onAdd(typedId ? { id: typedId, name, unit } : { name, unit });
		setName("");
		setId("");
		setUnit("pieces");
		setShowProblem(false);
	};

	const shownProblem = nameInvalid
		? t("items.needsName")
		: idInvalid && idProblem
			? idProblemText(idProblem, newId)
			: null;

	return (
		<form onSubmit={submit} noValidate>
			<div className="flex flex-wrap items-end gap-2">
				<div>
					<label
						htmlFor={`${formId}-name`}
						className="block text-sm font-medium"
					>
						{t("items.name")}
					</label>
					<input
						id={`${formId}-name`}
						value={name}
						onChange={(event) => {
							setName(event.target.value);
							setShowProblem(false);
						}}
						placeholder={t("items.nameExample")}
						aria-invalid={nameInvalid}
						aria-describedby={nameInvalid ? `${formId}-problem` : undefined}
						className={`${fieldClass(nameInvalid)} mt-1 w-48`}
					/>
				</div>
				<div>
					<label htmlFor={`${formId}-id`} className="block text-sm font-medium">
						{t("items.optionalId")}
					</label>
					<input
						id={`${formId}-id`}
						value={id}
						onChange={(event) => {
							setId(event.target.value);
							setShowProblem(false);
						}}
						placeholder={
							idFromName(items, name) || idFromName([], t("items.nameExample"))
						}
						aria-invalid={idInvalid}
						aria-describedby={idInvalid ? `${formId}-problem` : undefined}
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						className={`${fieldClass(idInvalid)} mt-1 w-64 font-mono`}
					/>
				</div>
				<div>
					<label
						htmlFor={`${formId}-unit`}
						className="block text-sm font-medium"
					>
						{t("items.unit")}
					</label>
					<UnitSelect
						id={`${formId}-unit`}
						unit={unit}
						onChange={setUnit}
						className="mt-1"
					/>
				</div>
				<button type="submit" className={primaryButtonClass}>
					{t("items.add")}
				</button>
			</div>
			{shownProblem && (
				<p id={`${formId}-problem`} className={problemClass}>
					{shownProblem}
				</p>
			)}
		</form>
	);
}

/** Picks how an Item is counted: in pieces, or in mB for a fluid. */
function UnitSelect({
	unit,
	onChange,
	id,
	label,
	className = "",
}: {
	unit: Unit;
	onChange: (unit: Unit) => void;
	id?: string;
	/** The accessible name, when no `<label>` names the select. */
	label?: string;
	className?: string;
}) {
	const { t } = useTranslation();

	return (
		<select
			id={id}
			value={unit}
			onChange={(event) =>
				onChange(event.target.value === "mB" ? "mB" : "pieces")
			}
			aria-label={label}
			className={`${fieldClass()} ${className}`}
		>
			<option value="pieces">{t("units.pieces")}</option>
			<option value="mB">{t("units.mB")}</option>
		</select>
	);
}
