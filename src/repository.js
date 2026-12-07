import { isVerseInRange, parseBibleReference } from "./bible-reference.js";

export async function getBibleBooks(db) {
	const { results } = await db
		.prepare("SELECT id, name, abbreviation FROM bible_books ORDER BY id")
		.all();
	return results;
}

export async function getVersesForRanges(db, ranges) {
	const verses = [];

	for (const range of ranges) {
		const { results } = await db
			.prepare(
				`SELECT book_id, chapter, verse, text
				 FROM bible_verses
				 WHERE book_id = ? AND chapter BETWEEN ? AND ?
				 ORDER BY chapter, verse`,
			)
			.bind(range.book.id, range.startChapter, range.endChapter)
			.all();
		const selected = results.filter((verse) =>
			isVerseInRange(verse.book_id, verse.chapter, verse.verse, range)
		);

		if (selected.length === 0) {
			throw new Error(`No Bible verses found for ${range.book.name}`);
		}
		verses.push(...selected);
	}

	return verses;
}

export async function getVersesForReference(db, reference, books) {
	const resolvedBooks = books ?? await getBibleBooks(db);
	return getVersesForRanges(db, parseBibleReference(reference, resolvedBooks));
}

export async function getHymn(db, hymnId) {
	if (hymnId === null || hymnId === undefined) {
		return null;
	}

	const hymn = await db
		.prepare("SELECT hymn_id, title, lyrics_html, audio_url FROM hymns WHERE hymn_id = ?")
		.bind(hymnId)
		.first();

	if (!hymn) {
		throw new Error(`Hymn ${hymnId} was not found`);
	}
	return hymn;
}

export async function getDailyContent(db, date) {
	const row = await db
		.prepare(
			`SELECT
				d.id, d.date, d.bible_plan, d.bible_memory_verse, d.bible_text, d.hymn_id,
				t.title, t.devotional_html, t.point_text
			 FROM devotionals d
			 JOIN devotional_translations t ON t.devotional_id = d.id
			 WHERE d.date = ? AND t.language_code = 'en'`,
		)
		.bind(date)
		.first();

	if (!row) {
		throw new Error(`No English devotional found for ${date}`);
	}

	const books = await getBibleBooks(db);
	const memoryVerses = await getVersesForReference(db, row.bible_memory_verse, books);
	const bibleReading = await getVersesForReference(db, row.bible_text, books);
	const hymn = await getHymn(db, row.hymn_id);

	return {
		devotional: {
			id: row.id,
			date: row.date,
			bible_plan: row.bible_plan,
			bible_memory_verse: row.bible_memory_verse,
			bible_text: row.bible_text,
			hymn_id: row.hymn_id,
		},
		translation: {
			title: row.title,
			devotional_html: row.devotional_html,
			point_text: row.point_text,
		},
		memoryVerses,
		bibleReading,
		hymn,
	};
}
