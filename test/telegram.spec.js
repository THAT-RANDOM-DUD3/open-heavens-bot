import { InputFile } from "grammy";
import { describe, expect, it, vi } from "vitest";
import { buildDevotionalMessages } from "../src/format.js";
import { sendDailyContent } from "../src/telegram.js";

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
		devotional_html: "<p>Message</p>",
		point_text: "Key point",
	},
	memoryVerses: [{ verse: 8, text: "Memory text" }],
	bibleReading: [{ verse: 1, text: "Reading text" }],
	hymn: {
		hymn_id: 3,
		title: "ANCIENT WORDS",
		lyrics_html: "<p>Holy words</p>",
		audio_url: "https://example.com/Ancient_Words.mp3",
	},
};

describe("Telegram delivery", () => {
	it("sends the devotional, audio, then lyrics as a reply", async () => {
		const firstMessageId = 91;
		const sendMessage = vi.fn().mockResolvedValue({});
		const sendAudio = vi.fn().mockResolvedValue({ message_id: firstMessageId });
		const fetchImpl = vi.fn().mockResolvedValue(
			new Response(new Uint8Array([1, 2, 3]), {
				status: 200,
				headers: { "content-type": "audio/mpeg" },
			}),
		);
		const bot = { api: { sendMessage, sendAudio } };
		const mainMessageCount = buildDevotionalMessages(content).length;

		await sendDailyContent({
			bot,
			chatId: "-100123",
			content,
			fetchImpl,
		});

		expect(fetchImpl).toHaveBeenCalledWith(
			"https://example.com/Ancient_Words.mp3",
			expect.objectContaining({ method: "GET" }),
		);
		expect(sendAudio).toHaveBeenCalledWith(
			"-100123",
			expect.any(InputFile),
			{ title: "ANCIENT WORDS" },
		);
		expect(sendMessage).toHaveBeenCalledTimes(mainMessageCount + 1);

		for (const call of sendMessage.mock.calls.slice(0, mainMessageCount)) {
			expect(call[2]).toEqual({ parse_mode: "HTML" });
		}

		expect(sendMessage.mock.calls.at(-1)).toEqual([
			"-100123",
			"<b>ANCIENT WORDS</b>\n\nHoly words",
			{
				parse_mode: "HTML",
				reply_parameters: { message_id: firstMessageId },
			},
		]);
		expect(sendAudio.mock.invocationCallOrder[0]).toBeLessThan(
			sendMessage.mock.invocationCallOrder.at(-1),
		);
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
			chatId: "-100123",
			content,
			fetchImpl,
		})).rejects.toThrow("Hymn audio request failed with status 404");

		expect(bot.api.sendAudio).not.toHaveBeenCalled();
	});
});
