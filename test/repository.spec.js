import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import migration from "../migrations/0001_initial.sql?raw";
import { getDailyContent, getVersesForReference } from "../src/repository.js";

beforeAll(async () => {
	for (const statement of migration.split(";").map((value) => value.trim()).filter(Boolean)) {
		await env.DB.prepare(statement).run();
	}

	const statements = [
		"INSERT INTO bible_books (id, name, abbreviation) VALUES (1, 'Genesis', 'Gen')",
		"INSERT INTO bible_books (id, name, abbreviation) VALUES (19, 'Psalms', 'Psa')",
		"INSERT INTO bible_books (id, name, abbreviation) VALUES (40, 'Matthew', 'Mat')",
		"INSERT INTO bible_verses (book_id, chapter, verse, text) VALUES (19, 65, 9, 'Memory verse text.')",
		"INSERT INTO bible_verses (book_id, chapter, verse, text) VALUES (40, 4, 1, 'First reading verse.')",
		"INSERT INTO bible_verses (book_id, chapter, verse, text) VALUES (40, 4, 2, 'Second reading verse.')",
		"INSERT INTO bible_verses (book_id, chapter, verse, text) VALUES (40, 4, 3, 'Third reading verse.')",
		"INSERT INTO bible_verses (book_id, chapter, verse, text) VALUES (40, 4, 4, 'Fourth reading verse.')",
		"INSERT INTO hymns (hymn_id, title, lyrics_html, audio_url) VALUES (3, 'ANCIENT WORDS', '<p>Holy words</p>', 'https://example.com/hymn.mp3')",
		"INSERT INTO devotionals (id, date, bible_plan, bible_memory_verse, bible_text, hymn_id) VALUES (1437, '2026-12-07', 'Galatians 4-6', 'Psalm 65:9', 'Matthew 4:1-4', 3)",
		"INSERT INTO devotional_translations (devotional_id, language_code, title, devotional_html, point_text) VALUES (1437, 'en', 'THE WORD IS FOOD', '<p>Message</p>', 'Key point')",
	];

	for (const statement of statements) {
		await env.DB.prepare(statement).run();
	}
});

describe("D1 repository", () => {
	it("loads the complete English devotional content", async () => {
		const content = await getDailyContent(env.DB, "2026-12-07");

		expect(content.devotional).toMatchObject({
			date: "2026-12-07",
			bible_memory_verse: "Psalm 65:9",
			bible_text: "Matthew 4:1-4",
			hymn_id: 3,
		});
		expect(content.translation.title).toBe("THE WORD IS FOOD");
		expect(content.memoryVerses).toEqual([
			{ book_id: 19, chapter: 65, verse: 9, text: "Memory verse text." },
		]);
		expect(content.bibleReading.map((verse) => verse.verse)).toEqual([1, 2, 3, 4]);
		expect(content.hymn).toEqual({
			hymn_id: 3,
			title: "ANCIENT WORDS",
			lyrics_html: "<p>Holy words</p>",
			audio_url: "https://example.com/hymn.mp3",
		});
	});

	it("resolves continuation references", async () => {
		const verses = await getVersesForReference(env.DB, "Matthew 4:1-2, 4");
		expect(verses.map((verse) => verse.verse)).toEqual([1, 2, 4]);
	});
});
