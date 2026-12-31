CREATE TABLE "place_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"place_id" uuid,
	"proposal" jsonb,
	"business_name" text NOT NULL,
	"phone" text NOT NULL,
	"proof" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"answer" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "place_requests_status_check" CHECK ("place_requests"."status" in ('pending', 'approved', 'refused')),
	CONSTRAINT "place_requests_subject_check" CHECK ("place_requests"."place_id" is not null or "place_requests"."proposal" is not null)
);
--> statement-breakpoint
ALTER TABLE "owners" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "owner_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "place_requests" ADD CONSTRAINT "place_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_requests" ADD CONSTRAINT "place_requests_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "place_requests_pending_key" ON "place_requests" USING btree ("user_id","place_id") WHERE "place_requests"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "place_requests_place_id_idx" ON "place_requests" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "place_requests_status_idx" ON "place_requests" USING btree ("status","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "owners" ADD CONSTRAINT "owners_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owners" ADD CONSTRAINT "owners_user_id_unique" UNIQUE("user_id");