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

	it("loads midnight WAT content and sends it through Telegram", async () => {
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
			TELEGRAM_CHAT_ID: "-1001234567890",
		}, ctx);
		await waitOnExecutionContext(ctx);

		expect(botToken.value).toBe("test-token");
		expect(getDailyContent).toHaveBeenCalledWith(env.DB, "2026-12-07");
		expect(sendDailyContent).toHaveBeenCalledWith({
			bot: expect.any(Object),
			chatId: "-1001234567890",
			content,
		});
	});

	it("fails clearly when the destination chat is not configured", async () => {
		const ctx = createExecutionContext();
		const controller = {
			cron: "0 23 * * *",
			scheduledTime: Date.UTC(2026, 0, 1),
			noRetry: vi.fn(),
		};

		await expect(worker.scheduled(controller, {
			...env,
			APIKEY: "test-token",
			TELEGRAM_CHAT_ID: "",
		}, ctx)).rejects.toThrow("TELEGRAM_CHAT_ID is not configured");

		expect(getDailyContent).not.toHaveBeenCalled();
		expect(sendDailyContent).not.toHaveBeenCalled();
	});

	it("does not expose an HTTP fetch handler", () => {
		expect(worker.fetch).toBeUndefined();
	});
});
