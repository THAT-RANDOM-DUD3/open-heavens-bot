const EXTRA_BOOK_ALIASES = new Map([
	["psalm", "Psalms"],
	["song of songs", "Song of Solomon"],
	["revelation of john", "Revelation"],
]);

const SINGLE_CHAPTER_BOOKS = new Set([
	"obadiah",
	"philemon",
	"2 john",
	"3 john",
	"jude",
]);

export function normalizeBookName(value) {
	return value
		.toLowerCase()
		.replaceAll(".", "")
		.replace(/\s+/g, " ")
		.trim();
}

function buildBookAliases(books) {
	const aliases = [];

	for (const book of books) {
		aliases.push([normalizeBookName(book.name), book]);
		aliases.push([normalizeBookName(book.abbreviation), book]);
	}

	for (const [alias, canonicalName] of EXTRA_BOOK_ALIASES) {
		const book = books.find((candidate) => normalizeBookName(candidate.name) === normalizeBookName(canonicalName));
		if (book) {
			aliases.push([alias, book]);
		}
	}

	return aliases.sort(([left], [right]) => right.length - left.length);
}

function escapeRegex(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseSegmentBody(body, book, currentChapter) {
	const value = body.replace(/\s+/g, " ").replace(/[–—]/g, "-").trim();
	let match = value.match(/^(\d+):(\d+)\s*-\s*(\d+):(\d+)$/);
	if (match) {
		return {
			book,
			startChapter: Number(match[1]),
			startVerse: Number(match[2]),
			endChapter: Number(match[3]),
			endVerse: Number(match[4]),
		};
	}

	match = value.match(/^(\d+):(\d+)\s*-\s*(\d+)$/);
	if (match) {
		return {
			book,
			startChapter: Number(match[1]),
			startVerse: Number(match[2]),
			endChapter: Number(match[1]),
			endVerse: Number(match[3]),
		};
	}

	match = value.match(/^(\d+):(\d+)$/);
	if (match) {
		return {
			book,
			startChapter: Number(match[1]),
			startVerse: Number(match[2]),
			endChapter: Number(match[1]),
			endVerse: Number(match[2]),
		};
	}

	match = value.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
	if (match && (currentChapter !== null || SINGLE_CHAPTER_BOOKS.has(normalizeBookName(book.name)))) {
		const chapter = currentChapter ?? 1;
		return {
			book,
			startChapter: chapter,
			startVerse: Number(match[1]),
			endChapter: chapter,
			endVerse: Number(match[2] ?? match[1]),
		};
	}

	throw new Error(`Unsupported scripture reference segment: ${body}`);
}

export function parseBibleReference(reference, books) {
	const aliases = buildBookAliases(books);
	const segments = reference.replace(/[–—]/g, "-").split(/\s*,\s*/).filter(Boolean);
	const ranges = [];
	let currentBook = null;
	let currentChapter = null;

	for (const rawSegment of segments) {
		const normalized = normalizeBookName(rawSegment);
		const alias = aliases.find(([name]) => new RegExp(`^${escapeRegex(name)}\\s+`).test(normalized));
		const segment = alias
			? normalized.slice(alias[0].length).trim()
			: normalized;

		if (alias) {
			currentBook = alias[1];
			currentChapter = null;
		}

		if (!currentBook) {
			throw new Error(`Scripture reference has no book: ${rawSegment}`);
		}

		const range = parseSegmentBody(segment, currentBook, currentChapter);
		ranges.push(range);
		currentChapter = range.endChapter;
	}

	return ranges;
}

export function isVerseInRange(bookId, chapter, verse, range) {
	if (bookId !== range.book.id) {
		return false;
	}

	const afterStart =
		chapter > range.startChapter ||
		(chapter === range.startChapter && verse >= range.startVerse);
	const beforeEnd =
		chapter < range.endChapter ||
		(chapter === range.endChapter && verse <= range.endVerse);
	return afterStart && beforeEnd;
}
