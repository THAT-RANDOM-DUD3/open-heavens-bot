import { describe, expect, it } from "vitest";
import {
	buildDevotionalMessages,
	buildHymnLyricsMessages,
	formatDevotionalDate,
	getDateInTimeZone,
	toTelegramHtml,
} from "../src/format.js";

const devotional = {
	date: "2026-12-07",
	bible_plan: "Galatians 4-6",
	bible_memory_verse: "Joshua 1:8",
	bible_text: "Matthew 4:1-4",
};
const translation = {
	title: "THE WORD IS FOOD",
	devotional_html: "<p>Message with <i>emphasis</i>.</p>",
	point_text: "Christians who do not make God's word a priority will be spiritually malnourished.",
};
const memoryVerses = [{ verse: 8, text: "This book of the law shall not depart out of thy mouth." }];
const bibleReading = [1, 2, 3, 4].map((verse) => ({
	verse,
	text: `Bible reading verse ${verse}.`,
}));

describe("devotional formatting", () => {
	it("converts source HTML into Telegram-safe HTML", () => {
		expect(
			toTelegramHtml("<p>Faith &amp; <strong>grace</strong><br><i>today</i>&nbsp;only.</p>"),
		).toBe("Faith &amp; <b>grace</b>\n<i>today</i> only.");
	});

	it("escapes unsupported tags and preserves allowed emphasis", () => {
		expect(toTelegramHtml("<p>A &lt; B <span>and</span> <em>C</em></p>")).toBe(
			"A &lt; B and <i>C</i>",
		);
	});

	it("formats the WAT devotional date", () => {
		expect(formatDevotionalDate("2026-12-07")).toBe("MONDAY 7TH DECEMBER, 2026");
		expect(formatDevotionalDate("2026-12-01")).toBe("TUESDAY 1ST DECEMBER, 2026");
	});

	it("derives the local date at midnight WAT", () => {
		expect(getDateInTimeZone(new Date("2026-12-06T23:00:00.000Z"))).toBe("2026-12-07");
	});

	it("builds the requested devotional structure", () => {
		const messages = buildDevotionalMessages({ devotional, translation, memoryVerses, bibleReading });
		const text = messages.join("\n");

		expect(text).toContain("<b>OPEN HEAVENS DAILY DEVOTIONAL</b>");
		expect(text).toContain("<i>DATE: MONDAY 7TH DECEMBER, 2026</i>");
		expect(text).toContain("<b>THEME: THE WORD IS FOOD</b>");
		expect(text).toContain("<b>MEMORISE:</b>");
		expect(text).toContain("<b>BIBLE READING: MATTHEW 4:1-4</b>");
		expect(text).toContain("1 Bible reading verse 1.");
		expect(text).toContain("<b>MESSAGE</b>\n\nMessage with <i>emphasis</i>.");
		expect(text).toContain("<b>KEY POINT:</b>");
		expect(text).toContain("<b>BIBLE IN ONE YEAR:</b>\nGalatians 4-6");
		expect(text).toContain("<b>AUTHOR:</b>\nPASTOR E. A. ADEBOYE");
		expect(text).not.toContain("🌻");
		expect(messages.every((message) => message.length <= 4000)).toBe(true);
	});

	it("splits long Bible readings without dropping verses", () => {
		const longReading = Array.from({ length: 250 }, (_, index) => ({
			verse: index + 1,
			text: "A long Bible verse for message splitting. ".repeat(3),
		}));
		const messages = buildDevotionalMessages({
			devotional,
			translation,
			memoryVerses,
			bibleReading: longReading,
		});

		expect(messages.length).toBeGreaterThan(1);
		expect(messages.every((message) => message.length <= 4000)).toBe(true);
		expect(messages.join("\n")).toContain("250 A long Bible verse");
	});

	it("formats hymn lyrics without a hymn number", () => {
		const messages = buildHymnLyricsMessages({
			title: "ANCIENT WORDS",
			lyrics_html: "<p>Holy words<br><i>Ancient words</i></p>",
		});

		expect(messages).toEqual(["<b>ANCIENT WORDS</b>\n\nHoly words\n<i>Ancient words</i>"]);
		expect(messages[0]).not.toContain("HYMN 3");
	});

	it("omits the key point when the source does not provide one", () => {
		const messages = buildDevotionalMessages({
			devotional,
			translation: { ...translation, point_text: null },
			memoryVerses,
			bibleReading,
		});

		expect(messages.join("\n")).not.toContain("<b>KEY POINT:</b>");
	});
});
