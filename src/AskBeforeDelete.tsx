import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	buttonClass,
	dangerButtonClass,
	dangerOutlineButtonClass,
} from "./styles";

/**
 * A red-outlined button that deletes something after one warning: it turns
 * into a red box that asks, in bold, says what goes with it, and deletes only
 * on Delete. Cancel turns it back, and has the focus, so Enter doesn't delete
 * by mistake. In a wrapping flex row, the box takes a line of its own.
 */
export function AskBeforeDelete({
	label,
	question,
	consequence,
	onDelete,
}: {
	/** Such as "Delete Item". */
	label: string;
	/** Such as "Delete Oak Planks?" */
	question: string;
	/** What is deleted with it. */
	consequence: string;
	onDelete: () => void;
}) {
	const [asking, setAsking] = useState(false);

	return asking ? (
		<Warning
			question={question}
			consequence={consequence}
			onDelete={onDelete}
			onCancel={() => setAsking(false)}
		/>
	) : (
		<button
			type="button"
			onClick={() => setAsking(true)}
			className={dangerOutlineButtonClass}
		>
			{label}
		</button>
	);
}

function Warning({
	question,
	consequence,
	onDelete,
	onCancel,
}: {
	question: string;
	consequence: string;
	onDelete: () => void;
	onCancel: () => void;
}) {
	const { t } = useTranslation();
	const cancel = useRef<HTMLButtonElement>(null);

	useEffect(() => cancel.current?.focus(), []);

	return (
		<div className="basis-full space-y-3 rounded-lg border border-danger-line bg-danger-soft p-3 text-sm">
			<p>
				<strong className="font-semibold">{question}</strong> {consequence}
			</p>
			<div className="flex gap-2">
				<button type="button" onClick={onDelete} className={dangerButtonClass}>
					{t("app.delete")}
				</button>
				<button
					ref={cancel}
					type="button"
					onClick={onCancel}
					className={buttonClass}
				>
					{t("app.cancel")}
				</button>
			</div>
		</div>
	);
}
