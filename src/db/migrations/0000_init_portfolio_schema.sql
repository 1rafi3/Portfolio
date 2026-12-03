CREATE TABLE "about_content" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text DEFAULT 'default' NOT NULL,
	"biography" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"programming_journey" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"career_goals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"interests" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hobbies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"personality" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"core_values" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fun_facts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "about_content_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "contact_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"subject" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'unread' NOT NULL,
	"ip_hash" text NOT NULL,
	"content_hash" text NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact_rate_limits" (
	"ip_hash" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "educations" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"institution" text NOT NULL,
	"degree" text NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"cgpa" text,
	"achievements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"relevant_coursework" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"logo" jsonb,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "educations_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "experiences" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"company" text NOT NULL,
	"role" text NOT NULL,
	"location" text,
	"employment_type" text DEFAULT 'full-time' NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"description" text,
	"technologies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"responsibilities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"achievements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"company_url" text,
	"company_logo" jsonb,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "experiences_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "homepage_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"section_key" text NOT NULL,
	"slug" text NOT NULL,
	"number_label" text,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"icon_name" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"public_id" text NOT NULL,
	"secure_url" text NOT NULL,
	"resource_type" text DEFAULT 'image' NOT NULL,
	"format" text,
	"width" integer,
	"height" integer,
	"bytes" integer,
	"alt" text DEFAULT '' NOT NULL,
	"folder" text DEFAULT 'portfolio' NOT NULL,
	"entity_type" text,
	"entity_slug" text,
	"original_path" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_public_id_unique" UNIQUE("public_id")
);
--> statement-breakpoint
CREATE TABLE "problem_solving_platforms" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"handle" text NOT NULL,
	"profile_url" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"badge" text NOT NULL,
	"icon_name" text NOT NULL,
	"accent_color" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "problem_solving_platforms_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "profile_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text DEFAULT 'default' NOT NULL,
	"brand_name" text NOT NULL,
	"brand_short_name" text NOT NULL,
	"brand_initial" text NOT NULL,
	"brand_tagline" text NOT NULL,
	"hero_name" text NOT NULL,
	"professional_title" text NOT NULL,
	"short_introduction" text NOT NULL,
	"professional_summary" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"availability" text DEFAULT 'immediate' NOT NULL,
	"status_badge_text" text DEFAULT 'Available for new projects & roles' NOT NULL,
	"professional_photo" jsonb,
	"cta_buttons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hero_tech_badges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"contact_email" text NOT NULL,
	"contact_location" text DEFAULT '' NOT NULL,
	"contact_response_time" text DEFAULT '' NOT NULL,
	"contact_form_enabled" boolean DEFAULT true NOT NULL,
	"problem_solving_label" text DEFAULT 'Problem Solving' NOT NULL,
	"problem_solving_title" text DEFAULT 'Competitive Programming & Problem Solving' NOT NULL,
	"problem_solving_subtitle" text DEFAULT '' NOT NULL,
	"site_name" text NOT NULL,
	"site_description" text NOT NULL,
	"site_url" text NOT NULL,
	"site_locale" text DEFAULT 'en-US' NOT NULL,
	"seo_title" text NOT NULL,
	"seo_description" text NOT NULL,
	"seo_keywords" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"og_title" text NOT NULL,
	"og_description" text NOT NULL,
	"og_type" text DEFAULT 'website' NOT NULL,
	"og_locale" text DEFAULT 'en_US' NOT NULL,
	"twitter_card" text DEFAULT 'summary_large_image' NOT NULL,
	"robots_index" boolean DEFAULT true NOT NULL,
	"robots_follow" boolean DEFAULT true NOT NULL,
	"robots_sitemap" boolean DEFAULT true NOT NULL,
	"footer_copyright" text NOT NULL,
	"footer_show_social_links" boolean DEFAULT true NOT NULL,
	"footer_show_navigation" boolean DEFAULT true NOT NULL,
	"footer_status_label" text DEFAULT 'Building & Exploring' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_settings_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"short_description" text NOT NULL,
	"full_description" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"role" text,
	"featured" boolean DEFAULT false NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"tech_stack" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"challenges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"solutions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"lessons_learned" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"future_improvements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"links" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"timeline_start" text,
	"timeline_end" text,
	"thumbnail" jsonb,
	"hero_image" jsonb,
	"gallery" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "resume_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text DEFAULT 'default' NOT NULL,
	"file_url" text NOT NULL,
	"file_public_id" text,
	"file_format" text DEFAULT 'pdf' NOT NULL,
	"file_size" text,
	"last_updated" text NOT NULL,
	"available" boolean DEFAULT true NOT NULL,
	"versions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"highlights" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resume_documents_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "skill_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skill_categories_slug_unique" UNIQUE("slug"),
	CONSTRAINT "skill_categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" serial PRIMARY KEY NOT NULL,
	"category_id" integer NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"proficiency" integer,
	"years_of_experience" integer,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"url" text NOT NULL,
	"icon" text NOT NULL,
	"label" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "social_links_platform_unique" UNIQUE("platform")
);
--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_category_id_skill_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."skill_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_messages_created_at_idx" ON "contact_messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "contact_messages_ip_created_idx" ON "contact_messages" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "contact_messages_content_created_idx" ON "contact_messages" USING btree ("content_hash","created_at");--> statement-breakpoint
CREATE INDEX "educations_sort_idx" ON "educations" USING btree ("sort_order");--> statement-breakpoint
CREATE INDEX "experiences_sort_idx" ON "experiences" USING btree ("sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "homepage_items_section_slug_uidx" ON "homepage_items" USING btree ("section_key","slug");--> statement-breakpoint
CREATE INDEX "homepage_items_section_sort_idx" ON "homepage_items" USING btree ("section_key","sort_order");--> statement-breakpoint
CREATE INDEX "media_assets_entity_idx" ON "media_assets" USING btree ("entity_type","entity_slug");--> statement-breakpoint
CREATE INDEX "problem_solving_active_sort_idx" ON "problem_solving_platforms" USING btree ("active","sort_order");--> statement-breakpoint
CREATE INDEX "projects_published_featured_sort_idx" ON "projects" USING btree ("published","featured","sort_order");--> statement-breakpoint
CREATE INDEX "skill_categories_sort_idx" ON "skill_categories" USING btree ("sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "skills_category_name_uidx" ON "skills" USING btree ("category_id","name");--> statement-breakpoint
CREATE INDEX "skills_category_sort_idx" ON "skills" USING btree ("category_id","sort_order");--> statement-breakpoint
CREATE INDEX "social_links_sort_idx" ON "social_links" USING btree ("sort_order");