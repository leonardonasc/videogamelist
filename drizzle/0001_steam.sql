CREATE TABLE "achievements" (
	"game_id" integer NOT NULL,
	"key" text NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"icon" text,
	"hidden" boolean DEFAULT false NOT NULL,
	"percent" real DEFAULT 0 NOT NULL,
	CONSTRAINT "achievements_game_id_key_pk" PRIMARY KEY("game_id","key")
);
--> statement-breakpoint
CREATE TABLE "steam_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"steam_id" text NOT NULL,
	"persona_name" text NOT NULL,
	"profile_url" text NOT NULL,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "steam_accounts_steam_id_unique" UNIQUE("steam_id")
);
--> statement-breakpoint
CREATE TABLE "steam_games" (
	"user_id" text NOT NULL,
	"game_id" integer NOT NULL,
	"minutes" integer NOT NULL,
	"last_played_at" timestamp with time zone,
	"unlocked" smallint DEFAULT 0 NOT NULL,
	"total" smallint DEFAULT 0 NOT NULL,
	"checked_at" timestamp with time zone,
	CONSTRAINT "steam_games_user_id_game_id_pk" PRIMARY KEY("user_id","game_id")
);
--> statement-breakpoint
CREATE TABLE "unlocks" (
	"user_id" text NOT NULL,
	"game_id" integer NOT NULL,
	"key" text NOT NULL,
	"unlocked_at" timestamp with time zone,
	CONSTRAINT "unlocks_user_id_game_id_key_pk" PRIMARY KEY("user_id","game_id","key")
);
--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "steam_app_id" integer;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "achievements_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banner_game_id" integer;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banner_url" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banner_position" smallint DEFAULT 25 NOT NULL;--> statement-breakpoint
ALTER TABLE "achievements" ADD CONSTRAINT "achievements_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steam_accounts" ADD CONSTRAINT "steam_accounts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steam_games" ADD CONSTRAINT "steam_games_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "steam_games" ADD CONSTRAINT "steam_games_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unlocks" ADD CONSTRAINT "unlocks_game_id_key_achievements_game_id_key_fk" FOREIGN KEY ("game_id","key") REFERENCES "public"."achievements"("game_id","key") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "steam_games_game_idx" ON "steam_games" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "unlocks_recent_idx" ON "unlocks" USING btree ("user_id","unlocked_at");--> statement-breakpoint
CREATE INDEX "unlocks_achievement_idx" ON "unlocks" USING btree ("game_id","key");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_banner_game_id_games_id_fk" FOREIGN KEY ("banner_game_id") REFERENCES "public"."games"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "games_steam_app_idx" ON "games" USING btree ("steam_app_id");--> statement-breakpoint
UPDATE "games" SET "steam_app_id" = "external_id" WHERE "source" = 'steam';
