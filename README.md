# Open Heavens Bot

Cloudflare Worker that sends the Open Heavens daily devotional to a topic in a Telegram supergroup at midnight West Africa Time.

## Behavior

- Runs only from a Cloudflare Cron Trigger.
- Uses `0 23 * * *` UTC, which is `00:00` WAT.
- Reads the Telegram bot token from the `APIKEY` Worker secret.
- Sends the main devotional with Telegram HTML formatting.
- Fetches memory-verse and Bible-reading text from D1.
- Downloads the referenced hymn MP3 with `GET`, uploads it to Telegram, then replies to that audio with the hymn title and lyrics.
- Stores no images or downloaded audio.

## Data

The importer uses these source files:

- `2026_devotionals.json`
- `bible_version_1.json`
- `audience_all_language_all_chunk_1.json`
- `audience_all_language_all_chunk_2.json`

It imports:

- 365 devotionals
- 365 English translations
- 75 hymns
- 66 Bible books
- 31,102 Bible verses

It excludes `2027_devotionals.json`, non-English translations, non-hymn records from the chunk files, and all image fields.

## Setup

Install dependencies:

```sh
npm install
```

Create the production D1 database:

```sh
npx wrangler d1 create open-heavens-bot
```

Replace the placeholder `database_id` in `wrangler.jsonc` with the returned UUID.

Store the Telegram bot token as the `APIKEY` Worker secret.

```sh
npx wrangler secret put APIKEY
```

The destination is configured under `vars` in `wrangler.jsonc`. Set `TELEGRAM_CHAT_ID` to the supergroup’s chat ID and `TELEGRAM_MESSAGE_THREAD_ID` to the topic’s numeric ID (the `message_thread_id` field on a message in that topic). Both are plain environment variables. The devotional, hymn audio, and lyrics replies all use this destination.

## Prepare and Import Data

Generate validated SQL files:

```sh
npm run data:prepare
```

Apply the migration and import in this order:

```sh
npm run db:migrate:remote
npx wrangler d1 execute open-heavens-bot --remote --file data/generated/hymns.sql
npx wrangler d1 execute open-heavens-bot --remote --file data/generated/devotionals.sql
npx wrangler d1 execute open-heavens-bot --remote --file data/generated/devotional-translations.sql
npx wrangler d1 execute open-heavens-bot --remote --file data/generated/bible-books.sql
npx wrangler d1 execute open-heavens-bot --remote --file data/generated/bible-verses.sql
```

Use `npm run db:migrate:local` and replace `--remote` with `--local` for local validation.

## Development

Run tests:

```sh
npm test -- --run
```

Run the Worker locally:

```sh
npm run dev
```

Deploy:

```sh
npm run deploy
```
