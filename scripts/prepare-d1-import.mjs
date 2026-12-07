import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const DEVOTIONALS_PATH = "2026_devotionals.json";
const BIBLE_PATH = "bible_version_1.json";
const HYMN_PATHS = [
	"audience_all_language_all_chunk_1.json",
	"audience_all_language_all_chunk_2.json",
];
const OUTPUT_DIR = "data/generated";
const MAX_SQL_BATCH_CHARS = 50_000;

const HTML_ENTITIES = {
	amp: "&",
	apos: "'",
	gt: ">",
	lt: "<",
	nbsp: " ",
	quot: '"',
};

export function decodeHtmlEntities(value) {
	return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, code) => {
		if (code.startsWith("#")) {
			const isHex = code[1]?.toLowerCase() === "x";
			const number = Number.parseInt(code.slice(isHex ? 2 : 1), isHex ? 16 : 10);
			return Number.isFinite(number) ? String.fromCodePoint(number) : entity;
		}

		return HTML_ENTITIES[code.toLowerCase()] ?? entity;
	});
}

export function htmlToPlainText(value) {
	return decodeHtmlEntities(
		value
			.replace(/<br\s*\/?>/gi, " ")
			.replace(/<\/p>/gi, " ")
			.replace(/<[^>]+>/g, ""),
	)
		.replace(/\u00a0/g, " ")
		.replace(/¶/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

export function parseChapterVerses(html) {
	const markers = [];
	const tagPattern = /<span\b[^>]*>/gi;

	for (const match of html.matchAll(tagPattern)) {
		const tag = match[0];
		const className = tag.match(/class="([^"]*)"/i)?.[1] ?? "";
		const number = tag.match(/data-number="(\d+)"/i)?.[1];
		const sid = tag.match(/data-sid="([^"]+)"/i)?.[1];

		if (className.split(/\s+/).includes("v") && number && sid) {
			const numberEnd = html.indexOf("</span>", match.index + tag.length);
			markers.push({
				index: match.index,
				contentStart: numberEnd === -1 ? match.index + tag.length : numberEnd + 7,
				verse: Number(number),
				sid,
			});
		}
	}

	return markers.map((marker, index) => {
		const next = markers[index + 1];
		const start = marker.contentStart;
		const end = next?.index ?? html.length;
		const text = htmlToPlainText(html.slice(start, end));

		if (!text) {
			throw new Error(`Empty verse text for ${marker.sid}`);
		}

		return { verse: marker.verse, sid: marker.sid, text };
	});
}

export function buildHymnRows(bundles) {
	const hymns = new Map();

	for (const bundle of bundles) {
		for (const item of bundle.items ?? []) {
			if (item.type !== "hymn") {
				continue;
			}

			const row = {
				hymn_id: item.hymn_id,
				title: item.title,
				lyrics_html: item.lyrics,
				audio_url: item.url,
			};

			if (!Number.isInteger(row.hymn_id) || !row.title || !row.lyrics_html || !row.audio_url) {
				throw new Error(`Incomplete hymn record: ${JSON.stringify(item.id)}`);
			}

			const existing = hymns.get(row.hymn_id);
			if (existing && JSON.stringify(existing) !== JSON.stringify(row)) {
				throw new Error(`Conflicting hymn record for ${row.hymn_id}`);
			}

			hymns.set(row.hymn_id, row);
		}
	}

	return [...hymns.values()].sort((a, b) => a.hymn_id - b.hymn_id);
}

export function buildDevotionalRows(data, hymns) {
	if (data.items?.length !== 365) {
		throw new Error(`Expected 365 devotionals, found ${data.items?.length ?? 0}`);
	}

	const hymnIds = new Set(hymns.map((hymn) => hymn.hymn_id));
	const dates = new Set();
	const devotionals = [];
	const translations = [];

	for (const item of data.items) {
		if (dates.has(item.date)) {
			throw new Error(`Duplicate devotional date: ${item.date}`);
		}
		dates.add(item.date);

		if (!hymnIds.has(item.hymn_audio_id)) {
			throw new Error(`Missing hymn ${item.hymn_audio_id} for ${item.date}`);
		}

		const english = item.translations?.filter((translation) => translation.language_code === "en") ?? [];
		if (english.length !== 1) {
			throw new Error(`Expected one English translation for ${item.date}`);
		}

		const translation = english[0];
		devotionals.push({
			id: item.id,
			date: item.date,
			bible_plan: item.bible_plan,
			bible_memory_verse: item.bible_memory_verse,
			bible_text: item.bible_text,
			hymn_id: item.hymn_audio_id,
		});
		translations.push({
			devotional_id: item.id,
			language_code: "en",
			title: translation.title,
			devotional_html: translation.devotional_html,
			point_text: translation.point_text,
		});
	}

	return { devotionals, translations };
}

