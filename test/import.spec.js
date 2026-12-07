import { describe, expect, it } from "vitest";
import {
	buildHymnRows,
	decodeHtmlEntities,
	htmlToPlainText,
	parseChapterVerses,
} from "../scripts/prepare-d1-import.mjs";

describe("D1 import preparation", () => {
	it("decodes common HTML entities", () => {
		expect(decodeHtmlEntities("Faith&nbsp;&amp;&nbsp;grace &#39;today&#x21;")).toBe(
			"Faith & grace 'today!",
		);
	});

	it("converts chapter HTML into plain verse rows", () => {
		const html = [
			'<p class="p">',
			'<span data-number="1" data-sid="GEN 1:1" class="v">1</span>In the <span class="add">beginning</span> God created.',
			'<span data-number="2" data-sid="GEN 1:2" class="v">2</span>And the earth was&nbsp;without form.',
			"</p>",
		].join("");

		expect(parseChapterVerses(html)).toEqual([
			{ verse: 1, sid: "GEN 1:1", text: "In the beginning God created." },
			{ verse: 2, sid: "GEN 1:2", text: "And the earth was without form." },
		]);
	});

	it("removes paragraph markers and collapses whitespace", () => {
		expect(htmlToPlainText("<p>¶ First line<br><br>Second&nbsp; line.</p>")).toBe(
			"First line Second line.",
		);
	});

	it("extracts unique hymn rows and ignores other content types", () => {
		const hymn = {
			type: "hymn",
			hymn_id: 3,
			title: "ANCIENT WORDS",
			lyrics: "<p>Holy words</p>",
			url: "https://example.com/ancient-words.mp3",
		};

		const rows = buildHymnRows([
			{ items: [hymn, { type: "devotional", id: 1 }] },
			{ items: [hymn] },
		]);

		expect(rows).toEqual([
			{
				hymn_id: 3,
				title: "ANCIENT WORDS",
				lyrics_html: "<p>Holy words</p>",
				audio_url: "https://example.com/ancient-words.mp3",
			},
		]);
	});
});
