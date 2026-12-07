CREATE TABLE hymns (
	hymn_id INTEGER PRIMARY KEY,
	title TEXT NOT NULL,
	lyrics_html TEXT NOT NULL,
	audio_url TEXT NOT NULL
);

CREATE TABLE devotionals (
	id INTEGER PRIMARY KEY,
	date TEXT NOT NULL UNIQUE,
	bible_plan TEXT NOT NULL,
	bible_memory_verse TEXT NOT NULL,
	bible_text TEXT NOT NULL,
	hymn_id INTEGER REFERENCES hymns(hymn_id)
);

CREATE TABLE devotional_translations (
	devotional_id INTEGER NOT NULL REFERENCES devotionals(id) ON DELETE CASCADE,
	language_code TEXT NOT NULL,
	title TEXT NOT NULL,
	devotional_html TEXT NOT NULL,
	point_text TEXT NOT NULL,
	PRIMARY KEY (devotional_id, language_code)
);

CREATE TABLE bible_books (
	id INTEGER PRIMARY KEY,
	name TEXT NOT NULL UNIQUE,
	abbreviation TEXT NOT NULL UNIQUE
);

CREATE TABLE bible_verses (
	book_id INTEGER NOT NULL REFERENCES bible_books(id),
	chapter INTEGER NOT NULL,
	verse INTEGER NOT NULL,
	text TEXT NOT NULL,
	PRIMARY KEY (book_id, chapter, verse)
);