export function buildBibleRows(bible) {
	const books = bible.data.version_books.map((book) => ({
		id: book.id,
		name: book.name,
		abbreviation: book.abbreviation,
	}));
	const bookIds = new Set(books.map((book) => book.id));
	const verses = [];
	let numberedChapters = 0;

	for (const chapter of bible.data.version_chapters) {
		if (chapter.api_id.endsWith(".intro") || chapter.chapter_number === null) {
			continue;
		}
		if (!bookIds.has(chapter.bible_version_book_id)) {
			throw new Error(`Unknown Bible book ${chapter.bible_version_book_id}`);
		}

		numberedChapters += 1;
		const parsed = parseChapterVerses(chapter.html);
		if (parsed.length !== chapter.verse_count) {
			throw new Error(
				`Verse count mismatch for ${chapter.api_id}: expected ${chapter.verse_count}, parsed ${parsed.length}`,
			);
		}

		for (const verse of parsed) {
			verses.push({
				book_id: chapter.bible_version_book_id,
				chapter: chapter.chapter_number,
				verse: verse.verse,
				text: verse.text,
			});
		}
	}

	if (books.length !== 66 || numberedChapters !== 1189 || verses.length !== 31102) {
		throw new Error(
			`Unexpected Bible totals: books=${books.length}, chapters=${numberedChapters}, verses=${verses.length}`,
		);
	}

	return { books, verses };
}

function sqlValue(value) {
	if (value === null || value === undefined) {
		return "NULL";
	}
	return `'${String(value).replaceAll("'", "''")}'`;
}

function buildInsertStatements(table, columns, rows) {
	const statements = [];
	let batch = [];
	let batchSize = 0;

	const flush = () => {
		if (batch.length === 0) {
			return;
		}
		statements.push(
			`INSERT INTO ${table} (${columns.join(", ")}) VALUES\n${batch.join(",\n")};`,
		);
		batch = [];
		batchSize = 0;
	};

	for (const row of rows) {
		const values = columns.map((column) => sqlValue(row[column])).join(", ");
		const entry = `(${values})`;

		if (batch.length > 0 && batchSize + entry.length > MAX_SQL_BATCH_CHARS) {
			flush();
		}

		batch.push(entry);
		batchSize += entry.length;
	}

	flush();
	return statements.join("\n\n");
}

async function writeTable(filename, table, columns, rows) {
	const sql = buildInsertStatements(table, columns, rows);
	await writeFile(`${OUTPUT_DIR}/${filename}`, `${sql}\n`, "utf8");
}

export async function prepareImport() {
	const [devotionalData, bible, ...hymnBundles] = await Promise.all([
		readFile(DEVOTIONALS_PATH, "utf8").then(JSON.parse),
		readFile(BIBLE_PATH, "utf8").then(JSON.parse),
		...HYMN_PATHS.map((path) => readFile(path, "utf8").then(JSON.parse)),
	]);

	const hymns = buildHymnRows(hymnBundles);
	const { devotionals, translations } = buildDevotionalRows(devotionalData, hymns);
	const { books, verses } = buildBibleRows(bible);

	await mkdir(OUTPUT_DIR, { recursive: true });
	await writeTable(
		"hymns.sql",
		"hymns",
		["hymn_id", "title", "lyrics_html", "audio_url"],
		hymns,
	);
	await writeTable(
		"devotionals.sql",
		"devotionals",
		["id", "date", "bible_plan", "bible_memory_verse", "bible_text", "hymn_id"],
		devotionals,
	);
	await writeTable(
		"devotional-translations.sql",
		"devotional_translations",
		["devotional_id", "language_code", "title", "devotional_html", "point_text"],
		translations,
	);
	await writeTable("bible-books.sql", "bible_books", ["id", "name", "abbreviation"], books);
	await writeTable(
		"bible-verses.sql",
		"bible_verses",
		["book_id", "chapter", "verse", "text"],
		verses,
	);

	const manifest = {
		counts: {
			hymns: hymns.length,
			devotionals: devotionals.length,
			translations: translations.length,
			bible_books: books.length,
			bible_verses: verses.length,
		},
	};
	await writeFile(`${OUTPUT_DIR}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
	return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const manifest = await prepareImport();
	console.log(JSON.stringify(manifest, null, 2));
}
