CREATE TABLE "place_views" (
	"place_id" uuid NOT NULL,
	"day" date NOT NULL,
	"visitors" integer NOT NULL,
	CONSTRAINT "place_views_place_id_day_pk" PRIMARY KEY("place_id","day")
);
--> statement-breakpoint
CREATE TABLE "place_visitors" (
	"place_id" uuid NOT NULL,
	"day" date NOT NULL,
	"code" text NOT NULL,
	CONSTRAINT "place_visitors_place_id_day_code_pk" PRIMARY KEY("place_id","day","code")
);
--> statement-breakpoint
ALTER TABLE "place_views" ADD CONSTRAINT "place_views_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_visitors" ADD CONSTRAINT "place_visitors_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;