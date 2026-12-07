import { describe, expect, it } from "vitest";
import { parseBibleReference } from "../src/bible-reference.js";

const books = [
	{ id: 1, name: "Genesis", abbreviation: "Gen" },
	{ id: 19, name: "Psalms", abbreviation: "Psa" },
	{ id: 40, name: "Matthew", abbreviation: "Mat" },
	{ id: 43, name: "John", abbreviation: "Jhn" },
	{ id: 60, name: "1 Peter", abbreviation: "1Pe" },
	{ id: 64, name: "3 John", abbreviation: "3Jn" },
];

describe("Bible reference parser", () => {
	it("parses a range containing extra whitespace", () => {
		expect(parseBibleReference("Genesis 41:47- 49", books)).toEqual([
			{
				book: books[0],
				startChapter: 41,
				startVerse: 47,
				endChapter: 41,
				endVerse: 49,
			},
		]);
	});

	it("uses chapter and book context for continuation references", () => {
		expect(parseBibleReference("John 4:7-18, 25-30", books).map((range) => ({
			book: range.book.name,
			startChapter: range.startChapter,
			startVerse: range.startVerse,
			endChapter: range.endChapter,
			endVerse: range.endVerse,
		}))).toEqual([
			{ book: "John", startChapter: 4, startVerse: 7, endChapter: 4, endVerse: 18 },
			{ book: "John", startChapter: 4, startVerse: 25, endChapter: 4, endVerse: 30 },
		]);
	});

	it("supports a continuation that changes chapter", () => {
		expect(parseBibleReference("Matthew 26:15, 27:3-5", books)[1]).toEqual({
			book: books[2],
			startChapter: 27,
			startVerse: 3,
			endChapter: 27,
			endVerse: 5,
		});
	});

	it("supports multiple books and book aliases", () => {
		const ranges = parseBibleReference(
			"Psalm 65:9, 1 Peter 5:8-9, John 10:10",
			books,
		);
		expect(ranges.map((range) => range.book.name)).toEqual(["Psalms", "1 Peter", "John"]);
	});

	it("supports cross-chapter ranges", () => {
		expect(parseBibleReference("Matthew 26:31-27:2", books)[0]).toEqual({
			book: books[2],
			startChapter: 26,
			startVerse: 31,
			endChapter: 27,
			endVerse: 2,
		});
	});

	it("supports single-chapter book shorthand", () => {
		expect(parseBibleReference("3 John 2", books)[0]).toEqual({
			book: books[5],
			startChapter: 1,
			startVerse: 2,
			endChapter: 1,
			endVerse: 2,
		});
	});
});
