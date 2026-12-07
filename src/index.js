import { Bot } from "grammy";
import { getDateInTimeZone } from "./format.js";
import { getDailyContent } from "./repository.js";
import { sendDailyContent } from "./telegram.js";

function getChatId(env) {
	if (!env.TELEGRAM_CHAT_ID) {
		throw new Error("TELEGRAM_CHAT_ID is not configured");
	}

	return env.TELEGRAM_CHAT_ID;
}

export default {
	async scheduled(controller, env) {
		const chatId = getChatId(env);
		const date = getDateInTimeZone(new Date(controller.scheduledTime));
		const content = await getDailyContent(env.DB, date);
		const bot = new Bot(env.APIKEY);

		await sendDailyContent({ bot, chatId, content });
	},
};
