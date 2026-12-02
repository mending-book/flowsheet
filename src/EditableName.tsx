import { useEffect, useRef, useState } from "react";

/**
 * A name the player renames where it shows, such as a Flowsheet's at the top
 * of the left panel, or the Bundle's in the header. Clicking it turns it into
 * a text field of the same size in the same place, which then grows and
 * shrinks with what is typed, up to the width `className` allows. Enter, or
 * leaving the field, saves what is typed, trimmed, and Escape cancels. An
 * empty name shows `unnamed`, also the field's placeholder, and is saved as
 * empty. A name too long for its place is cut short until clicked.
 */
export function EditableName({
	name,
	unnamed,
	muteUnnamed = false,
	label,
	textClass,
	className = "",
	onRename,
}: {
	name: string;
	/** What shows while the name is empty, such as "Flowsheet 2". */
	unnamed: string;
	/** Whether `unnamed` shows in the faint color, as no name rather than a name. */
	muteUnnamed?: boolean;
	/** The text field's accessible label. */
	label: string;
	/** The size and weight of the text, the same in both looks. */
	textClass: string;
	/** Where it sits and how wide it may grow. */
	className?: string;
	onRename: (name: string) => void;
}) {
	/** What is typed in the field, while it is open. */
	const [typed, setTyped] = useState<string>();
	const editing = typed !== undefined;
	const field = useRef<HTMLInputElement>(null);
	const button = useRef<HTMLButtonElement>(null);
	/** Whether leaving the field, as Escape does, drops what is typed. */
	const cancelled = useRef(false);
	/**
	 * Whether the name takes the focus back once the field closes, as it does
	 * after Enter or Escape, but not after a click elsewhere.
	 */
	const refocus = useRef(false);

	useEffect(() => {
		if (editing) {
			field.current?.select();
		} else if (refocus.current) {
			refocus.current = false;
			button.current?.focus();
		}
	}, [editing]);

	/** Both looks, with the same border and padding, so the two are the same size. */
	const look = `rounded-md border px-1.5 py-0.5 text-left ${textClass}`;
	const shown = name.trim();

	return (
		// One cell, which the name or the field fills.
		<span className={`grid grid-cols-1 ${className}`}>
			{editing ? (
				<>
					{/* Unseen, it makes the cell as wide as what is typed, or the placeholder. */}
					<span
						aria-hidden="true"
						className={`${look} invisible col-start-1 row-start-1 overflow-hidden whitespace-pre`}
					>
						{typed || unnamed}
					</span>
					<input
						ref={field}
						// The field's own width would widen the cell; it takes the cell's.
						size={1}
						value={typed}
						onChange={(event) => setTyped(event.currentTarget.value)}
						placeholder={unnamed}
						aria-label={label}
						onKeyDown={(event) => {
							if (event.key !== "Enter" && event.key !== "Escape") return;
							// Enter or Escape that ends a Korean syllable only ends the syllable.
							// Safari sends that key once the syllable has ended, as key code 229.
							if (event.nativeEvent.isComposing || event.keyCode === 229)
								return;
							// The name takes the focus before the key is done, and Enter
							// would then click it open again.
							event.preventDefault();
							cancelled.current = event.key === "Escape";
							refocus.current = true;
							event.currentTarget.blur();
						}}
						onBlur={(event) => {
							const saved = event.currentTarget.value.trim();
							if (!cancelled.current && saved !== name) onRename(saved);
							cancelled.current = false;
							setTyped(undefined);
						}}
						className={`${look} col-start-1 row-start-1 w-full min-w-0 border-line-strong bg-surface`}
					/>
				</>
			) : (
				<button
					ref={button}
					type="button"
					onClick={() => setTyped(name)}
					className={`${look} block w-full truncate border-transparent hover:bg-hover ${
						!shown && muteUnnamed ? "text-faint" : ""
					}`}
				>
					{shown || unnamed}
				</button>
			)}
		</span>
	);
}
