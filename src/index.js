import { Bot } from "grammy";
import { getDateInTimeZone } from "./format.js";
import { getDailyContent } from "./repository.js";
import { sendDailyContent } from "./telegram.js";

function parseIntegerId(value) {
	if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
		value = Number(value);
	}
	return Number.isSafeInteger(value) ? value : null;
}

function getDestination(env) {
	const configuredChat = env.TELEGRAM_CHAT_ID;
	const chatId = typeof configuredChat === "string" ? configuredChat.trim() : configuredChat;
	if (!chatId) {
		throw new Error("TELEGRAM_CHAT_ID is not configured");
	}
	const isUsername = typeof chatId === "string" && /^@[A-Za-z0-9_]+$/.test(chatId);
	if (!isUsername && !parseIntegerId(chatId)) {
		throw new Error("TELEGRAM_CHAT_ID must be a nonzero integer or a Telegram @username");
	}

	const messageThreadId = parseIntegerId(env.TELEGRAM_MESSAGE_THREAD_ID);
	if (messageThreadId === null || messageThreadId <= 0) {
		throw new Error("TELEGRAM_MESSAGE_THREAD_ID must be a positive integer");
	}

	return { chatId, messageThreadId };
}

export default {
	async scheduled(controller, env) {
		const { chatId, messageThreadId } = getDestination(env);
		const date = getDateInTimeZone(new Date(controller.scheduledTime));
		const content = await getDailyContent(env.DB, date);
		const bot = new Bot(env.APIKEY);

		await sendDailyContent({ bot, chatId, messageThreadId, content });
	},
};
