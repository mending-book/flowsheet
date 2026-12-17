import { useState } from "react";
import { useTranslation } from "react-i18next";
import { type Item, isItemName, type Tag, type Unit } from "../bundle";
import { fieldClass } from "../styles";
import { Field } from "./Field";
import { UnitSelect } from "./UnitSelect";

/**
 * The name, ID, and unit of an Item or a Tag, which change it without a Save:
 * the name and the unit as the player changes them, the ID when its field
 * loses the focus or the player presses Enter, so an ID typed halfway, such as
 * `stic` on the way to `stick_2`, never replaces its own. An empty name, or an
 * ID with a problem, isn't applied: the field keeps the text, and says why
 * under it.
 */
export function NameIdUnitFields({
	of,
	needsName,
	toId,
	idProblem,
	onRename,
	onChangeId,
	onSetUnit,
}: {
	of: Item | Tag;
	/** What the Name field says when it is empty. */
	needsName: string;
	/** The ID the player means by the text they typed. */
	toId: (typed: string) => string;
	/** What is wrong with `id` as its ID, or null when it can be. */
	idProblem: (id: string) => string | null;
	onRename: (name: string) => void;
	onChangeId: (to: string) => void;
	onSetUnit: (unit: Unit) => void;
}) {
	const { t } = useTranslation();
	/** The name and the ID the player typed, or null for its own. */
	const [typedName, setTypedName] = useState<string | null>(null);
	const [typedId, setTypedId] = useState<string | null>(null);
	const nameProblem = typedName !== null && !isItemName(typedName);
	const to = typedId === null ? of.id : toId(typedId);
	const problem = idProblem(to);

	const applyId = () => {
		if (typedId === null || problem !== null) return;
		if (to !== of.id) onChangeId(to);
		setTypedId(null);
	};

	return (
		<div className="flex flex-wrap gap-3">
			<Field
				label={t("items.name")}
				problem={nameProblem ? needsName : null}
				className="min-w-40 flex-1"
			>
				{(props) => (
					<input
						{...props}
						value={typedName ?? of.name}
						onChange={(event) => {
							setTypedName(event.target.value);
							if (isItemName(event.target.value)) onRename(event.target.value);
						}}
						placeholder={of.id}
						className={`${fieldClass(nameProblem)} mt-1 w-full`}
					/>
				)}
			</Field>
			<Field
				label={t("items.id")}
				problem={problem}
				className="min-w-40 flex-1"
			>
				{(props) => (
					<input
						{...props}
						value={typedId ?? of.id}
						onChange={(event) => setTypedId(event.target.value)}
						onBlur={applyId}
						onKeyDown={(event) => {
							if (event.key === "Enter") applyId();
						}}
						autoCapitalize="none"
						autoCorrect="off"
						spellCheck={false}
						className={`${fieldClass(problem !== null)} mt-1 w-full font-mono`}
					/>
				)}
			</Field>
			<Field label={t("items.unit")}>
				{({ id }) => (
					<UnitSelect
						id={id}
						unit={of.unit}
						onChange={onSetUnit}
						className="mt-1"
					/>
				)}
			</Field>
		</div>
	);
}
