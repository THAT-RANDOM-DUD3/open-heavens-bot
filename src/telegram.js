import { InputFile } from "grammy";
import { buildDevotionalMessages, buildHymnLyricsMessages } from "./format.js";

const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

function audioFilename(audioUrl) {
	const pathname = new URL(audioUrl).pathname;
	const filename = pathname.split("/").filter(Boolean).at(-1);
	return filename || "hymn.mp3";
}

export async function downloadHymnAudio(audioUrl, fetchImpl = fetch) {
	const response = await fetchImpl(audioUrl, {
		method: "GET",
		headers: {
			Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
		},
	});

	if (!response.ok) {
		throw new Error(`Hymn audio request failed with status ${response.status}`);
	}

	const contentType = response.headers.get("content-type") ?? "";
	if (contentType && !contentType.startsWith("audio/") && !contentType.includes("octet-stream")) {
		throw new Error(`Unexpected hymn audio content type: ${contentType}`);
	}

	const contentLength = Number(response.headers.get("content-length") ?? 0);
	if (contentLength > MAX_AUDIO_BYTES) {
		throw new Error("Hymn audio exceeds the 20 MB limit");
	}

	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes.byteLength === 0) {
		throw new Error("Hymn audio response was empty");
	}
	if (bytes.byteLength > MAX_AUDIO_BYTES) {
		throw new Error("Hymn audio exceeds the 20 MB limit");
	}

	return { bytes, filename: audioFilename(audioUrl) };
}

export async function sendDailyContent({ bot, chatId, messageThreadId, content, fetchImpl = fetch }) {
	const textOptions = { parse_mode: "HTML", message_thread_id: messageThreadId };
	for (const message of buildDevotionalMessages(content)) {
		await bot.api.sendMessage(chatId, message, textOptions);
	}

	if (!content.hymn) {
		return;
	}

	const audio = await downloadHymnAudio(content.hymn.audio_url, fetchImpl);
	const audioMessage = await bot.api.sendAudio(
		chatId,
		new InputFile(audio.bytes, audio.filename),
		{ title: content.hymn.title, message_thread_id: messageThreadId },
	);

	for (const lyrics of buildHymnLyricsMessages(content.hymn)) {
		await bot.api.sendMessage(chatId, lyrics, {
			...textOptions,
			reply_parameters: { message_id: audioMessage.message_id },
		});
	}
}
