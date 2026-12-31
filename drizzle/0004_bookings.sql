CREATE TABLE "booking_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price_per" text NOT NULL,
	"capacity" integer NOT NULL,
	"max_people" integer NOT NULL,
	"rates" jsonb NOT NULL,
	"schedule" jsonb,
	"step_minutes" integer DEFAULT 60 NOT NULL,
	"notice_minutes" integer DEFAULT 60 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_offers_price_per_check" CHECK ("booking_offers"."price_per" in ('person', 'group')),
	CONSTRAINT "booking_offers_capacity_check" CHECK ("booking_offers"."capacity" > 0),
	CONSTRAINT "booking_offers_max_people_check" CHECK ("booking_offers"."max_people" > 0),
	CONSTRAINT "booking_offers_step_check" CHECK ("booking_offers"."step_minutes" > 0),
	CONSTRAINT "booking_offers_notice_check" CHECK ("booking_offers"."notice_minutes" >= 0),
	CONSTRAINT "booking_offers_rates_check" CHECK (jsonb_typeof("booking_offers"."rates") = 'array' and jsonb_array_length("booking_offers"."rates") > 0)
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"offer_id" uuid NOT NULL,
	"user_id" uuid,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"people" integer NOT NULL,
	"units" integer NOT NULL,
	"offer_name" text NOT NULL,
	"price" numeric NOT NULL,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"cancelled_by" text,
	"cancel_reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_code_unique" UNIQUE("code"),
	CONSTRAINT "bookings_status_check" CHECK ("bookings"."status" in ('confirmed', 'cancelled')),
	CONSTRAINT "bookings_cancelled_by_check" CHECK ("bookings"."cancelled_by" in ('guest', 'business')),
	CONSTRAINT "bookings_times_check" CHECK ("bookings"."ends_at" > "bookings"."starts_at"),
	CONSTRAINT "bookings_people_check" CHECK ("bookings"."people" > 0 and "bookings"."units" > 0),
	CONSTRAINT "bookings_price_check" CHECK ("bookings"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "place_closures" (
	"place_id" uuid NOT NULL,
	"day" date NOT NULL,
	CONSTRAINT "place_closures_place_id_day_pk" PRIMARY KEY("place_id","day")
);
--> statement-breakpoint
ALTER TABLE "booking_offers" ADD CONSTRAINT "booking_offers_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_offer_id_booking_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."booking_offers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_closures" ADD CONSTRAINT "place_closures_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_offers_place_id_idx" ON "booking_offers" USING btree ("place_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_guest_time_key" ON "bookings" USING btree ("user_id","offer_id","starts_at") WHERE "bookings"."status" = 'confirmed';--> statement-breakpoint
CREATE INDEX "bookings_offer_id_starts_at_idx" ON "bookings" USING btree ("offer_id","starts_at");--> statement-breakpoint
CREATE INDEX "bookings_user_id_starts_at_idx" ON "bookings" USING btree ("user_id","starts_at");