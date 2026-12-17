import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { LinkGlyph } from "../glyphs";
import { headerButtonClass, headerIconButtonClass } from "../styles";
import { shareInWorker } from "../url/inWorker";
import { shareHref } from "../url/paths";

/** How long, in milliseconds, the note that the link was copied stays. */
const noteTime = 2500;
/** How long, in milliseconds, the note then takes to fade out. */
const fadeTime = 500;

/**
 * The link Copy link copies: a share link to the open Bundle (ADR-0015), or
 * the page's URL where that is shorter, as for a small Bundle, or where the
 * share link can't be made.
 */
async function shortLink(): Promise<string> {
	const page = new URL(location.href);
	if (page.hash === "") return page.href;
	try {
		const fragment = await shareInWorker(page.hash.slice(1));
		const shared = new URL(shareHref(fragment), page).href;
		return shared.length < page.href.length ? shared : page.href;
	} catch (error) {
		console.error(error);
		return page.href;
	}
}

/**
 * Puts `text` on the clipboard. Safari lets a page copy only right at the
 * click, so the clipboard is handed a promise of the text, which may come
 * later. Where it can't take one, the text is written once it is there.
 */
async function writeToClipboard(text: Promise<string>): Promise<void> {
	// `clipboard` is missing on pages served without HTTPS.
	const { clipboard } = navigator;
	if (typeof ClipboardItem === "function") {
		try {
			const blob = text.then((t) => new Blob([t], { type: "text/plain" }));
			await clipboard.write([new ClipboardItem({ "text/plain": blob })]);
			return;
		} catch (error) {
			console.error(error);
		}
	}
	await clipboard.writeText(await text);
}

/**
 * Copy link: copies a link that holds the whole Bundle (ADR-0002), about half
 * as long as the page's URL (ADR-0015), and says so briefly at the bottom of
 * the graph area, or of the window where there is none, as on a phone; the
 * note then fades out. Where the browser doesn't let the page copy, it says to
 * copy from the address bar instead. With `iconOnly`, as on a phone, the
 * button shows only its chain links.
 */
export function CopyLink({
	iconOnly = false,
	graphArea,
}: {
	iconOnly?: boolean;
	/** The graph area, which the note shows over, or null. */
	graphArea: HTMLElement | null;
}) {
	const { t } = useTranslation();
	const [note, setNote] = useState<{ text: string; fading: boolean }>();
	const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
	useEffect(() => () => timers.current.forEach(clearTimeout), []);

	const say = (text: string) => {
		timers.current.forEach(clearTimeout);
		setNote({ text, fading: false });
		timers.current = [
			setTimeout(() => setNote({ text, fading: true }), noteTime),
			setTimeout(() => setNote(undefined), noteTime + fadeTime),
		];
	};

	const copy = async () => {
		try {
			await writeToClipboard(shortLink());
			say(t("app.linkCopied"));
		} catch (error) {
			console.error(error);
			say(t("app.copyFailed"));
		}
	};

	// Always there, so screen readers read out each note put into it.
	const status = (
		<div
			role="status"
			className={`pointer-events-none inset-x-0 bottom-6 z-50 flex justify-center px-4 ${
				graphArea ? "absolute" : "fixed"
			}`}
		>
			{note && (
				<p
					className={`rounded-lg bg-ink px-4 py-2 text-sm text-on-accent shadow-popup ${
						note.fading
							? "opacity-0 transition-opacity motion-reduce:transition-none"
							: ""
					}`}
					style={{ transitionDuration: `${fadeTime}ms` }}
				>
					{note.text}
				</p>
			)}
		</div>
	);

	return (
		<>
			<button
				type="button"
				onClick={copy}
				aria-label={iconOnly ? t("app.copyLink") : undefined}
				title={iconOnly ? t("app.copyLink") : undefined}
				className={iconOnly ? headerIconButtonClass : headerButtonClass}
			>
				<LinkGlyph />
				{!iconOnly && t("app.copyLink")}
			</button>
			{graphArea ? createPortal(status, graphArea) : status}
		</>
	);
}
