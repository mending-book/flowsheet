import type { i18n } from "i18next";

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

/**
 * How long before `now` `time` was, both in milliseconds since 1970, as the
 * player reads it: "just now", "5 minutes ago", "3 hours ago", "yesterday", or
 * the date, such as "Nov 25", with the year when it isn't `now`'s.
 */
export function howLongAgo(time: number, now: number, i18n: i18n): string {
	const ago = now - time;
	if (ago < minute) return i18n.t("recent.justNow");
	// "auto" says "yesterday" rather than "1 day ago".
	const relative = new Intl.RelativeTimeFormat(i18n.language, {
		numeric: "auto",
	});
	if (ago < hour) return relative.format(-Math.floor(ago / minute), "minute");
	if (ago < day) return relative.format(-Math.floor(ago / hour), "hour");

	const date = new Date(time);
	const yesterday = new Date(now);
	yesterday.setDate(yesterday.getDate() - 1);
	if (date.toDateString() === yesterday.toDateString()) {
		return relative.format(-1, "day");
	}
	const thisYear = date.getFullYear() === new Date(now).getFullYear();
	return new Intl.DateTimeFormat(i18n.language, {
		...(thisYear ? {} : { year: "numeric" }),
		month: "short",
		day: "numeric",
	}).format(date);
}
