import { InputFile } from "grammy";
import { describe, expect, it, vi } from "vitest";
import { buildDevotionalMessages } from "../src/format.js";
import { sendDailyContent } from "../src/telegram.js";

const chatId = "-100123";
const messageThreadId = 42;
const firstVerse = "Holy words ".repeat(200).trim();
const secondVerse = "Words of life ".repeat(200).trim();

const content = {
	devotional: {
		date: "2026-12-07",
		bible_plan: "Galatians 4-6",
		bible_memory_verse: "Joshua 1:8",
		bible_text: "Matthew 4:1-4",
		hymn_id: 3,
	},
	translation: {
		title: "THE WORD IS FOOD",
		devotional_html: `<p>${"First paragraph. ".repeat(150)}</p><p>${"Second paragraph. ".repeat(150)}</p>`,
		point_text: "Key point",
	},
	memoryVerses: [{ verse: 8, text: "Memory text" }],
	bibleReading: [{ verse: 1, text: "Reading text" }],
	hymn: {
		hymn_id: 3,
		title: "ANCIENT WORDS",
		lyrics_html: `<p>${firstVerse}</p><p>${secondVerse}</p>`,
		audio_url: "https://example.com/Ancient_Words.mp3",
	},
};

describe("Telegram delivery", () => {
	it("sends every devotional part, hymn, and lyrics reply to the same topic", async () => {
		const audioMessageId = 91;
		const sendMessage = vi.fn().mockResolvedValue({});
		const sendAudio = vi.fn().mockResolvedValue({ message_id: audioMessageId });
		const fetchImpl = vi.fn().mockResolvedValue(
			new Response(new Uint8Array([1, 2, 3]), {
				status: 200,
				headers: { "content-type": "audio/mpeg" },
			}),
		);
		const bot = { api: { sendMessage, sendAudio } };
		const devotionalMessages = buildDevotionalMessages(content);
		expect(devotionalMessages.length).toBeGreaterThan(1);

		await sendDailyContent({
			bot,
			chatId,
			messageThreadId,
			content,
			fetchImpl,
		});

		expect(fetchImpl).toHaveBeenCalledWith(
			"https://example.com/Ancient_Words.mp3",
			expect.objectContaining({ method: "GET" }),
		);
		expect(sendAudio).toHaveBeenCalledWith(
			chatId,
			expect.any(InputFile),
			{ title: "ANCIENT WORDS", message_thread_id: messageThreadId },
		);

		const textOptions = { parse_mode: "HTML", message_thread_id: messageThreadId };
		const replyOptions = { ...textOptions, reply_parameters: { message_id: audioMessageId } };
		expect(sendMessage.mock.calls).toEqual([
			...devotionalMessages.map((message) => [chatId, message, textOptions]),
			[chatId, `<b>ANCIENT WORDS</b>\n\n${firstVerse}`, replyOptions],
			[chatId, secondVerse, replyOptions],
		]);

		const audioOrder = sendAudio.mock.invocationCallOrder[0];
		const messageOrder = sendMessage.mock.invocationCallOrder;
		expect(messageOrder[devotionalMessages.length - 1]).toBeLessThan(audioOrder);
		expect(audioOrder).toBeLessThan(messageOrder[devotionalMessages.length]);
	});

	it("fails clearly when the audio request is unsuccessful", async () => {
		const bot = {
			api: {
				sendMessage: vi.fn().mockResolvedValue({}),
				sendAudio: vi.fn(),
			},
		};
		const fetchImpl = vi.fn().mockResolvedValue(new Response("missing", { status: 404 }));

		await expect(sendDailyContent({
			bot,
			chatId,
			messageThreadId,
			content,
			fetchImpl,
		})).rejects.toThrow("Hymn audio request failed with status 404");

		expect(bot.api.sendAudio).not.toHaveBeenCalled();
	});
});
