import { type ReactNode, useId, useRef, useState } from "react";
import type { Bundle, ItemOrTag } from "../bundle";
import { CloseGlyph, PlusGlyph } from "../glyphs";
import { IconTile } from "../IconTile";
import { useItemText } from "../useItemText";

/**
 * The Tags an Item is in, or the Items in a Tag, as a row of chips after its
 * label: each opens what it names, and its × takes the Item out of the Tag.
 * The + at the end opens the list to choose another from, under the chips.
 */
export function ChipRow<Of extends ItemOrTag>({
	label,
	chips,
	bundle,
	onOpen,
	removeLabel,
	onRemove,
	addLabel,
	panel,
}: {
	label: string;
	chips: Of[];
	bundle: Bundle;
	onOpen: (of: Of) => void;
	/** What the × of the chip named `name` does. */
	removeLabel: (name: string) => string;
	onRemove: (of: Of) => void;
	/** What + does. */
	addLabel: string;
	/** Draws the list to choose from, with `id`, until it calls `onClose`. */
	panel: (props: { id: string; onClose: () => void }) => ReactNode;
}) {
	const id = useId();
	const { nameOf, nameAndIdOf, iconOf } = useItemText(
		bundle.items,
		bundle.tags,
	);
	const addRef = useRef<HTMLButtonElement>(null);
	const [choosing, setChoosing] = useState(false);

	return (
		<div className="flex gap-3">
			<h3 id={`${id}-label`} className="py-1 text-sm font-medium">
				{label}
			</h3>
			<div className="min-w-0 flex-1 space-y-2">
				<ul
					aria-labelledby={`${id}-label`}
					className="flex flex-wrap items-center gap-1.5"
				>
					{chips.map((of) => {
						const remove = removeLabel(nameOf(of));
						return (
							<li
								key={"tag" in of ? of.tag : of.item}
								className="flex max-w-full items-center rounded-md border border-line bg-canvas text-sm"
							>
								<button
									type="button"
									onClick={() => onOpen(of)}
									title={nameAndIdOf(of)}
									className="flex min-w-0 items-center gap-1.5 rounded-l-md py-0.5 pr-1.5 pl-0.5 hover:bg-hover"
								>
									<IconTile icon={iconOf(of)} size={24} />
									<span className="truncate">{nameOf(of)}</span>
								</button>
								<button
									type="button"
									onClick={() => onRemove(of)}
									aria-label={remove}
									title={remove}
									className="flex size-7 shrink-0 items-center justify-center rounded-r-md text-muted hover:bg-danger-soft hover:text-danger"
								>
									<CloseGlyph />
								</button>
							</li>
						);
					})}
					<li>
						<button
							ref={addRef}
							type="button"
							onClick={() => setChoosing(!choosing)}
							aria-label={addLabel}
							title={addLabel}
							aria-expanded={choosing}
							aria-controls={choosing ? `${id}-panel` : undefined}
							className="flex size-7 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-soft hover:bg-hover"
						>
							<PlusGlyph />
						</button>
					</li>
				</ul>
				{choosing &&
					panel({
						id: `${id}-panel`,
						onClose: () => {
							setChoosing(false);
							addRef.current?.focus();
						},
					})}
			</div>
		</div>
	);
}
