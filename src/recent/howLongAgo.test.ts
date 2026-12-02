import { describe, expect, it } from "vitest";
import { createI18n } from "../i18n";
import { howLongAgo } from "./howLongAgo";

const en = createI18n("en");

/** A time on this machine's clock, so the tests pass in any time zone. */
function at(
	month: number,
	day: number,
	hour: number,
	minute = 0,
	second = 0,
	year = 2026,
): number {
	return new Date(year, month - 1, day, hour, minute, second).getTime();
}

describe("how long ago an entry in the Recent Bundles was edited", () => {
	it("is just now under a minute", () => {
		expect(howLongAgo(at(11, 25, 14, 3), at(11, 25, 14, 3, 59), en)).toBe(
			"just now",
		);
	});

	it("counts minutes under an hour", () => {
		expect(howLongAgo(at(11, 25, 14, 3), at(11, 25, 14, 4), en)).toBe(
			"1 minute ago",
		);
		expect(howLongAgo(at(11, 25, 14, 3), at(11, 25, 15, 2, 59), en)).toBe(
			"59 minutes ago",
		);
	});

	it("counts hours under a day", () => {
		expect(howLongAgo(at(11, 25, 14, 3), at(11, 25, 15, 3), en)).toBe(
			"1 hour ago",
		);
		// Since the evening before, but under a day.
		expect(howLongAgo(at(11, 24, 22, 0), at(11, 25, 21, 59), en)).toBe(
			"23 hours ago",
		);
	});

	it("is yesterday a day or more ago, on the day before", () => {
		expect(howLongAgo(at(11, 24, 14, 3), at(11, 25, 14, 3), en)).toBe(
			"yesterday",
		);
		expect(howLongAgo(at(11, 24, 0, 30), at(11, 25, 23, 0), en)).toBe(
			"yesterday",
		);
	});

	it("is the date before yesterday", () => {
		expect(howLongAgo(at(11, 25, 14, 3), at(11, 27, 9, 0), en)).toBe("Nov 25");
		// Under two days, but two days before on the calendar.
		expect(howLongAgo(at(11, 25, 23, 0), at(11, 27, 1, 0), en)).toBe("Nov 25");
	});

	it("gives the year of a date in another year", () => {
		expect(
			howLongAgo(at(11, 25, 14, 3, 0, 2025), at(1, 3, 9, 0, 0, 2026), en),
		).toBe("Nov 25, 2025");
	});

	it("is in Korean for the Korean interface", () => {
		const ko = createI18n("ko");
		const edited = at(11, 25, 14, 3);

		expect(howLongAgo(edited, at(11, 25, 14, 8), ko)).toBe("5분 전");
		expect(howLongAgo(edited, at(11, 25, 17, 3), ko)).toBe("3시간 전");
		expect(howLongAgo(edited, at(11, 26, 15, 0), ko)).toBe("어제");
		expect(howLongAgo(edited, at(11, 27, 9, 0), ko)).toBe("11월 25일");
	});
});
