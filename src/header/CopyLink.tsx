import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LinkGlyph } from "../glyphs";
import { headerButtonClass } from "../styles";

/** How long, in milliseconds, the note that the link was copied stays. */
const noteTime = 2500;

/**
 * Copy link: copies the page's URL, which holds the whole Bundle (ADR-0002),
 * and says so briefly at the bottom of the window. Where the browser doesn't
 * let the page copy, it says to copy from the address bar instead. With
 * `iconOnly`, as on a phone, the button shows only its chain links.
 */
export function CopyLink({ iconOnly = false }: { iconOnly?: boolean }) {
	const { t } = useTranslation();
	const [note, setNote] = useState("");
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const say = (text: string) => {
		setNote(text);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setNote(""), noteTime);
	};

	const copy = async () => {
		try {
			// `clipboard` is missing on pages served without HTTPS.
			await navigator.clipboard.writeText(location.href);
			say(t("app.linkCopied"));
		} catch (error) {
			console.error(error);
			say(t("app.copyFailed"));
		}
	};

	return (
		<>
			<button
				type="button"
				onClick={copy}
				aria-label={iconOnly ? t("app.copyLink") : undefined}
				title={iconOnly ? t("app.copyLink") : undefined}
				className={
					iconOnly
						? `${headerButtonClass} w-10 shrink-0 justify-center px-0`
						: headerButtonClass
				}
			>
				<LinkGlyph />
				{!iconOnly && t("app.copyLink")}
			</button>
			{/* Always there, so screen readers read out each note put into it. */}
			<div
				role="status"
				className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
			>
				{note && (
					<p className="rounded-lg bg-ink px-4 py-2 text-sm text-on-accent shadow-popup">
						{note}
					</p>
				)}
			</div>
		</>
	);
}
