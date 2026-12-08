import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
} from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { botToken, getDailyContent, sendDailyContent } = vi.hoisted(() => ({
	botToken: { value: undefined },
	getDailyContent: vi.fn(),
	sendDailyContent: vi.fn(),
}));

vi.mock("grammy", () => ({
	Bot: class {
		constructor(token) {
			botToken.value = token;
		}
	},
}));

vi.mock("../src/repository.js", () => ({ getDailyContent }));
vi.mock("../src/telegram.js", () => ({ sendDailyContent }));

import worker from "../src";

describe("daily devotional schedule", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		botToken.value = undefined;
	});

	it.each([
		["-1001234567890", "42"],
		["@devotional_forum", 42],
	])("loads midnight WAT content for the configured topic in %s", async (chatId, threadId) => {
		const ctx = createExecutionContext();
		const controller = {
			cron: "0 23 * * *",
			scheduledTime: Date.UTC(2026, 11, 6, 23),
			noRetry: vi.fn(),
		};
		const content = { devotional: { date: "2026-12-07" } };
		getDailyContent.mockResolvedValue(content);

		await worker.scheduled(controller, {
			...env,
			APIKEY: "test-token",
			TELEGRAM_CHAT_ID: chatId,
			TELEGRAM_MESSAGE_THREAD_ID: threadId,
		}, ctx);
		await waitOnExecutionContext(ctx);

		expect(botToken.value).toBe("test-token");
		expect(getDailyContent).toHaveBeenCalledWith(env.DB, "2026-12-07");
		expect(sendDailyContent).toHaveBeenCalledWith({
			bot: expect.any(Object),
			chatId,
			messageThreadId: 42,
			content,
		});
	});

	it.each([
		["TELEGRAM_CHAT_ID", ""],
		["TELEGRAM_CHAT_ID", "invalid"],
		["TELEGRAM_MESSAGE_THREAD_ID", undefined],
		["TELEGRAM_MESSAGE_THREAD_ID", "42abc"],
		["TELEGRAM_MESSAGE_THREAD_ID", 0],
		["TELEGRAM_MESSAGE_THREAD_ID", -1],
		["TELEGRAM_MESSAGE_THREAD_ID", 4.2],
	])("fails before loading content when %s is %j", async (binding, value) => {
		const ctx = createExecutionContext();
		const controller = {
			cron: "0 23 * * *",
			scheduledTime: Date.UTC(2026, 0, 1),
			noRetry: vi.fn(),
		};

		await expect(worker.scheduled(controller, {
			...env,
			APIKEY: "test-token",
			TELEGRAM_CHAT_ID: "-1001234567890",
			TELEGRAM_MESSAGE_THREAD_ID: "42",
			[binding]: value,
		}, ctx)).rejects.toThrow(binding);

		expect(getDailyContent).not.toHaveBeenCalled();
		expect(sendDailyContent).not.toHaveBeenCalled();
	});

	it("does not expose an HTTP fetch handler", () => {
		expect(worker.fetch).toBeUndefined();
	});
});
