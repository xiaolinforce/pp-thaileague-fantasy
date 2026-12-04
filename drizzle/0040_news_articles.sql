CREATE TABLE "news_article_clubs" (
	"article_id" uuid NOT NULL,
	"club_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(120) NOT NULL,
	"title_th" text NOT NULL,
	"title_en" text NOT NULL,
	"body_th" text NOT NULL,
	"body_en" text NOT NULL,
	"image_url" text,
	"image_alt_th" text NOT NULL,
	"image_alt_en" text NOT NULL,
	"image_credit" text NOT NULL,
	"sources" jsonb NOT NULL,
	"includes_thailand" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_articles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "news_article_clubs" ADD CONSTRAINT "news_article_clubs_article_id_news_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."news_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_article_clubs" ADD CONSTRAINT "news_article_clubs_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "news_article_clubs_article_club_unique" ON "news_article_clubs" USING btree ("article_id","club_id");--> statement-breakpoint
CREATE INDEX "news_article_clubs_club_idx" ON "news_article_clubs" USING btree ("club_id","article_id");--> statement-breakpoint
CREATE INDEX "news_articles_published_idx" ON "news_articles" USING btree ("published_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "news_articles"."published_at" is not null;