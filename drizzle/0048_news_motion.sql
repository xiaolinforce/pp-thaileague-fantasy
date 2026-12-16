ALTER TABLE "news_articles" ADD COLUMN "video_url" text;--> statement-breakpoint
ALTER TABLE "news_articles" ADD COLUMN "video_source" text;--> statement-breakpoint
ALTER TABLE "news_articles" ADD COLUMN "video_duration_ms" integer;--> statement-breakpoint
ALTER TABLE "news_articles" ADD COLUMN "video_frame_count" integer;--> statement-breakpoint
ALTER TABLE "news_articles" ADD COLUMN "video_size_bytes" integer;