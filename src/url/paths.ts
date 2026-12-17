// The app's two kinds of address (ADR-0015): the page's, whose `#` fragment
// holds the open Bundle, and a share link's, which Copy link writes, under
// `share/`. Every share link has that path, forever (ADR-0004).

const base = import.meta.env.BASE_URL;
const share = `${base}share/`;

/** The page's address with the Bundle in the URL fragment `fragment`, or the bare address when there is none. */
export function addressHref(fragment: string): string {
	return fragment === "" ? base : `${base}#${fragment}`;
}

/** A share link's address with the share link's fragment `fragment`. */
export function shareHref(fragment: string): string {
	return `${share}#${fragment}`;
}

/** Whether `pathname` is a share link's, with or without its last `/`. */
export function isSharePath(pathname: string): boolean {
	return [share, share.slice(0, -1), `${share}index.html`].includes(pathname);
}
