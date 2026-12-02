import { type FormEvent, useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
	type Item,
	type ItemId,
	idFromName,
	nameAndId,
	type Unit,
} from "../bundle";
import { Popup } from "../Popup";
import { buttonClass, fieldClass, primaryButtonClass } from "../styles";
import { Field } from "./Field";
import { newItemOutcome, sameNamedItem } from "./newItem";
import { UnitSelect } from "./UnitSelect";

/**
 * The New Item popup: a name, an ID, which is made from the name when left
 * empty, and a unit. It points out an Item that has the name already, but
 * adds the new one anyway. An ID another Item has opens that Item instead.
 */
export function NewItemPopup({
	items,
	onAdd,
	onOpenItem,
	onClose,
}: {
	items: Item[];
	/** Adds `item`, which no Item has the ID of, and opens it. */
	onAdd: (item: Item) => void;
	/** Opens the Item `id`'s popup in place of this one, with `notice` on it if given. */
	onOpenItem: (id: ItemId, notice?: string) => void;
	onClose: () => void;
}) {
	const { t } = useTranslation();

	const nameRef = useRef<HTMLInputElement>(null);
	const [name, setName] = useState("");
	const [id, setId] = useState("");
	const [unit, setUnit] = useState<Unit>("pieces");
	const [showProblem, setShowProblem] = useState(false);
	const outcome = newItemOutcome(items, { name, id, unit });
	const nameProblem = showProblem && "problem" in outcome;
	const sameNamed = sameNamedItem(items, name);

	// The popup gives the focus to its first button, ×; a new Item starts with its name.
	useEffect(() => nameRef.current?.focus(), []);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if ("problem" in outcome) setShowProblem(true);
		else if ("existing" in outcome) {
			const existing = items.find((item) => item.id === outcome.existing);
			onOpenItem(
				outcome.existing,
				existing && t("items.hereItIs", { item: nameAndId(existing) }),
			);
		} else onAdd(outcome.add);
	};

	return (
		<Popup title={t("items.newItem")} onClose={onClose}>
			<form onSubmit={submit} noValidate className="space-y-4">
				<Field
					label={t("items.name")}
					problem={nameProblem ? t("items.enterName") : null}
				>
					{(props) => (
						<input
							{...props}
							ref={nameRef}
							value={name}
							onChange={(event) => {
								setName(event.target.value);
								setShowProblem(false);
							}}
							placeholder={t("items.nameExample")}
							className={`${fieldClass(nameProblem)} mt-1 w-full`}
						/>
					)}
				</Field>
				<div className="flex flex-wrap gap-4">
					<Field
						label={t("items.id")}
						hint={t("items.idFromName")}
						className="min-w-48 flex-1"
					>
						{(props) => (
							<input
								{...props}
								value={id}
								onChange={(event) => setId(event.target.value)}
								placeholder={
									idFromName(items, name) ||
									idFromName([], t("items.nameExample"))
								}
								autoCapitalize="none"
								autoCorrect="off"
								spellCheck={false}
								className={`${fieldClass()} mt-1 w-full font-mono`}
							/>
						)}
					</Field>
					<Field label={t("items.unit")}>
						{({ id }) => (
							<UnitSelect
								id={id}
								unit={unit}
								onChange={setUnit}
								className="mt-1"
							/>
						)}
					</Field>
				</div>
				{sameNamed && (
					<p
						role="status"
						className="rounded-lg border border-gather-border bg-gather-soft p-3 text-sm text-gather-ink"
					>
						<Trans
							i18nKey="items.sameName"
							values={{ item: nameAndId(sameNamed) }}
							components={{
								open: (
									<button
										type="button"
										onClick={() => onOpenItem(sameNamed.id)}
										className="font-semibold underline"
									/>
								),
							}}
						/>
					</p>
				)}
				<div className="flex justify-end gap-2 border-t border-line pt-4">
					<button type="button" onClick={onClose} className={buttonClass}>
						{t("items.cancel")}
					</button>
					<button type="submit" className={primaryButtonClass}>
						{t("items.add")}
					</button>
				</div>
			</form>
		</Popup>
	);
}
