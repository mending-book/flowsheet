import { type ReactNode, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { iconButtonClass } from "./styles";

/**
 * A popup over the workspace, with a title and a × that closes it. Escape and
 * a click beside it close it too. While it is open, the rest of the page
 * can't be used; it opens as soon as it is drawn, and goes when it isn't.
 */
export function Popup({
	title,
	actions,
	onClose,
	children,
}: {
	title: string;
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
			className="m-auto max-h-[calc(100dvh-3rem)] w-xl max-w-[calc(100vw-2rem)] rounded-xl bg-surface p-0 text-ink shadow-popup backdrop:bg-ink/40"
		>
			<div className="space-y-4 p-5">
				<div className="flex items-center gap-2">
					<h2 id={titleId} className="flex-1 text-lg font-semibold">
						{title}
					</h2>
					{actions}
					<button
						type="button"
						onClick={onClose}
						aria-label={t("app.close")}
						className={iconButtonClass}
					>
						<svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
							<path
								d="M3.5 3.5l9 9M12.5 3.5l-9 9"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.6"
								strokeLinecap="round"
							/>
						</svg>
					</button>
				</div>
				{children}
			</div>
		</dialog>
	);
}
