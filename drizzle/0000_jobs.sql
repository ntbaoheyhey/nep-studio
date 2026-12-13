CREATE TABLE jobs (
 key TEXT PRIMARY KEY, sid TEXT NOT NULL, pool TEXT NOT NULL, started INTEGER NOT NULL,
 upstream TEXT, last_poll INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'new'
);
--> statement-breakpoint
CREATE INDEX by_session ON jobs (sid,started);
--> statement-breakpoint
CREATE TABLE submissions (id TEXT PRIMARY KEY, created INTEGER NOT NULL, product TEXT NOT NULL, jpeg BLOB NOT NULL);
