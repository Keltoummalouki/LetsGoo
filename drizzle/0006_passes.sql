CREATE TABLE "pass_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pass_id" uuid NOT NULL,
	"people" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pass_entries_people_check" CHECK ("pass_entries"."people" > 0)
);
--> statement-breakpoint
CREATE TABLE "pass_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price" numeric NOT NULL,
	"entries" integer,
	"days" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pass_plans_price_check" CHECK ("pass_plans"."price" >= 0),
	CONSTRAINT "pass_plans_entries_check" CHECK ("pass_plans"."entries" > 0),
	CONSTRAINT "pass_plans_days_check" CHECK ("pass_plans"."days" > 0)
);
--> statement-breakpoint
CREATE TABLE "passes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"plan_id" uuid NOT NULL,
	"user_id" uuid,
	"plan_name" text NOT NULL,
	"price" numeric NOT NULL,
	"entries" integer,
	"days" integer NOT NULL,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"valid_until" date,
	"cancelled_by" text,
	"cancel_reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "passes_code_unique" UNIQUE("code"),
	CONSTRAINT "passes_status_check" CHECK ("passes"."status" in ('waiting', 'active', 'cancelled')),
	CONSTRAINT "passes_cancelled_by_check" CHECK ("passes"."cancelled_by" in ('guest', 'business')),
	CONSTRAINT "passes_active_check" CHECK ("passes"."status" <> 'active' or "passes"."valid_until" is not null)
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "checked_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pass_entries" ADD CONSTRAINT "pass_entries_pass_id_passes_id_fk" FOREIGN KEY ("pass_id") REFERENCES "public"."passes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pass_plans" ADD CONSTRAINT "pass_plans_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_plan_id_pass_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."pass_plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passes" ADD CONSTRAINT "passes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pass_entries_pass_id_idx" ON "pass_entries" USING btree ("pass_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "pass_plans_place_id_idx" ON "pass_plans" USING btree ("place_id");--> statement-breakpoint
CREATE UNIQUE INDEX "passes_waiting_key" ON "passes" USING btree ("user_id","plan_id") WHERE "passes"."status" = 'waiting';--> statement-breakpoint
CREATE INDEX "passes_plan_id_idx" ON "passes" USING btree ("plan_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "passes_user_id_idx" ON "passes" USING btree ("user_id","created_at" DESC NULLS LAST);