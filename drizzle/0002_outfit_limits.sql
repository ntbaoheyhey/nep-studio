CREATE TABLE outfit_limits (
 run_hash TEXT NOT NULL,
 step INTEGER NOT NULL,
 plan_hash TEXT NOT NULL,
 item_hash TEXT NOT NULL,
 created INTEGER NOT NULL,
 PRIMARY KEY (run_hash, step)
);
