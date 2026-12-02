import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Bundle, deleteFlowsheet, renameFlowsheet } from "../bundle";
import { ChevronGlyph, PlusGlyph } from "../glyphs";
import {
	buttonClass,
	fieldClass,
	headerButtonClass,
	textButtonClass,
} from "../styles";
import type { Edit } from "../url/useBundleInUrl";
import { useFlowsheetNames } from "../useFlowsheetNames";

/**
 * The Flowsheet menu in the header: a button with the open Flowsheet's name,
 * which opens its name field and Delete, the list of Flowsheets to switch to,
 * and + New Flowsheet, which opens the New Flowsheet popup. Until the Bundle
 * has a Flowsheet, the menu holds only + New Flowsheet. With `switchOnly`, as
 * on a phone, it only lists the Flowsheets to switch to, and doesn't show
 * while there are none. Escape, or a click outside it, closes the menu.
 */
export function FlowsheetMenu({
	bundle,
	edit,
	current,
	onOpen,
	onNew,
	switchOnly = false,
}: {
	bundle: Bundle;
	edit: Edit;
	/** The index of the open Flowsheet. */
	current: number;
	onOpen: (index: number) => void;
	/** Opens the New Flowsheet popup. */
	onNew: () => void;
	/** Whether the menu only switches Flowsheets, without renaming, deleting, or adding one. */
	switchOnly?: boolean;
}) {
	const { t } = useTranslation();
	const id = useId();
	const { flowsheetName, numberedName } = useFlowsheetNames();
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

	const remove = () => {
		if (window.confirm(t("flowsheets.confirmDelete", { name }))) {
			edit((bundle) => deleteFlowsheet(bundle, current));
			onOpen(Math.max(0, current - 1));
			closeToButton();
		}
	};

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
					className="z-30 mt-2 space-y-3 max-sm:fixed max-sm:inset-x-4 sm:absolute sm:top-full sm:left-0 sm:w-96 rounded-xl border border-line bg-surface p-3 text-sm shadow-popup"
				>
					{!switchOnly && opened && (
						<div className="flex items-end gap-2">
							<div className="min-w-0 flex-1">
								<label
									htmlFor={`${id}-name`}
									className="block text-xs font-semibold text-ink-soft"
								>
									{t("flowsheets.name")}
								</label>
								<input
									id={`${id}-name`}
									value={opened.name}
									onChange={(event) =>
										edit((bundle) =>
											renameFlowsheet(bundle, current, event.target.value),
										)
									}
									placeholder={numberedName(current)}
									className={`${fieldClass()} mt-1 w-full`}
								/>
							</div>
							<button
								type="button"
								onClick={remove}
								className={`${buttonClass} min-h-8.5`}
							>
								{t("flowsheets.delete")}
							</button>
						</div>
					)}
					{flowsheets.length > 0 && (
						<ul
							aria-label={t("flowsheets.list")}
							className={switchOnly ? undefined : "border-t border-line pt-2"}
						>
							{flowsheets.map((flowsheet, index) => (
								// Flowsheets have no ID, and a row keeps no state of its own.
								// biome-ignore lint/suspicious/noArrayIndexKey: see above
								<li key={index}>
									<button
										type="button"
										onClick={() => switchTo(index)}
										aria-current={index === current ? "true" : undefined}
										className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-sm ${
											index === current
												? "bg-accent-soft font-semibold"
												: "hover:bg-hover"
										}`}
									>
										<span className="min-w-0 flex-1 truncate">
											{flowsheetName(bundle, index)}
										</span>
										<span className="text-xs font-normal text-muted">
											{t(`design.${flowsheet.mode}`)}
										</span>
									</button>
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
