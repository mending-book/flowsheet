import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Item, type ItemId, isItemId, type Unit } from "../bundle";
import {
	buttonClass,
	fieldClass,
	primaryButtonClass,
	problemClass,
} from "../styles";

/**
 * The Bundle's Items, each with a display name and a unit the player can
 * change. The player can add Items before any Recipe uses them, and delete
 * any of them.
 */
export function ItemList({
	items,
	deleteDisabled,
	onAdd,
	onRename,
	onSetUnit,
	onDelete,
}: {
	items: Item[];
	/** Whether deleting is off, as while a Recipe is being edited. */
	deleteDisabled: boolean;
	onAdd: (item: Item) => void;
	onRename: (id: ItemId, name: string) => void;
	onSetUnit: (id: ItemId, unit: Unit) => void;
	onDelete: (id: ItemId) => void;
}) {
	const { t } = useTranslation();

	return (
		<section aria-labelledby="items-heading" className="space-y-3">
			<h2 id="items-heading" className="text-xl font-semibold">
				{t("items.heading")}
			</h2>
			{items.length === 0 ? (
				<p className="text-gray-600">{t("items.empty")}</p>
			) : (
				<>
					<p className="text-sm text-gray-600">{t("items.hint")}</p>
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
							{items.map((item) => (
								<tr key={item.id} className="border-b border-gray-100">
									<td className="py-1 pr-4 font-mono break-all">{item.id}</td>
									<td className="py-1 pr-4">
										<input
											value={item.name}
											onChange={(event) =>
												onRename(item.id, event.target.value)
											}
											placeholder={item.id}
											aria-label={t("items.nameOf", { id: item.id })}
											className={`${fieldClass()} w-full`}
										/>
									</td>
									<td className="py-1 pr-4">
										<UnitSelect
											unit={item.unit}
											onChange={(unit) => onSetUnit(item.id, unit)}
											label={t("items.unitOf", { id: item.id })}
										/>
									</td>
									<td className="py-1">
										<button
											type="button"
											onClick={() => onDelete(item.id)}
											disabled={deleteDisabled}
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
			<NewItem items={items} onAdd={onAdd} />
		</section>
	);
}

/** A form that adds an Item, with its display name, to the Bundle. */
function NewItem({
	items,
	onAdd,
}: {
	items: Item[];
	onAdd: (item: Item) => void;
}) {
	const { t } = useTranslation();
	const formId = useId();
	const [id, setId] = useState("");
	const [name, setName] = useState("");
	const [unit, setUnit] = useState<Unit>("pieces");
	const [showProblem, setShowProblem] = useState(false);

	const trimmed = id.trim();
	const problem = !isItemId(trimmed)
		? t("recipe.needsItem")
		: items.some((item) => item.id === trimmed)
			? t("items.alreadyListed")
			: null;

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (problem) {
			setShowProblem(true);
			return;
		}
		onAdd({ id: trimmed, name, unit });
		setId("");
		setName("");
		setUnit("pieces");
		setShowProblem(false);
	};

	const shownProblem = showProblem ? problem : null;

	return (
		<form onSubmit={submit} noValidate>
			<div className="flex flex-wrap items-end gap-2">
				<div>
					<label htmlFor={`${formId}-id`} className="block text-sm font-medium">
						{t("recipe.item")}
					</label>
					<input
						id={`${formId}-id`}
						value={id}
						onChange={(event) => {
							setId(event.target.value);
							setShowProblem(false);
						}}
						placeholder={t("recipe.itemExample")}
						aria-invalid={shownProblem !== null}
						aria-describedby={shownProblem ? `${formId}-problem` : undefined}
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						className={`${fieldClass(shownProblem !== null)} mt-1 w-64 font-mono`}
					/>
				</div>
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
						onChange={(event) => setName(event.target.value)}
						className={`${fieldClass()} mt-1 w-48`}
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
