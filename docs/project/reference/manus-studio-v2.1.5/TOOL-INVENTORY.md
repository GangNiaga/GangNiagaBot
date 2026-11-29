# Report tool inventory ? discovery evidence only

Source: Manus Studio report v2.1.5.0 ?7.3?7.6. Names below are reported reference operations, NOT GANGNIAGA tool IDs, installed connectors or authorization to invoke vendor APIs. Parenthesized entries denote primitives or host operations where specified. MEX-01 must reconcile with exact source and complete the remaining native computer, skill recorder, IPC and utility operation inventories using the retained report and raw REA evidence. Original report is authoritative for exact names/semantics. Implement equivalent lawful behavior via existing owning adapters and append atomic tickets only when needed.

## Data APIs (MWF-01.6)

| Provider | Reference operations |
|---|---|
| Figma | `figma_list_team_folders`, `figma_list_folder_files`, `figma_get_file`, `figma_get_nodes` |
| GitHub | `github_list_issues`, `github_get_issue`, `github_list_pull_requests`, `github_get_pull_request` |
| Gmail | `gmail_list_messages`, `gmail_get_message` |
| Google Ads | `google_ads_list_customers`, `google_ads_list_campaigns`, `google_ads_get_campaign`, `google_ads_run_gaql_search`, `google_ads_get_field_metadata` |
| Google Calendar | `google_calendar_list_calendars`, `google_calendar_list_events`, `google_calendar_get_event` |
| Google Drive | `google_drive_list_files`, `google_drive_get_file`, `google_drive_get_start_cursor`, `google_drive_list_changes` |
| Instagram | `instagram_get_account`, `instagram_list_media`, `instagram_get_media`, `instagram_get_media_insights` |
| Meta Creators | `meta_creators_list_pages`, `meta_creators_search` |
| Meta Marketing | `meta_ads_list_accounts`, `meta_ads_list_campaigns`, `meta_ads_get_campaign`, `meta_ads_get_insights` |
| Microsoft Calendar | `outlook_calendar_list_calendars`, `outlook_calendar_list_events`, `outlook_calendar_get_event` |
| Microsoft Outlook | `outlook_mail_list_messages`, `outlook_mail_search_messages`, `outlook_mail_get_message` |
| OneDrive Business | `onedrive_business_list_drives`, `onedrive_business_list_children`, `onedrive_business_search`, `onedrive_business_get_item` |
| OneDrive Personal | `onedrive_personal_list_children`, `onedrive_personal_search`, `onedrive_personal_get_item` |
| Shopify | `shopify_list_products`, `shopify_get_product` |

Listed operations: 47. Enforce read-only at execution, not only from tool annotation. For each provider record official API, authorization, version, scope, cursor semantics, limits, unavailable behavior and real acceptance.

## Explicit names from report ?7.3?7.5

| Add-on | Owning task | Reference operations |
|---|---|---|
| manus-workflow | MWF-01.1?3 | `run`, `_start`, `_cancel`, `(agent)`, `(parallel)`, `(log)` |
| manus-triggers | MWF-01.4?6 | `create_trigger`, `create_script_trigger`, `update_trigger`, `set_trigger_enabled`, `list_triggers`, `delete_trigger`, `get_trigger`, `list_events`, `list_event_options`, `list_executions`, `get_execution`, `list_data_apis`, `dry_run_script`, `dry_run_entry`, `preview_schedule` |
| manus-slides | MCR-01.6 | `get_template`, `init_slides`, `generate_image_slide`, `generate_fast_cheap_image`, `organize_slides`, `write_notes`, `present`, `export`, `attach_slides` |
| manus-tasks | MAD-01.4 | `get_access`, `create_task`, `update_task`, `list_tasks`, `send_task_message`, `list_task_messages`, `upload_file`, `create_project`, `update_project`, `list_projects` |
| manus-storage | MAD-01.5 | `create`, `receive`, `inspect` |
| manus-trip | MBS-01.2 | `search_flights`, `search_hotels`, `search_attractions`, `show_results` |
| manus-shopping | MBS-01.1 | `search_catalog`, `get_product`, `show_results`, `prepare_checkout`, `show_offers`, `(detect_store_links)` |
| manus-homemaster | MBS-01.3 | `find_services`, `check_area`, `find_times`, `get_quote`, `request_booking`, `cancel_booking`, `move_booking`, `booking_status` |

For the 12 add-ons unsupported on Windows, see RESEARCH.md. These are assessment candidates, not installed capabilities. No proprietary endpoint calls, credential extraction, hidden capture, payment or data access authorized.

## Video and developer operation trace (?7.1?7.2)

| Reference scope | Owning tickets | Report names |
|---|---|---|
| Video model-visible | MCR-01.1?4 | `get_status`, `manage_projects`, `editor_update_project`, `get_timeline`, `list_timelines`, `create_timeline`, `rename_timeline`, `delete_timeline`, `get_media`, `inspect`, `import_media`, `edit_timeline`, `export_project`, `transcribe_media`, `import_transcripts` |
| Video host-callable | MCR-01.1?4 | `prepare_video_editor`, `add_media_to_video_editor`, `_resume_export`, `_cancel_export`, `_resume_transcription`, `_cancel_transcription` |
| Webdev model-visible | MDV-01.1?6 | `webdev.search_game_assets`, `webdev.access_game_assets`, `webdev.init_project`, `webdev.attach_project`, `webdev.request_secrets`, `webdev.manus_git`, `webdev.config`, `webdev.shopify` |
| Webdev host-callable | MDV-01.1?6 | `_resume_publish`, `_execute_operation`, `_resolve_local_preview`, `_resource_file_edit_completed`, `_eval_confirm_publish`, `_eval_confirm_blueprint`, `_eval_submit_secrets`, `_after_git_operation`, `_reconcile_runtime`, `_async_output`, `_run_start`, `_context_compaction`, `_context_snip` |

Host-callable entries are reference lifecycle requirements, not public tools to expose to models.
