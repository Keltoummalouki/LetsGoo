CREATE TABLE "premium_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"changed_by" uuid,
	"until" date,
	"paid" numeric,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "premium_changes_paid_check" CHECK ("premium_changes"."paid" >= 0),
	CONSTRAINT "premium_changes_until_paid_check" CHECK (("premium_changes"."until" is null) = ("premium_changes"."paid" is null))
);
--> statement-breakpoint
ALTER TABLE "premium_changes" ADD CONSTRAINT "premium_changes_owner_id_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "premium_changes" ADD CONSTRAINT "premium_changes_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "premium_changes_owner_id_created_at_idx" ON "premium_changes" USING btree ("owner_id","created_at");--> statement-breakpoint
CREATE INDEX "premium_changes_changed_by_idx" ON "premium_changes" USING btree ("changed_by");