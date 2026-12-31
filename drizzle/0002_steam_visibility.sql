ALTER TABLE "steam_games" ADD COLUMN "visibility" text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
UPDATE "steam_games" SET "visibility" = 'hidden', "checked_at" = NULL WHERE NOT EXISTS (SELECT 1 FROM "entries" WHERE "entries"."user_id" = "steam_games"."user_id" AND "entries"."game_id" = "steam_games"."game_id");
