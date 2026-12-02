import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Bundle } from "../bundle";
import { ChevronGlyph, CloseGlyph, PlusGlyph } from "../glyphs";
import { headerButtonClass, textButtonClass } from "../styles";
import { useFlowsheetNames } from "../useFlowsheetNames";

/**
 * The Flowsheet menu in the header: a button with the open Flowsheet's name,
 * which opens the list of Flowsheets, to switch to one or delete one with its
 * ×, and + New Flowsheet, which opens the New Flowsheet popup. A Bundle's last
 * Flowsheet has no ×. Until the Bundle has a Flowsheet, the menu holds only
 * + New Flowsheet. With `switchOnly`, as on a phone, it only lists the
 * Flowsheets to switch to, and doesn't show while there are none. Escape, or a
 * click outside it, closes the menu.
 */
export function FlowsheetMenu({
	bundle,
	current,
	onOpen,
	onDelete,
	onNew,
	switchOnly = false,
}: {
	bundle: Bundle;
	/** The index of the open Flowsheet. */
	current: number;
	onOpen: (index: number) => void;
	/** Deletes the Flowsheet at `index`, at once. */
	onDelete: (index: number) => void;
	/** Opens the New Flowsheet popup. */
	onNew: () => void;
	/** Whether the menu only switches Flowsheets, without deleting or adding one. */
	switchOnly?: boolean;
}) {
	const { t } = useTranslation();
	const id = useId();
	const { flowsheetName } = useFlowsheetNames();
	const { flowsheets } = bundle;
	const opened = flowsheets[current];
	const name = opened ? flowsheetName(bundle, current) : t("flowsheets.list");
	const [open, setOpen] = useState(false);
	const menu = useRef<HTMLDivElement>(null);
	const button = useRef<HTMLButtonElement>(null);

	/** Closes the menu and puts the focus back on its button. */
	const closeToButton = () => {
		setOpen(false);
		button.current?.focus();
	};

	// While the menu is open, Escape closes it, and so does a click or tap
	// outside it, or tabbing out of it. A click on its own background doesn't.
	useEffect(() => {
		if (!open) return;
		const outside = (target: EventTarget | null) =>
			target instanceof Node && !menu.current?.contains(target);
		const onPointerDown = (event: PointerEvent) => {
			if (outside(event.target)) setOpen(false);
		};
		const onFocusOut = (event: FocusEvent) => {
			if (outside(event.relatedTarget)) setOpen(false);
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			setOpen(false);
			button.current?.focus();
		};
		const within = menu.current;
		document.addEventListener("pointerdown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		within?.addEventListener("focusout", onFocusOut);
		return () => {
			document.removeEventListener("pointerdown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
			within?.removeEventListener("focusout", onFocusOut);
		};
	}, [open]);

	const switchTo = (index: number) => {
		// Opening the open Flowsheet again would clear its half-filled forms.
		if (index !== current) onOpen(index);
		closeToButton();
	};

	const add = () => {
		setOpen(false);
		onNew();
	};

	/**
	 * Deletes the Flowsheet at `index`. The menu stays open, where its row goes,
	 * and the focus moves to the menu's button, as the × goes with the row.
	 */
	const deleteAt = (index: number) => {
		onDelete(index);
		button.current?.focus();
	};
	/** Whether a Flowsheet can be deleted: not the Bundle's last one. */
	const deletable = flowsheets.length > 1;
	const names = flowsheets.map((_, index) => flowsheetName(bundle, index));

	if (switchOnly && flowsheets.length === 0) return null;

	return (
		// It shrinks to fit a narrow header, cutting the name short.
		<div ref={menu} className="relative min-w-0">
			<button
				ref={button}
				type="button"
				onClick={() => setOpen(!open)}
				aria-expanded={open}
				aria-controls={`${id}-menu`}
				aria-label={opened ? t("flowsheets.menuOf", { name }) : name}
				className={`${headerButtonClass} max-w-full font-semibold`}
			>
				<span className="max-w-56 min-w-0 truncate">{name}</span>
				<ChevronGlyph />
			</button>
			{open && (
				<div
					id={`${id}-menu`}
					className="z-30 mt-2 space-y-3 max-sm:fixed max-sm:inset-x-4 sm:absolute sm:top-full sm:left-0 sm:w-[300px] rounded-xl border border-line bg-surface p-3 text-sm shadow-popup"
				>
					{flowsheets.length > 0 && (
						<ul aria-label={t("flowsheets.list")}>
							{flowsheets.map((flowsheet, index) => (
								// Flowsheets have no ID, and a row keeps no state of its own.
								<li
									// biome-ignore lint/suspicious/noArrayIndexKey: see above
									key={index}
									className={`group flex items-center rounded-lg ${
										index === current ? "bg-accent-soft" : "hover:bg-hover"
									}`}
								>
									<button
										type="button"
										onClick={() => switchTo(index)}
										aria-current={index === current ? "true" : undefined}
										className={`flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm ${
											index === current ? "font-semibold" : ""
										}`}
									>
										<span className="min-w-0 flex-1 truncate">
											{names[index]}
										</span>
										<span className="text-xs font-normal text-muted">
											{t(`design.${flowsheet.mode}`)}
										</span>
									</button>
									{!switchOnly && deletable && (
										// Shows while the row is hovered, or while the × has the focus;
										// always on a touch screen, which can't hover.
										<button
											type="button"
											onClick={(event) => {
												// The next row's × takes this one's place, so the second
												// click of a double-click would delete that one too.
												if (event.detail > 1) return;
												deleteAt(index);
											}}
											aria-label={t("flowsheets.deleteOf", {
												name: names[index],
											})}
											title={t("flowsheets.deleteOf", { name: names[index] })}
											className="mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-danger opacity-0 hover:bg-danger-soft focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
										>
											<CloseGlyph />
										</button>
									)}
								</li>
							))}
						</ul>
					)}
					{!switchOnly && (
						<div
							className={
								flowsheets.length > 0 ? "border-t border-line pt-2" : undefined
							}
						>
							<button type="button" onClick={add} className={textButtonClass}>
								<PlusGlyph />
								{t("flowsheets.add")}
							</button>
						</div>
					)}
				</div>
			)}
		</div>
	);
}
