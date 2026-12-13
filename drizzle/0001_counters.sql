CREATE TABLE usage_tick (kind TEXT NOT NULL, time_ms INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX recent_calls ON usage_tick(kind, time_ms);
