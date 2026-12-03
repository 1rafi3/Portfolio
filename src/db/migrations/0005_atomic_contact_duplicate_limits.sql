CREATE TABLE "contact_duplicate_limits" (
	"duplicate_hash" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL
);
