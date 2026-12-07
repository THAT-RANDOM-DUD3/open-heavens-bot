import { Bot } from "grammy";
import { getDailyDevotionalMessage } from "./devotional.js";

function getChatId(env) {
	if (!env.TELEGRAM_CHAT_ID) {
		throw new Error("TELEGRAM_CHAT_ID is not configured");
	}

	return env.TELEGRAM_CHAT_ID;
}

async function sendDailyDevotional(env) {
	const bot = new Bot(env.APIKEY);
	await bot.api.sendMessage(getChatId(env), getDailyDevotionalMessage());
}

export default {
	async scheduled(_controller, env) {
		await sendDailyDevotional(env);
	},
};
