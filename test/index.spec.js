import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
} from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMessage, botToken } = vi.hoisted(() => ({
	sendMessage: vi.fn(),
	botToken: { value: undefined },
}));

vi.mock("grammy", () => ({
	Bot: class {
		constructor(token) {
			botToken.value = token;
			this.api = { sendMessage };
		}
	},
}));

import worker from "../src";

describe("daily devotional schedule", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		botToken.value = undefined;
	});

	it("sends the daily devotional to the configured chat", async () => {
		const ctx = createExecutionContext();
		const controller = {
			cron: "0 23 * * *",
			scheduledTime: Date.UTC(2026, 0, 1),
			noRetry: vi.fn(),
		};

		await worker.scheduled(controller, {
			...env,
			APIKEY: "test-token",
			TELEGRAM_CHAT_ID: "-1001234567890",
		}, ctx);
		await waitOnExecutionContext(ctx);

		expect(botToken.value).toBe("test-token");
		expect(sendMessage).toHaveBeenCalledWith(
			"-1001234567890",
			expect.stringContaining("Open Heavens Daily Devotional"),
		);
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

		expect(sendMessage).not.toHaveBeenCalled();
	});
});
