CREATE TYPE "public"."workflow_node_kind" AS ENUM('tool', 'condition', 'approval', 'delay');--> statement-breakpoint
CREATE TYPE "public"."workflow_status" AS ENUM('active', 'paused', 'completed');--> statement-breakpoint
CREATE TABLE "workflow" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"current_revision" integer DEFAULT 0 NOT NULL,
	"status" "workflow_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_edge" (
	"id" text PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"from" text NOT NULL,
	"to" text NOT NULL,
	"branch" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_node" (
	"id" text PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"kind" "workflow_node_kind" NOT NULL,
	"config" text NOT NULL,
	"output_schema" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_revision" (
	"id" text PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"graph" text NOT NULL,
	"description" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "workflow_status" DEFAULT 'active' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "browser_procedures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recording_id" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"parameters" text NOT NULL,
	"allowed_origins" text[] DEFAULT '{}' NOT NULL,
	"preconditions" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"status" text DEFAULT 'active' NOT NULL,
	"tags" text[] DEFAULT '{}',
	"notes" text,
	"activity_timestamp" timestamp with time zone DEFAULT now(),
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"metadata" jsonb DEFAULT '{}'::jsonb
);
--> statement-breakpoint
CREATE TABLE "document_extractions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"file_ref" text NOT NULL,
	"schema_id" text NOT NULL,
	"extraction_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_extractions_extraction_id_unique" UNIQUE("extraction_id")
);
--> statement-breakpoint
CREATE TABLE "document_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"extraction_id" text NOT NULL,
	"field_name" text NOT NULL,
	"old_value" text,
	"new_value" text NOT NULL,
	"reviewed_by" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_revision" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "extracted_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"extraction_id" text NOT NULL,
	"name" text NOT NULL,
	"value" text,
	"page_number" integer,
	"bounds" text,
	"source_revision" text NOT NULL,
	"status" text DEFAULT 'suggested' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_favorites" (
	"user_id" text NOT NULL,
	"resource_ref_id" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_favorites_user_id_resource_ref_id_pk" PRIMARY KEY("user_id","resource_ref_id")
);
--> statement-breakpoint
CREATE TABLE "library_folder_entries" (
	"folder_id" uuid NOT NULL,
	"entry_id" text NOT NULL,
	"entry_type" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_folder_entries_folder_id_entry_id_pk" PRIMARY KEY("folder_id","entry_id")
);
--> statement-breakpoint
CREATE TABLE "library_folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"parent_id" uuid,
	"owner_scope" text NOT NULL,
	"resource_ref_id" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_recent" (
	"user_id" text NOT NULL,
	"resource_ref_id" text NOT NULL,
	"accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_recent_user_id_resource_ref_id_pk" PRIMARY KEY("user_id","resource_ref_id")
);
--> statement-breakpoint
CREATE TABLE "model_budget_reservations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" text NOT NULL,
	"maximum_minor" integer NOT NULL,
	"currency" text NOT NULL,
	"actual_minor" integer,
	"status" text DEFAULT 'reserved' NOT NULL,
	"reserved_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "model_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" text,
	"primary_account_id" text NOT NULL,
	"primary_model_id" text NOT NULL,
	"fallbacks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"allow_paid_fallback" boolean DEFAULT false NOT NULL,
	"max_run_cost_minor" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_index" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"ref_type" text NOT NULL,
	"ref_id" text NOT NULL,
	"source" text NOT NULL,
	"source_revision" text NOT NULL,
	"title" text NOT NULL,
	"snippet" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workflow" ADD CONSTRAINT "workflow_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_extractions" ADD CONSTRAINT "document_extractions_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_reviews" ADD CONSTRAINT "document_reviews_extraction_id_document_extractions_extraction_id_fk" FOREIGN KEY ("extraction_id") REFERENCES "public"."document_extractions"("extraction_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracted_fields" ADD CONSTRAINT "extracted_fields_extraction_id_document_extractions_extraction_id_fk" FOREIGN KEY ("extraction_id") REFERENCES "public"."document_extractions"("extraction_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_folder_entries" ADD CONSTRAINT "library_folder_entries_folder_id_library_folders_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."library_folders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_folders" ADD CONSTRAINT "library_folders_parent_id_library_folders_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."library_folders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "model_policies" ADD CONSTRAINT "model_policies_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workflow_owner_idx" ON "workflow" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "workflow_revision_workflow_idx" ON "workflow_revision" USING btree ("workflow_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_revision_version_idx" ON "workflow_revision" USING btree ("workflow_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "customers_email_company_unique" ON "customers" USING btree ("company_id","email");--> statement-breakpoint
CREATE INDEX "document_extractions_file_ref_idx" ON "document_extractions" USING btree ("file_ref");--> statement-breakpoint
CREATE INDEX "document_extractions_schema_id_idx" ON "document_extractions" USING btree ("schema_id");--> statement-breakpoint
CREATE INDEX "document_extractions_extraction_id_idx" ON "document_extractions" USING btree ("extraction_id");--> statement-breakpoint
CREATE INDEX "document_extractions_owner_idx" ON "document_extractions" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "document_reviews_extraction_id_idx" ON "document_reviews" USING btree ("extraction_id");--> statement-breakpoint
CREATE INDEX "document_reviews_field_name_idx" ON "document_reviews" USING btree ("field_name");--> statement-breakpoint
CREATE INDEX "extracted_fields_extraction_id_idx" ON "extracted_fields" USING btree ("extraction_id");--> statement-breakpoint
CREATE INDEX "extracted_fields_name_idx" ON "extracted_fields" USING btree ("name");--> statement-breakpoint
CREATE INDEX "library_favorites_user_id_idx" ON "library_favorites" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "library_folder_entries_entry_type_idx" ON "library_folder_entries" USING btree ("entry_type");--> statement-breakpoint
CREATE INDEX "library_folders_parent_id_idx" ON "library_folders" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "library_folders_owner_scope_idx" ON "library_folders" USING btree ("owner_scope");--> statement-breakpoint
CREATE INDEX "library_folders_resource_ref_id_idx" ON "library_folders" USING btree ("resource_ref_id");--> statement-breakpoint
CREATE INDEX "library_recent_user_id_idx" ON "library_recent" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "search_index_kind_idx" ON "search_index" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "search_index_ref_idx" ON "search_index" USING btree ("ref_type","ref_id");--> statement-breakpoint
CREATE INDEX "search_index_source_idx" ON "search_index" USING btree ("source");