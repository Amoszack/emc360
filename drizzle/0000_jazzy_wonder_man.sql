-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE "departments" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"name" text,
	"code" text,
	"director_name" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "docket_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"report_title" text,
	"reporting_period" text,
	"financial_year" text,
	"content" text,
	"status" text DEFAULT 'draft',
	"submitted_by" text,
	"submitted_at" text,
	"endorsed_by" text,
	"endorsed_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "defects" (
	"id" text PRIMARY KEY NOT NULL,
	"issue_number" text,
	"title" text,
	"description" text,
	"affected_module" text,
	"steps_to_reproduce" text,
	"expected_behavior" text,
	"actual_behavior" text,
	"severity" text DEFAULT 'medium',
	"priority" text DEFAULT 'medium',
	"status" text DEFAULT 'open',
	"linked_test_case_id" text,
	"linked_test_case_code" text,
	"assigned_developer" text,
	"reporter_name" text,
	"reporter_role" text,
	"resolution_notes" text,
	"resolution_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "county_events" (
	"id" text PRIMARY KEY NOT NULL,
	"event_type" text,
	"acting_user_id" text,
	"acting_user_name" text,
	"acting_user_role" text,
	"docket_id" text,
	"department_id" text,
	"related_record_id" text,
	"related_record_type" text,
	"summary" text,
	"details" text,
	"previous_status" text,
	"new_status" text,
	"severity" text DEFAULT 'info',
	"visibility" text DEFAULT 'county_wide',
	"sensitivity" text DEFAULT 'normal',
	"correlation_id" text,
	"timestamp" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "custom_forms" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"form_key" text,
	"title" text,
	"description" text,
	"category" text DEFAULT 'general',
	"is_published" bigint DEFAULT 0,
	"current_version" bigint DEFAULT 1,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "database_backups" (
	"id" text PRIMARY KEY NOT NULL,
	"filename" text,
	"filepath" text,
	"size_bytes" bigint,
	"integrity_status" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "docket_audit_history" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"changed_by" text,
	"change_type" text,
	"before_state" text,
	"after_state" text,
	"reason" text,
	"timestamp" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "docket_module_instances" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"module_template_id" text,
	"custom_title" text,
	"is_enabled" bigint DEFAULT 1,
	"configuration" text DEFAULT '{}',
	"provisioning_status" text DEFAULT 'active',
	"display_order" bigint DEFAULT 0,
	"provisioned_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "activity_feed" (
	"id" text PRIMARY KEY NOT NULL,
	"event_type" text,
	"docket_id" text,
	"user_id" text,
	"user_name" text,
	"user_role" text,
	"related_record_id" text,
	"related_record_type" text,
	"summary" text,
	"details" text,
	"severity" text DEFAULT 'info',
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "ai_action_items" (
	"id" text PRIMARY KEY NOT NULL,
	"action_code" text,
	"title" text,
	"description" text,
	"source_insight_id" text,
	"source_type" text DEFAULT 'ai_recommendation',
	"supporting_evidence" text,
	"responsible_officer_id" text,
	"responsible_officer_name" text,
	"responsible_docket_id" text,
	"priority" text DEFAULT 'medium',
	"due_date" text,
	"status" text DEFAULT 'proposed',
	"related_project_id" text,
	"related_project_title" text,
	"human_approval_required" bigint DEFAULT 1,
	"approved_by_user_id" text,
	"approved_by_user_name" text,
	"approval_history" text DEFAULT '[]',
	"completion_notes" text,
	"completed_at" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "ai_executive_insights" (
	"id" text PRIMARY KEY NOT NULL,
	"insight_type" text,
	"title" text,
	"docket_id" text,
	"docket_name" text,
	"project_id" text,
	"project_title" text,
	"reporting_period" text,
	"finding_explanation" text,
	"operational_impact" text,
	"recommended_action" text,
	"confidence_score" double precision DEFAULT 0.85,
	"evidence_sources" text DEFAULT '[]',
	"data_quality_notes" text,
	"status" text DEFAULT 'active',
	"acknowledged_by" text,
	"acknowledged_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "ai_executive_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"report_number" text,
	"title" text,
	"report_type" text,
	"reporting_period" text,
	"docket_id" text,
	"project_id" text,
	"executive_summary" text,
	"kpi_metrics" text DEFAULT '{}',
	"verified_achievements" text DEFAULT '[]',
	"outstanding_activities" text DEFAULT '[]',
	"budget_expenditure_summary" text,
	"delayed_projects_summary" text,
	"citizen_delivery_indicators" text,
	"identified_risks" text DEFAULT '[]',
	"recommended_actions" text DEFAULT '[]',
	"source_records_and_limitations" text,
	"distinction_facts_vs_ai" text,
	"approval_status" text DEFAULT 'draft',
	"approved_by" text,
	"approved_at" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "budget_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"revision_ref" text,
	"allocation_id" text,
	"revision_type" text,
	"previous_amount" double precision,
	"adjustment_amount" double precision,
	"new_amount" double precision,
	"justification" text,
	"supplementary_version" text DEFAULT 'Supplementary I',
	"legal_authority_ref" text,
	"status" text DEFAULT 'pending',
	"requested_by_id" text,
	"requested_by_name" text,
	"reviewed_by_id" text,
	"reviewed_by_name" text,
	"approved_by_id" text,
	"approved_by_name" text,
	"approved_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"financial_year" text,
	"vote_head_code" text,
	"vote_head_name" text,
	"recurrent_allocation" double precision DEFAULT 0,
	"development_allocation" double precision DEFAULT 0,
	"total_allocation" double precision DEFAULT 0,
	"expenditure_recorded" double precision DEFAULT 0,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "citizen_complaints" (
	"id" text PRIMARY KEY NOT NULL,
	"complaint_number" text,
	"category" text,
	"docket_id" text,
	"department_id" text,
	"subject" text,
	"allegation_details" text,
	"affected_service" text,
	"sub_county" text,
	"ward" text,
	"location_details" text,
	"is_confidential" bigint DEFAULT 0,
	"complainant_name" text,
	"complainant_phone" text,
	"complainant_email" text,
	"is_anonymous" bigint DEFAULT 0,
	"priority" text DEFAULT 'routine',
	"investigation_status" text DEFAULT 'received',
	"assigned_investigator_id" text,
	"assigned_investigator_name" text,
	"response_deadline" text,
	"investigation_findings" text,
	"remedial_action_taken" text,
	"resolution_outcome" text,
	"escalated_to" text,
	"escalation_reason" text,
	"conflict_of_interest_noted" bigint DEFAULT 0,
	"reassigned_from_user_id" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "budget_allocations" (
	"id" text PRIMARY KEY NOT NULL,
	"allocation_ref" text,
	"financial_year" text,
	"docket_id" text,
	"department_id" text,
	"vote_head_code" text,
	"vote_head_name" text,
	"programme_name" text,
	"project_id" text,
	"classification" text DEFAULT 'development',
	"economic_classification" text DEFAULT 'Capital Development',
	"funding_source" text DEFAULT 'Equitable Share',
	"original_amount" double precision DEFAULT 0,
	"approved_adjustments" double precision DEFAULT 0,
	"current_amount" double precision DEFAULT 0,
	"status" text DEFAULT 'approved',
	"approval_ref" text,
	"approval_date" text,
	"approved_by" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "ai_project_risk_alerts" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"project_code" text,
	"project_title" text,
	"docket_id" text,
	"risk_category" text,
	"severity" text DEFAULT 'medium',
	"expected_position" text,
	"recorded_position" text,
	"supporting_records" text DEFAULT '[]',
	"reason_for_warning" text,
	"suggested_followup" text,
	"review_status" text DEFAULT 'unreviewed',
	"reviewed_by" text,
	"review_notes" text,
	"reviewed_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "ask_emc360_query_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"user_name" text,
	"user_role" text,
	"user_query" text,
	"interpreted_intent" text,
	"data_sources_accessed" text DEFAULT '[]',
	"sources_cited" text DEFAULT '[]',
	"ai_response" text,
	"clarification_requested" bigint DEFAULT 0,
	"missing_data_disclosed" text,
	"execution_duration_ms" bigint DEFAULT 0,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"user_name" text,
	"user_role" text,
	"action" text,
	"resource_type" text,
	"resource_id" text,
	"ip_address" text,
	"details" text,
	"timestamp" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "citizen_service_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"tracking_number" text,
	"service_id" text,
	"service_category" text,
	"subject" text,
	"description" text,
	"docket_id" text,
	"department_id" text,
	"sub_county" text,
	"ward" text,
	"location_details" text,
	"latitude" double precision,
	"longitude" double precision,
	"priority" text DEFAULT 'normal',
	"status" text DEFAULT 'submitted',
	"is_anonymous" bigint DEFAULT 0,
	"citizen_name" text,
	"citizen_phone" text,
	"citizen_email" text,
	"assigned_to_user_id" text,
	"assigned_to_name" text,
	"target_resolution_date" text,
	"resolved_at" text,
	"resolution_summary" text,
	"reopen_reason" text,
	"linked_project_id" text,
	"attachments" text DEFAULT '[]',
	"satisfaction_rating" bigint,
	"satisfaction_feedback" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "commitments" (
	"id" text PRIMARY KEY NOT NULL,
	"commitment_ref" text,
	"allocation_id" text,
	"project_id" text,
	"contract_id" text,
	"docket_id" text,
	"financial_year" text,
	"vendor_name" text,
	"description" text,
	"commitment_amount" double precision,
	"liquidated_amount" double precision DEFAULT 0,
	"status" text DEFAULT 'active',
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_ref" text,
	"procurement_id" text,
	"project_id" text,
	"docket_id" text,
	"contract_title" text,
	"contractor_name" text,
	"contractor_pin" text,
	"contractor_bank" text,
	"contract_amount" double precision,
	"original_amount" double precision,
	"variations_total" double precision DEFAULT 0,
	"start_date" text,
	"expected_completion_date" text,
	"actual_completion_date" text,
	"performance_bond_ref" text,
	"status" text DEFAULT 'active',
	"retention_percentage" double precision DEFAULT 5,
	"signed_date" text,
	"signed_by_county" text,
	"signed_by_contractor" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "consultation_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"consultation_id" text,
	"submission_number" text,
	"participant_name" text,
	"participant_type" text DEFAULT 'resident',
	"sub_county" text,
	"ward" text,
	"phone" text,
	"email" text,
	"proposal_title" text,
	"written_memorandum" text,
	"attachment_url" text,
	"submission_date" text DEFAULT CURRENT_TIMESTAMP,
	"review_status" text DEFAULT 'received',
	"county_official_comment" text,
	"is_publicly_visible" bigint DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE "contract_milestones" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"milestone_name" text,
	"deliverable_description" text,
	"weight_percentage" double precision DEFAULT 0,
	"target_amount" double precision DEFAULT 0,
	"due_date" text,
	"completion_date" text,
	"status" text DEFAULT 'pending',
	"inspection_cert_ref" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "contract_variations" (
	"id" text PRIMARY KEY NOT NULL,
	"contract_id" text,
	"variation_number" bigint,
	"variation_ref" text,
	"previous_amount" double precision,
	"variation_amount" double precision,
	"new_contract_amount" double precision,
	"justification" text,
	"approval_ref" text,
	"approved_by_id" text,
	"approved_by_name" text,
	"approved_at" text DEFAULT CURRENT_TIMESTAMP,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "citizen_request_updates" (
	"id" text PRIMARY KEY NOT NULL,
	"request_id" text,
	"update_type" text,
	"is_internal_only" bigint DEFAULT 0,
	"author_id" text,
	"author_name" text,
	"author_role" text,
	"message" text,
	"previous_status" text,
	"new_status" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "citizen_project_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"project_name" text,
	"docket_id" text,
	"sub_county" text,
	"ward" text,
	"citizen_name" text,
	"is_anonymous" bigint DEFAULT 0,
	"reaction_type" text DEFAULT 'praise',
	"rating" bigint DEFAULT 5,
	"feedback_text" text,
	"likes_count" bigint DEFAULT 0,
	"status" text DEFAULT 'published',
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "citizen_services_directory" (
	"id" text PRIMARY KEY NOT NULL,
	"service_code" text,
	"name" text,
	"category" text,
	"docket_id" text,
	"department_id" text,
	"description" text,
	"eligibility_requirements" text DEFAULT '[]',
	"required_documents" text DEFAULT '[]',
	"application_procedure" text,
	"official_fees" text DEFAULT 'Free County Service',
	"expected_timeline_days" bigint DEFAULT 7,
	"service_location" text,
	"contact_email" text,
	"contact_phone" text,
	"is_published" bigint DEFAULT 1,
	"last_reviewed_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "executive_actions" (
	"id" text PRIMARY KEY NOT NULL,
	"action_code" text,
	"decision_id" text,
	"title" text,
	"description" text,
	"responsible_office" text,
	"assigned_officer_id" text,
	"assigned_officer_name" text,
	"docket_id" text,
	"due_date" text,
	"priority" text DEFAULT 'medium',
	"status" text DEFAULT 'pending',
	"progress_percentage" bigint DEFAULT 0,
	"progress_notes" text,
	"evidence_notes" text,
	"reviewer_comments" text,
	"verified_by" text,
	"completion_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "executive_decisions" (
	"id" text PRIMARY KEY NOT NULL,
	"decision_number" text,
	"title" text,
	"docket_id" text,
	"category" text,
	"priority" text DEFAULT 'medium',
	"summary" text,
	"financial_implication" double precision DEFAULT 0,
	"status" text DEFAULT 'pending_governor',
	"requested_by_id" text,
	"action_officer_id" text,
	"governor_comment" text,
	"decision_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "event_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text,
	"channel" text,
	"payload" text,
	"recipient" text,
	"status" text DEFAULT 'pending',
	"attempt_count" bigint DEFAULT 0,
	"last_error" text,
	"next_retry_at" text,
	"delivered_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "expenditures" (
	"id" text PRIMARY KEY NOT NULL,
	"expenditure_ref" text,
	"allocation_id" text,
	"project_id" text,
	"docket_id" text,
	"department_id" text,
	"financial_year" text,
	"transaction_date" text,
	"description" text,
	"category" text,
	"amount" double precision,
	"currency" text DEFAULT 'KES',
	"supplier_name" text,
	"supplier_pin_reg" text,
	"supporting_doc_ref" text,
	"external_system_ref" text,
	"status" text DEFAULT 'posted',
	"reversal_ref" text,
	"reversal_reason" text,
	"reversed_by" text,
	"reversed_at" text,
	"recorded_by_id" text,
	"recorded_by_name" text,
	"reviewed_by_id" text,
	"reviewed_by_name" text,
	"approved_by_id" text,
	"approved_by_name" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "form_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text,
	"form_version_id" text,
	"docket_id" text,
	"submitted_by" text,
	"submission_data" text,
	"status" text DEFAULT 'submitted',
	"review_comment" text,
	"reviewed_by" text,
	"reviewed_at" text,
	"submitted_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "citizen_notification_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"recipient" text,
	"channel" text,
	"notification_type" text,
	"reference_number" text,
	"message_text" text,
	"delivery_status" text DEFAULT 'delivered',
	"sent_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "employee_payment_records" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text,
	"staff_number" text,
	"employee_name" text,
	"docket_id" text,
	"docket_name" text,
	"department_id" text,
	"department_name" text,
	"payroll_period" text,
	"payroll_period_id" text,
	"payment_status" text,
	"payroll_reference" text,
	"payment_method" text DEFAULT 'EFT',
	"bank_name" text,
	"account_number_masked" text,
	"net_amount" double precision,
	"payment_date" text,
	"verification_status" text DEFAULT 'unverified',
	"verified_by" text,
	"verified_at" text,
	"source" text DEFAULT 'Authoritative County Payroll System',
	"exceptions_flag" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "dockets" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"abbreviation" text,
	"description" text,
	"cecm_user_id" text,
	"chief_officer_user_id" text,
	"docket_admin_user_id" text,
	"departments" text DEFAULT '[]',
	"operational_modules" text DEFAULT '[]',
	"project_categories" text DEFAULT '[]',
	"performance_indicators" text DEFAULT '[]',
	"reporting_requirements" text DEFAULT '{"frequency": "Monthly", "mandate": "County Executive & Assembly Oversight"}',
	"approval_workflow" text DEFAULT '{"stages": ["Officer Drafting", "Chief Officer Concurrence", "CECM Endorsement", "Governor Assent"]}',
	"status" text DEFAULT 'draft',
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP,
	"notification_rules" text DEFAULT '{"notify_on_new_project":true,"notify_on_milestone_delay":true,"notify_on_inspection_failure":true,"notify_on_budget_exceeded":true,"channels":["in_app","email_digest"]}',
	"is_provisioned" bigint DEFAULT 0,
	"provisioned_at" text
);
--> statement-breakpoint
CREATE TABLE "financial_years" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"start_date" text,
	"end_date" text,
	"status" text DEFAULT 'active',
	"is_current" bigint DEFAULT 0,
	"total_proposed_budget" double precision DEFAULT 0,
	"total_approved_budget" double precision DEFAULT 0,
	"total_revised_budget" double precision DEFAULT 0,
	"appropriation_act_ref" text,
	"gazette_notice_ref" text,
	"notes" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "form_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"form_id" text,
	"version_number" bigint,
	"fields_schema" text,
	"changelog" text,
	"published_by" text,
	"published_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "incident_timeline" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_id" text,
	"timestamp" text,
	"author_name" text,
	"action" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "incidents" (
	"id" text PRIMARY KEY NOT NULL,
	"incident_number" text,
	"title" text,
	"description" text,
	"affected_module" text,
	"severity" text,
	"priority" text,
	"detected_at" text,
	"reported_at" text,
	"assigned_officer" text,
	"status" text,
	"investigation_notes" text DEFAULT '',
	"resolution_details" text DEFAULT '',
	"root_cause_analysis" text DEFAULT '',
	"preventive_actions" text DEFAULT '',
	"related_audit_events" text DEFAULT '[]',
	"related_defects" text DEFAULT '[]',
	"sla_target_hours" bigint DEFAULT 4,
	"resolved_at" text,
	"created_by" text,
	"created_at" text,
	"updated_at" text
);
--> statement-breakpoint
CREATE TABLE "infrastructure_issues" (
	"id" text PRIMARY KEY NOT NULL,
	"issue_code" text,
	"docket_id" text,
	"title" text,
	"category" text,
	"description" text,
	"affected_project_id" text,
	"affected_asset_id" text,
	"sub_county" text,
	"ward" text,
	"latitude" double precision,
	"longitude" double precision,
	"priority" text DEFAULT 'medium',
	"status" text DEFAULT 'reported',
	"reported_by_id" text,
	"reported_by_name" text,
	"assigned_officer_id" text,
	"assigned_officer_name" text,
	"resolution_notes" text,
	"resolution_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "inspections" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"inspector_user_id" text,
	"inspection_date" text,
	"snags_identified" text,
	"workmanship_rating" bigint DEFAULT 3,
	"recommendation" text,
	"status" text DEFAULT 'conditional',
	"latitude" double precision,
	"longitude" double precision,
	"location_name" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "leave_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"application_number" text,
	"staff_id" text,
	"staff_name" text,
	"staff_number" text,
	"docket_id" text,
	"department_id" text,
	"leave_type" text,
	"start_date" text,
	"end_date" text,
	"total_days" bigint,
	"handover_to_staff_id" text,
	"handover_to_staff_name" text,
	"reason" text,
	"status" text DEFAULT 'submitted',
	"supervisor_id" text,
	"supervisor_name" text,
	"supervisor_reviewed_at" text,
	"supervisor_remarks" text,
	"hr_reviewed_by" text,
	"hr_reviewed_at" text,
	"hr_remarks" text,
	"resumption_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"in_app_enabled" bigint DEFAULT 1,
	"email_enabled" bigint DEFAULT 1,
	"sms_enabled" bigint DEFAULT 0,
	"priority_threshold" text DEFAULT 'low',
	"muted_event_types" text DEFAULT '[]',
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "improvement_proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"proposal_code" text,
	"title" text,
	"category" text,
	"priority" text,
	"status" text,
	"target_version" text,
	"estimated_effort" text,
	"description" text,
	"business_value" text,
	"origin_reference" text DEFAULT '',
	"submitted_by" text,
	"created_at" text,
	"updated_at" text
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text,
	"ip_address" text,
	"success" bigint,
	"timestamp" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "module_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"description" text,
	"category" text,
	"icon" text,
	"default_config" text DEFAULT '{}',
	"supported_features" text DEFAULT '[]',
	"display_order" bigint DEFAULT 0,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "organizational_units" (
	"id" text PRIMARY KEY NOT NULL,
	"unit_code" text,
	"name" text,
	"parent_unit_id" text,
	"level" text,
	"docket_id" text,
	"head_of_unit_user_id" text,
	"head_of_unit_name" text,
	"head_of_unit_title" text,
	"description" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "payroll_integrity_exceptions" (
	"id" text PRIMARY KEY NOT NULL,
	"employee_ref" text,
	"staff_id" text,
	"employee_name" text,
	"docket_id" text,
	"docket_name" text,
	"department_id" text,
	"department_name" text,
	"anomaly_type" text,
	"risk_level" text DEFAULT 'medium',
	"affected_amount" double precision DEFAULT 0,
	"evidence_reason" text,
	"assigned_reviewer_id" text,
	"assigned_reviewer_name" text,
	"investigation_status" text DEFAULT 'pending_review',
	"review_notes" text,
	"resolution_summary" text,
	"resolved_by" text,
	"resolved_at" text,
	"flagged_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "payroll_periods" (
	"id" text PRIMARY KEY NOT NULL,
	"period_month" text,
	"period_label" text,
	"financial_year" text,
	"status" text DEFAULT 'draft',
	"active_headcount" bigint DEFAULT 0,
	"total_gross_pay" double precision DEFAULT 0,
	"total_employer_contributions" double precision DEFAULT 0,
	"docket_breakdown" text DEFAULT '[]',
	"exception_flags" text DEFAULT '[]',
	"authorized_by" text,
	"authorized_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "performance_appraisals" (
	"id" text PRIMARY KEY NOT NULL,
	"appraisal_number" text,
	"cycle_year" text,
	"period" text,
	"staff_id" text,
	"staff_name" text,
	"staff_number" text,
	"docket_id" text,
	"department_id" text,
	"job_title" text,
	"job_group" text,
	"supervisor_id" text,
	"supervisor_name" text,
	"status" text DEFAULT 'draft',
	"key_objectives" text DEFAULT '[]',
	"employee_self_score" double precision,
	"supervisor_score" double precision,
	"agreed_final_score" double precision,
	"performance_rating_grade" text,
	"staff_comments" text,
	"supervisor_comments" text,
	"reviewer_cecm_comments" text,
	"identified_training_needs" text,
	"pip_required" bigint DEFAULT 0,
	"pip_details" text,
	"completed_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "procurement_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"procurement_ref" text,
	"financial_year" text,
	"procuring_department" text,
	"docket_id" text,
	"project_id" text,
	"allocation_id" text,
	"title" text,
	"description" text,
	"category" text DEFAULT 'Works',
	"procurement_method" text DEFAULT 'Open National Tender',
	"estimated_budget" double precision DEFAULT 0,
	"agpo_target" text DEFAULT 'Open',
	"tender_reference" text,
	"planned_start_date" text,
	"planned_end_date" text,
	"status" text DEFAULT 'planned',
	"responsible_officer" text,
	"approved_by" text,
	"supporting_doc_ref" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "project_milestones" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"title" text,
	"description" text,
	"due_date" text,
	"completion_date" text,
	"weight_percentage" double precision DEFAULT 0,
	"status" text DEFAULT 'pending',
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "project_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"photo_url" text,
	"thumbnail_url" text,
	"caption" text,
	"description" text,
	"latitude" double precision,
	"longitude" double precision,
	"elevation" double precision,
	"accuracy_meters" double precision,
	"captured_at" text DEFAULT CURRENT_TIMESTAMP,
	"submitted_by_id" text,
	"submitter_name" text,
	"submitter_role" text,
	"milestone_id" text,
	"inspection_id" text,
	"approval_status" text DEFAULT 'approved',
	"reviewed_by" text,
	"reviewed_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"title" text,
	"message" text,
	"type" text DEFAULT 'info',
	"is_read" bigint DEFAULT 0,
	"link" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"event_id" text,
	"priority" text DEFAULT 'medium',
	"related_docket_id" text,
	"related_record_id" text,
	"related_record_type" text,
	"action_link" text,
	"delivery_channel" text DEFAULT 'in_app',
	"read_at" text
);
--> statement-breakpoint
CREATE TABLE "pilot_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"pilot_name" text,
	"start_date" text,
	"target_completion_date" text,
	"status" text DEFAULT 'planning',
	"participating_departments" text DEFAULT '[]',
	"participating_dockets" text DEFAULT '[]',
	"assigned_coordinators" text DEFAULT '[]',
	"executive_sponsor" text,
	"scope_summary" text,
	"readiness_checklist" text DEFAULT '[]',
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "public_consultations" (
	"id" text PRIMARY KEY NOT NULL,
	"consultation_code" text,
	"title" text,
	"category" text,
	"docket_id" text,
	"description" text,
	"objectives" text DEFAULT '[]',
	"target_sub_counties" text DEFAULT '[]',
	"target_wards" text DEFAULT '[]',
	"start_date" text,
	"end_date" text,
	"status" text DEFAULT 'open',
	"meeting_venue" text,
	"meeting_datetime" text,
	"online_instructions" text,
	"background_documents" text DEFAULT '[]',
	"official_minutes_url" text,
	"county_response_matrix" text,
	"closure_report_summary" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "recruitment_candidates" (
	"id" text PRIMARY KEY NOT NULL,
	"requisition_id" text,
	"candidate_name" text,
	"national_id" text,
	"gender" text,
	"phone" text,
	"email" text,
	"sub_county" text,
	"highest_qualification" text,
	"experience_years" bigint DEFAULT 0,
	"shortlist_status" text DEFAULT 'applied',
	"interview_score" double precision,
	"interview_remarks" text,
	"cpsb_appointment_letter_ref" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "recruitment_requisitions" (
	"id" text PRIMARY KEY NOT NULL,
	"requisition_number" text,
	"docket_id" text,
	"department_id" text,
	"position_title" text,
	"job_group" text,
	"number_of_vacancies" bigint DEFAULT 1,
	"employment_type" text,
	"duty_station" text,
	"justification" text,
	"status" text DEFAULT 'planned',
	"cpsb_reference" text,
	"advertisement_date" text,
	"closing_date" text,
	"applications_received" bigint DEFAULT 0,
	"shortlisted_count" bigint DEFAULT 0,
	"requested_by" text,
	"requested_by_name" text,
	"approved_by" text,
	"approval_date" text,
	"notes" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "corrective_actions" (
	"id" text PRIMARY KEY NOT NULL,
	"inspection_id" text,
	"project_id" text,
	"docket_id" text,
	"finding" text,
	"action_required" text,
	"assigned_to_user_id" text,
	"assigned_to_name" text,
	"due_date" text,
	"status" text DEFAULT 'pending',
	"resolution_notes" text,
	"resolved_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "revenue_records" (
	"id" text PRIMARY KEY NOT NULL,
	"revenue_ref" text,
	"financial_year" text,
	"period_month" text,
	"revenue_stream" text,
	"category" text DEFAULT 'own_source_revenue',
	"target_amount" double precision DEFAULT 0,
	"collected_amount" double precision DEFAULT 0,
	"variance_amount" double precision DEFAULT 0,
	"sub_county" text,
	"collection_point" text,
	"bank_slip_ref" text,
	"status" text DEFAULT 'reconciled',
	"recorded_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"project_code" text,
	"title" text,
	"description" text,
	"docket_id" text,
	"department_id" text,
	"sub_county" text,
	"ward" text,
	"financial_year" text,
	"budget_allocated" double precision DEFAULT 0,
	"expenditure_to_date" double precision DEFAULT 0,
	"status" text DEFAULT 'planning',
	"progress_percentage" double precision DEFAULT 0,
	"contractor_name" text,
	"contract_sum" double precision,
	"start_date" text,
	"expected_end_date" text,
	"actual_end_date" text,
	"created_by" text,
	"approval_status" text DEFAULT 'pending_approval',
	"approved_by" text,
	"approval_date" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP,
	"verification_status" text DEFAULT 'unverified',
	"verification_source" text,
	"verified_by" text,
	"verified_at" text,
	"geometry_type" text DEFAULT 'Point',
	"geojson_geometry" text,
	"latitude" double precision,
	"longitude" double precision,
	"elevation_asl" double precision,
	"location_verified" bigint DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "provisioning_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"initiated_by" text,
	"status" text DEFAULT 'pending',
	"steps_completed" text DEFAULT '[]',
	"error_message" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"completed_at" text
);
--> statement-breakpoint
CREATE TABLE "revoked_tokens" (
	"token" text PRIMARY KEY NOT NULL,
	"revoked_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"role_key" text PRIMARY KEY NOT NULL,
	"display_title" text,
	"description" text,
	"permissions" text,
	"hierarchy_level" bigint
);
--> statement-breakpoint
CREATE TABLE "security_test_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"executed_by" text,
	"total_tests" bigint,
	"passed_tests" bigint,
	"failed_tests" bigint,
	"test_results" text,
	"duration_ms" bigint,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "staff_records" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_number" text,
	"national_id" text,
	"first_name" text,
	"last_name" text,
	"full_name" text,
	"gender" text,
	"date_of_birth" text,
	"official_email" text,
	"phone_number" text,
	"job_title" text,
	"docket_id" text,
	"department_id" text,
	"directorate" text,
	"unit" text,
	"employment_type" text,
	"employment_status" text DEFAULT 'active',
	"job_group" text,
	"salary_scale" text,
	"sub_county" text,
	"ward" text,
	"duty_station" text,
	"date_of_appointment" text,
	"contract_start_date" text,
	"contract_end_date" text,
	"supervisor_id" text,
	"supervisor_name" text,
	"qualifications" text DEFAULT '[]',
	"skills" text DEFAULT '[]',
	"emergency_contact" text DEFAULT '{}',
	"is_archived" bigint DEFAULT 0,
	"archive_reason" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP,
	"basic_salary" double precision DEFAULT 0,
	"house_allowance" double precision DEFAULT 0,
	"commuter_allowance" double precision DEFAULT 0,
	"other_allowances" double precision DEFAULT 0,
	"gross_salary" double precision DEFAULT 0,
	"net_salary" double precision DEFAULT 0,
	"statutory_deductions" double precision DEFAULT 0,
	"verification_status" text DEFAULT 'pending_verification',
	"verified_at" text,
	"verified_by" text,
	"verification_evidence" text,
	"bank_name" text,
	"bank_account_masked" text,
	"payroll_reference" text,
	"payment_status" text DEFAULT 'pending'
);
--> statement-breakpoint
CREATE TABLE "staff_attendance_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text,
	"staff_number" text,
	"staff_name" text,
	"docket_id" text,
	"duty_station" text,
	"log_date" text,
	"status" text DEFAULT 'present',
	"time_in" text,
	"time_out" text,
	"remarks" text,
	"recorded_by" text,
	"verification_status" text DEFAULT 'verified',
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "spatial_feature_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"feature_id" text,
	"photo_url" text,
	"caption" text,
	"stage" text,
	"latitude" double precision,
	"longitude" double precision,
	"elevation" double precision,
	"inspector_name" text,
	"captured_at" text DEFAULT CURRENT_TIMESTAMP,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "staff_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text,
	"document_title" text,
	"document_type" text,
	"document_reference" text,
	"file_url" text,
	"file_size_kb" bigint DEFAULT 0,
	"uploaded_by" text,
	"uploaded_at" text DEFAULT CURRENT_TIMESTAMP,
	"access_level" text DEFAULT 'confidential_hr'
);
--> statement-breakpoint
CREATE TABLE "staff_establishment" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"department_id" text,
	"position_title" text,
	"job_group" text,
	"approved_establishment" bigint DEFAULT 1,
	"filled_positions" bigint DEFAULT 0,
	"variance" bigint DEFAULT 0,
	"job_description" text,
	"minimum_qualifications" text,
	"status" text DEFAULT 'active',
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "service_infrastructure_assets" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"asset_code" text,
	"name" text,
	"category" text,
	"description" text,
	"department_id" text,
	"sub_county" text,
	"ward" text,
	"latitude" double precision,
	"longitude" double precision,
	"condition_status" text DEFAULT 'good',
	"operational_status" text DEFAULT 'operational',
	"maintenance_history" text DEFAULT '[]',
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "spatial_boundaries" (
	"id" text PRIMARY KEY NOT NULL,
	"boundary_level" text,
	"name" text,
	"code" text,
	"parent_name" text,
	"area_sq_km" double precision,
	"crs" text DEFAULT 'EPSG:4326',
	"geojson" text,
	"source" text,
	"is_verified" bigint DEFAULT 1,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "spatial_features" (
	"id" text PRIMARY KEY NOT NULL,
	"feature_ref" text,
	"name" text,
	"category" text,
	"sub_category" text,
	"docket_id" text,
	"sub_county" text,
	"ward" text,
	"geometry_type" text DEFAULT 'Point',
	"geojson" text,
	"latitude" double precision,
	"longitude" double precision,
	"linked_project_id" text,
	"linked_asset_id" text,
	"status" text DEFAULT 'active',
	"condition" text,
	"verification_status" text DEFAULT 'independently_verified',
	"verification_source" text DEFAULT 'County GIS Field Mapping Unit',
	"verified_by" text,
	"verified_at" text,
	"crs" text DEFAULT 'EPSG:4326',
	"metadata_json" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "spatial_import_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"filename" text,
	"file_format" text,
	"total_features" bigint,
	"valid_features" bigint,
	"invalid_features" bigint,
	"conflict_strategy" text,
	"imported_by" text,
	"summary_notes" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "training_cohorts" (
	"id" text PRIMARY KEY NOT NULL,
	"cohort_name" text,
	"track_id" text,
	"track_title" text,
	"venue_or_link" text,
	"start_date" text,
	"end_date" text,
	"instructor_name" text,
	"status" text DEFAULT 'scheduled',
	"enrolled_participants" text DEFAULT '[]',
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "uat_test_cases" (
	"id" text PRIMARY KEY NOT NULL,
	"test_case_code" text,
	"category" text,
	"module" text,
	"objective" text,
	"preconditions" text,
	"steps" text DEFAULT '[]',
	"expected_result" text,
	"actual_result" text,
	"status" text DEFAULT 'not_run',
	"severity" text DEFAULT 'medium',
	"priority" text DEFAULT 'p2',
	"assigned_tester_id" text,
	"assigned_tester_name" text,
	"execution_date" text,
	"evidence_attachment_ref" text,
	"comments" text,
	"history" text DEFAULT '[]',
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "training_programmes" (
	"id" text PRIMARY KEY NOT NULL,
	"training_code" text,
	"title" text,
	"description" text,
	"institution_provider" text,
	"category" text,
	"start_date" text,
	"end_date" text,
	"duration_days" bigint DEFAULT 1,
	"target_docket_id" text,
	"approved_budget_cost" double precision DEFAULT 0,
	"linked_vote_head" text,
	"status" text DEFAULT 'scheduled',
	"participants_list" text DEFAULT '[]',
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "user_feedback" (
	"id" text PRIMARY KEY NOT NULL,
	"feedback_number" text,
	"user_id" text,
	"user_name" text,
	"role_title" text,
	"department" text,
	"category" text,
	"rating" bigint,
	"narrative" text,
	"recommendation" text,
	"sentiment" text DEFAULT 'neutral',
	"reviewed_by_admin" bigint DEFAULT 0,
	"admin_response" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "docket_workspaces" (
	"id" text PRIMARY KEY NOT NULL,
	"docket_id" text,
	"layout_config" text DEFAULT '{}',
	"notification_rules" text DEFAULT '[]',
	"approval_chain" text DEFAULT '[]',
	"provisioned_version" bigint DEFAULT 1,
	"last_provisioned_at" text DEFAULT CURRENT_TIMESTAMP,
	"status" text DEFAULT 'active'
);
--> statement-breakpoint
CREATE TABLE "system_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "system_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"timestamp" text,
	"correlation_id" text,
	"level" text,
	"module" text,
	"error_code" text,
	"message" text,
	"context_json" text DEFAULT '{}',
	"user_id" text,
	"ip_address" text
);
--> statement-breakpoint
CREATE TABLE "system_maintenance_config" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text
);
--> statement-breakpoint
CREATE TABLE "system_releases" (
	"id" text PRIMARY KEY NOT NULL,
	"version" text,
	"build_number" text,
	"release_date" text,
	"release_type" text,
	"environment" text,
	"summary" text,
	"changes_json" text DEFAULT '[]',
	"rollback_plan" text,
	"migration_status" text,
	"status" text,
	"verified_by" text,
	"verification_checklist_json" text DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE "training_tracks" (
	"id" text PRIMARY KEY NOT NULL,
	"track_code" text,
	"role_group" text,
	"title" text,
	"description" text,
	"target_audience" text,
	"duration_hours" double precision,
	"modules" text DEFAULT '[]',
	"learning_objectives" text DEFAULT '[]',
	"assessment_criteria" text DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE "hr_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"request_number" text,
	"staff_id" text,
	"staff_name" text,
	"national_id" text,
	"docket_id" text,
	"department_id" text,
	"request_type" text,
	"subject" text,
	"description" text,
	"urgency" text DEFAULT 'normal',
	"status" text DEFAULT 'pending',
	"reviewer_id" text,
	"reviewer_name" text,
	"decision_date" text,
	"remarks" text,
	"attachment_url" text,
	"created_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "ai_knowledge_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"document_code" text,
	"title" text,
	"category" text,
	"docket_id" text,
	"file_url" text,
	"summary" text,
	"extracted_text" text,
	"key_entities" text DEFAULT '[]',
	"access_roles" text DEFAULT '["governor","cecm","chief_officer","sys_admin","auditor"]',
	"indexing_status" text DEFAULT 'indexed',
	"uploaded_by" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "notification_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"rule_name" text,
	"event_type" text,
	"docket_id" text,
	"trigger_condition" text DEFAULT '*',
	"recipient_strategy" text,
	"specific_role" text,
	"title_template" text,
	"message_template" text,
	"priority" text DEFAULT 'medium',
	"delivery_channels" text DEFAULT '["in_app"]',
	"is_active" bigint DEFAULT 1,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "project_progress_updates" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text,
	"docket_id" text,
	"reported_by_id" text,
	"reported_by_name" text,
	"reporting_period" text,
	"progress_percentage" double precision,
	"work_completed" text,
	"milestone_id" text,
	"challenges" text,
	"risks" text,
	"required_intervention" text,
	"evidence_urls" text DEFAULT '[]',
	"verified_location" text,
	"status_at_update" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "staff_service_history" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text,
	"staff_number" text,
	"event_type" text,
	"event_date" text,
	"effective_date" text,
	"title" text,
	"description" text,
	"previous_value" text,
	"new_value" text,
	"is_confidential" bigint DEFAULT 0,
	"recorded_by" text,
	"recorder_name" text,
	"reference_letter_number" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"national_id_or_payroll" text,
	"full_name" text,
	"email" text,
	"role" text,
	"designation" text,
	"docket_id" text,
	"department_id" text,
	"password_hash" text,
	"salt" text,
	"phone" text,
	"is_active" bigint DEFAULT 1,
	"last_login_at" text,
	"created_at" text DEFAULT CURRENT_TIMESTAMP,
	"updated_at" text DEFAULT CURRENT_TIMESTAMP,
	"sub_county" text,
	"ward" text,
	"assigned_project_id" text,
	"invitation_token" text,
	"invitation_expires_at" text,
	"invitation_status" text DEFAULT 'active',
	"must_change_password" bigint DEFAULT 0,
	"created_by_user_id" text,
	"appointment_letter_ref" text,
	"invitation_token_hash" text,
	"activated_at" text,
	"hr_scope" text
);
--> statement-breakpoint
CREATE TABLE "workflow_transitions" (
	"id" text PRIMARY KEY NOT NULL,
	"record_id" text,
	"record_type" text,
	"docket_id" text,
	"from_status" text,
	"to_status" text,
	"action_name" text,
	"performed_by_id" text,
	"performed_by_name" text,
	"performed_by_role" text,
	"comments" text,
	"timestamp" text DEFAULT CURRENT_TIMESTAMP
);

*/