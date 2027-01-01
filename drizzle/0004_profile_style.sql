ALTER TABLE "user" ADD COLUMN "profile_hue" smallint;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "profile_order" text[] DEFAULT '{}' NOT NULL;