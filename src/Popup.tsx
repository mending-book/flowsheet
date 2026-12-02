import { type ReactNode, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CloseGlyph } from "./glyphs";
import { iconButtonClass } from "./styles";

/**
 * A popup over the workspace, with a title and a × that closes it. Escape and
 * a click beside it close it too. While it is open, the rest of the page
 * can't be used; it opens as soon as it is drawn, and goes when it isn't.
 */
export function Popup({
	title,
	icon,
	subtitle,
	actions,
	onClose,
	children,
}: {
	title: string;
	/** An icon before the title, such as an Item's. */
	icon?: ReactNode;
	/** A line under the title, such as an Item's ID. */
	subtitle?: ReactNode;
	/** Buttons beside the title, such as "+ New Bundle". */
	actions?: ReactNode;
	onClose: () => void;
	children: ReactNode;
}) {
	const { t } = useTranslation();
	const titleId = useId();
	const dialog = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		// React runs this twice in development; a popup already open stays as it is.
		if (dialog.current && !dialog.current.open) dialog.current.showModal();
	}, []);

	return (
		// Escape closes the dialog by itself, so the click has no key to go with it.
		// biome-ignore lint/a11y/useKeyWithClickEvents: see above
		<dialog
			ref={dialog}
			aria-labelledby={titleId}
			onClose={onClose}
			// A click beside the popup lands on the dialog itself, outside its content.
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			// 580 pixels wide, or narrower to fit the window.
			className="m-auto max-h-[calc(100dvh-3rem)] w-[580px] max-w-[calc(100vw-2rem)] rounded-[10px] bg-surface p-0 text-base text-ink shadow-popup backdrop:bg-backdrop"
		>
			<div className="space-y-4 p-5">
				<div className="flex items-center gap-3">
					{icon}
					<div className="min-w-0 flex-1">
						<h2 id={titleId} className="text-lg font-semibold">
							{title}
						</h2>
						{subtitle}
					</div>
					{actions}
					<button
						type="button"
						onClick={onClose}
						aria-label={t("app.close")}
						className={iconButtonClass}
					>
						<CloseGlyph />
					</button>
				</div>
				{children}
			</div>
		</dialog>
	);
}
