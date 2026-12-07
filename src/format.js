const MAX_MESSAGE_LENGTH = 4000;
const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const MONTHS = [
	"JANUARY",
	"FEBRUARY",
	"MARCH",
	"APRIL",
	"MAY",
	"JUNE",
	"JULY",
	"AUGUST",
	"SEPTEMBER",
	"OCTOBER",
	"NOVEMBER",
	"DECEMBER",
];
const ENTITIES = {
	amp: "&",
	apos: "'",
	gt: ">",
	lt: "<",
	nbsp: " ",
	quot: '"',
};
const ALLOWED_TAGS = {
	b: "b",
	del: "s",
	em: "i",
	i: "i",
	s: "s",
	strike: "s",
	strong: "b",
	u: "u",
};

export function escapeTelegramText(value) {
	return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function decodeEntities(value) {
	return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, code) => {
		if (code.startsWith("#")) {
			const isHex = code[1]?.toLowerCase() === "x";
			const number = Number.parseInt(code.slice(isHex ? 2 : 1), isHex ? 16 : 10);
			return Number.isFinite(number) ? String.fromCodePoint(number) : entity;
		}

		return ENTITIES[code.toLowerCase()] ?? entity;
	});
}

export function toTelegramHtml(html) {
	const tokens = String(html).match(/<[^>]*>|[^<]+/g) ?? [];
	let output = "";

	for (const token of tokens) {
		if (token.startsWith("<")) {
			const tag = token.match(/^<\s*(\/)?\s*([a-z0-9]+)[^>]*>$/i);
			if (!tag) {
				continue;
			}

			const closing = Boolean(tag[1]);
			const name = tag[2].toLowerCase();

			if (name === "br") {
				output += "\n";
				continue;
			}

			if (name === "p" || name === "li") {
				if (!closing && output && !output.endsWith("\n\n")) {
					output += "\n\n";
				}
				continue;
			}

			const allowed = ALLOWED_TAGS[name];
			if (allowed) {
				output += closing ? `</${allowed}>` : `<${allowed}>`;
			}
			continue;
		}

		output += escapeTelegramText(decodeEntities(token));
	}

	return output
		.replace(/\r/g, "")
		.replace(/[ \t]+/g, " ")
		.replace(/ *\n */g, "\n")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

export function formatDevotionalDate(dateString) {
	const [year, month, day] = dateString.split("-").map(Number);
	const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
	const suffix =
		day % 100 >= 11 && day % 100 <= 13
			? "TH"
			: { 1: "ST", 2: "ND", 3: "RD" }[day % 10] ?? "TH";

	return `${WEEKDAYS[weekday]} ${day}${suffix} ${MONTHS[month - 1]}, ${year}`;
}

export function getDateInTimeZone(date, timeZone = "Africa/Lagos") {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date);
	const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
	return `${values.year}-${values.month}-${values.day}`;
}

function splitOversizedBlock(block, maxLength) {
	const parts = block.split(/\n{2,}/);
	const chunks = [];
	let current = "";

	for (const part of parts) {
		if (part.length > maxLength) {
			throw new Error("A single formatted content block exceeds Telegram's message limit");
		}

		const next = current ? `${current}\n\n${part}` : part;
		if (next.length > maxLength) {
			chunks.push(current);
			current = part;
		} else {
			current = next;
		}
	}

	if (current) {
		chunks.push(current);
	}
	return chunks;
}

export function packBlocks(blocks, maxLength = MAX_MESSAGE_LENGTH) {
	const messages = [];
	let current = "";

	for (const rawBlock of blocks.filter(Boolean)) {
		const blockParts = rawBlock.length > maxLength ? splitOversizedBlock(rawBlock, maxLength) : [rawBlock];

		for (const block of blockParts) {
			const next = current ? `${current}\n\n${block}` : block;
			if (next.length > maxLength && current) {
				messages.push(current);
				current = block;
			} else {
				current = next;
			}
		}
	}

	if (current) {
		messages.push(current);
	}
	return messages;
}

export function buildDevotionalMessages({ devotional, translation, memoryVerses, bibleReading }) {
	const memoryText = memoryVerses.map((verse) => verse.text).join(" ");
	const blocks = [
		`<b>OPEN HEAVENS DAILY DEVOTIONAL</b>\n\n<i>DATE: ${formatDevotionalDate(devotional.date)}</i>`,
		`<b>THEME: ${escapeTelegramText(translation.title)}</b>`,
		`<b>MEMORISE:</b>\n${escapeTelegramText(memoryText)}\n${escapeTelegramText(devotional.bible_memory_verse)}`,
		`<b>BIBLE READING: ${escapeTelegramText(devotional.bible_text.toUpperCase())}</b>`,
		...bibleReading.map((verse) => `${verse.verse} ${escapeTelegramText(verse.text)}`),
		`<b>MESSAGE</b>\n\n${toTelegramHtml(translation.devotional_html)}`,
		translation.point_text ? `<b>KEY POINT:</b>\n${escapeTelegramText(translation.point_text)}` : null,
		`<b>BIBLE IN ONE YEAR:</b>\n${escapeTelegramText(devotional.bible_plan)}`,
		"<b>AUTHOR:</b>\nPASTOR E. A. ADEBOYE",
	];

	return packBlocks(blocks);
}

export function buildHymnLyricsMessages(hymn) {
	return packBlocks([
		`<b>${escapeTelegramText(hymn.title)}</b>`,
		toTelegramHtml(hymn.lyrics_html),
	]);
}
