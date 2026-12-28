"""Error codes, limits and identifiers the API description gives only as text."""

from typing import get_args

from ._checks import USAGE_MAX_LIMIT
from .admin_site_domains import (
    SITE_RULE_DNS_UNEXPECTED,
    SITE_RULE_MAIL_ADDRESS,
    SITE_RULE_MAIL_BLOCKLIST_NORDSPAM,
    SITE_RULE_MAIL_BLOCKLIST_PSBL,
    SITE_RULE_MAIL_ENCRYPTION,
    SITE_RULE_MAIL_FORWARD_DNS,
    SITE_RULE_MAIL_REVERSE_DNS,
    SITE_RULE_REGISTRATION_EXPIRING,
    SITE_RULE_TLS_EXPIRING,
    SITE_RULE_TLS_EXPIRING_SOON,
    SITE_RULE_TLS_INVALID,
    SITE_RULE_UPTIME_DOWN,
    SITE_RULE_UPTIME_SLOW,
    SiteFindingRule,
)

__all__ = [
    "DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE",
    "DURABLE_JOB_NOT_RETRYABLE_CODE",
    "DURABLE_JOB_NOT_CANCELLABLE_CODE",
    "SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE",
    "ACCESS_LOG_HOUR_INVALID_CODE",
    "ADMIN_USER_ROLE_TENANT_ADMIN",
    "ADMIN_USER_ROLE_TENANT_ANALYST",
    "ADMIN_USER_ROLE_TENANT_INGEST_MANAGER",
    "ADMIN_USER_ROLE_TENANT_OWNER",
    "APP_AUDIT_REPLAY_CHANGED_CODE",
    "APP_SERVER_CREDENTIAL_LIMIT_CODE",
    "APP_USAGE_METER_LIMIT_CODE",
    "AUTH_DOMAIN_BUSY_CODE",
    "AUTH_DOMAIN_CONFLICT_CODE",
    "AUTH_DOMAIN_IMAGE_OVERRIDE_ACTIVE_CODE",
    "AUTH_DOMAIN_IMAGE_OVERRIDE_INVALID_CODE",
    "AUTH_DOMAIN_IMAGE_OVERRIDE_NOT_FOUND_CODE",
    "AUTH_DOMAIN_IMAGE_OVERRIDE_SPENT_CODE",
    "AUTH_DOMAIN_LIMIT_REACHED_CODE",
    "OAUTH_PURPOSE_PROTECTED_DOMAINS",
    "OAUTH_PURPOSE_SITE_INSIGHTS",
    "OAUTH_PURPOSE_TELEMETRY",
    "AUTH_DOMAIN_NOT_BOUND_CODE",
    "AUTH_DOMAIN_PAUSED_CODE",
    "AUTH_DOMAIN_RETIRED_CODE",
    "AUTH_DOMAIN_RETIRING_CODE",
    "AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE",
    "AUTH_DOMAIN_SLOT_UNINSTALLED_CODE",
    "AUTH_DOMAIN_UNAVAILABLE_CODE",
    "AUTH_DOMAIN_UNVERIFIED_CODE",
    "BUCKET_NOT_DECLARED_CODE",
    "BUCKET_OBJECT_NOT_FOUND_CODE",
    "BUCKET_OPERATION_REFUSED_CODE",
    "BUCKET_RESTORE_NOT_CONFIRMED_CODE",
    "COMPANY_DOMAIN_NAME_INVALID_CODE",
    "COMPANY_DOMAIN_NOT_FOUND_CODE",
    "COMPANY_DOMAIN_PLATFORM_NAME_CODE",
    "COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE",
    "COMPANY_DOMAIN_SCOPE_INVALID_CODE",
    "CONFIRM_REQUIRED_CODE",
    "DATABASE_EXPORT_NOT_FOUND_CODE",
    "DATABASE_EXPORT_REFUSED_CODE",
    "DATABASE_RESTORE_NOT_CONFIRMED_CODE",
    "DATABASE_RESTORE_NOT_FOUND_CODE",
    "DATABASE_RESTORE_REFUSED_CODE",
    "DOMAIN_CHECK_UNAVAILABLE_CODE",
    "DOMAIN_HOLDERS_UNAVAILABLE_CODE",
    "DOMAIN_IN_USE_CODE",
    "DOMAIN_NOT_HELD_CODE",
    "DOMAIN_PROOF_MISSING_CODE",
    "DOMAIN_PROTECTED_CODE",
    "DOMAIN_RELEASE_REASON_REQUIRED_CODE",
    "DOMAIN_RELEASE_UNAVAILABLE_CODE",
    "DOMAIN_ROUTE_UNKNOWN_CODE",
    "DOMAIN_TAKEOVER_REFUSED_CODE",
    "ENVIRONMENT_LIMIT_REACHED_CODE",
    "HOSTING_CONFLICT_CODE",
    "INVALID_BUCKET_RESTORE_REQUEST_CODE",
    "INVALID_BUCKET_VERSION_QUERY_CODE",
    "INVALID_LIMIT_CODE",
    "INVALID_LOG_HISTORY_RANGE_CODE",
    "INVALID_SCHEDULE_KEY_CODE",
    "INVALID_SCHEDULE_RUN_CODE",
    "INVALID_USAGE_RANGE_CODE",
    "INVALID_USAGE_SPEED_CODE",
    "LINKED_SITE_CHANGED_CODE",
    "ENVIRONMENT_HOLDS_DIRECTORY_STORE_CODE",
    "PROJECT_HOLDS_DIRECTORY_STORE_CODE",
    "LOGIN_ADDRESS_HELD_CODE",
    "LOG_HISTORY_RANGE_TOO_LONG_CODE",
    "LOG_HISTORY_TOO_OLD_CODE",
    "NOT_PER_ORGANISATION_DATABASE_CODE",
    "NOT_PROVISIONED_CODE",
    "NO_DATABASE_CODE",
    "ORG_DATABASE_NOT_READY_CODE",
    "PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE",
    "PROTECTED_DOMAIN_NAME_INVALID_CODE",
    "PROTECTED_DOMAIN_NOT_FOUND_CODE",
    "PROTECTED_DOMAIN_RANKING_CODE",
    "REMOVAL_NOT_CONFIRMED_CODE",
    "SAVED_SITE_REPORT_LIMIT_CODE",
    "SAVED_SITE_REPORT_NAME_TAKEN_CODE",
    "SCOPE_TEMPLATE_HOSTING_CAMPAIGN_RENDER",
    "SCOPE_TEMPLATE_HOSTING_EMAIL_DELIVERY",
    "SCOPE_TEMPLATE_HOSTING_PANEL_READ",
    "SCOPE_TEMPLATE_SITE_AI_READ",
    "SCOPE_TEMPLATE_SITE_INSIGHTS_READ",
    "SITE_ANALYTICS_CONNECTION_NOT_FOUND_CODE",
    "SITE_ANALYTICS_PROPERTY_INVALID_CODE",
    "SITE_AUDIT_PAGES_DEFAULT_LIMIT",
    "SITE_AUDIT_PAGES_MAX_LIMIT",
    "SITE_CAMPAIGN_LINKS_MAX",
    "SITE_CAMPAIGN_LINK_LIMIT_CODE",
    "SITE_CAMPAIGN_LINK_TAKEN_CODE",
    "SITE_CHECK_RULE_IDS",
    "SITE_CHOICE_REQUIRED_CODE",
    "SITE_DEFAULT_NOTIFY_POSITION",
    "SITE_DOMAIN_NOT_VERIFIED_CODE",
    "SITE_INDEXNOW_DOMAIN_UNVERIFIED_CODE",
    "SITE_INDEXNOW_KEY_UNVERIFIED_CODE",
    "SITE_INDEXNOW_LIMIT_CODE",
    "SITE_INDEXNOW_NOT_ENABLED_CODE",
    "SITE_INDEXNOW_URLS_INVALID_CODE",
    "SITE_INSIGHTS_EXPORT_SCHEMA",
    "SITE_INSIGHTS_EXPORT_SEARCH_METRICS_MAX_LIMIT",
    "SITE_INSIGHTS_TASK_ACCESS_LOGS",
    "SITE_INSIGHTS_TASK_AUDITS",
    "SITE_INSIGHTS_TASK_CHECKS",
    "SITE_INSIGHTS_TASK_SEARCH_IMPORTS",
    "SITE_INSIGHTS_TASK_SEARCH_POOL",
    "SITE_INSIGHTS_TASK_WEB_DATA",
    "SITE_INSIGHTS_TASK_WEB_GRAPH",
    "SITE_KEYWORD_DEMAND_SOURCE_BING",
    "SITE_KEYWORD_LIST_LIMIT_CODE",
    "SITE_KEYWORD_LIST_NOT_FOUND_CODE",
    "SITE_LIGHTHOUSE_MAX_EXTRA_PAGES",
    "SITE_LIGHTHOUSE_PAGE_NOT_EXTRA_CODE",
    "SITE_MAX_SAVED_REPORTS",
    "SITE_MAX_TRACKED_KEYWORDS",
    "SITE_NEXT_ACTIONS_MAX",
    "SITE_NEXT_ACTION_CERTIFICATE",
    "SITE_NEXT_ACTION_CONNECT_SEARCH",
    "SITE_NEXT_ACTION_FINDING",
    "SITE_NEXT_ACTION_FIRST_AUDIT_PENDING",
    "SITE_NEXT_ACTION_OUTAGE",
    "SITE_NEXT_ACTION_PLACE_AUDIT",
    "SITE_NEXT_ACTION_PLACE_FINDING",
    "SITE_NEXT_ACTION_PLACE_OWNERSHIP",
    "SITE_NEXT_ACTION_PLACE_PAGE",
    "SITE_NEXT_ACTION_PLACE_SEARCH_SETTINGS",
    "SITE_NEXT_ACTION_PLACE_UPTIME",
    "SITE_NEXT_ACTION_RECONNECT_SEARCH",
    "SITE_NEXT_ACTION_VERIFY",
    "SITE_NOT_CHECKED_AUDIT",
    "SITE_NOT_CHECKED_SEARCH",
    "SITE_NOT_CHECKED_UPTIME",
    "SITE_PAGE_NOT_ON_DOMAIN_CODE",
    "SITE_PAGE_NOT_READ_CODE",
    "SITE_PAGE_RECHECK_LIMIT_CODE",
    "SITE_PAGE_RECHECK_READ_LIMIT",
    "SITE_RANKINGS_DAYS_INVALID_CODE",
    "SITE_RANKINGS_DEFAULT_DAYS",
    "SITE_RANKINGS_MAX_DAYS",
    "SITE_RANK_COUNTRY_ALL",
    "SITE_RANK_DEVICE_ALL",
    "SITE_RANK_DEVICE_DESKTOP",
    "SITE_RANK_DEVICE_MOBILE",
    "SITE_RANK_DEVICE_TABLET",
    "SITE_RULE_IDS",
    "SITE_SEARCH_CONNECTION_NOT_FOUND_CODE",
    "SITE_SEARCH_IMPACT_DEFAULT_DAYS",
    "SITE_SEARCH_IMPACT_MAX_DAYS",
    "SITE_SEARCH_IMPACT_MIN_DAYS",
    "SITE_SEARCH_INSPECTION_LIMIT_CODE",
    "SITE_SEARCH_INSPECTION_NOT_CONNECTED_CODE",
    "SITE_SEARCH_INSPECTION_URL_INVALID_CODE",
    "SITE_SEARCH_NOT_CONFIGURED_CODE",
    "SITE_SEARCH_POOL_MIN_CONTRIBUTORS",
    "SITE_SEARCH_POOL_MIN_IMPRESSIONS",
    "SITE_SEARCH_POOL_NOT_JOINED_CODE",
    "SITE_SEARCH_POOL_QUERIES_DEFAULT_LIMIT",
    "SITE_SEARCH_POOL_QUERIES_MAX_LIMIT",
    "SITE_SEARCH_POOL_QUERY_INVALID_CODE",
    "SITE_SEARCH_POOL_SEARCH_MAX_LENGTH",
    "SITE_SEARCH_POOL_SETTING_INVALID_CODE",
    "SITE_SEARCH_POOL_SITE_BOUND_CODE",
    "SITE_SEARCH_POOL_TERMS_VERSION",
    "SITE_SEARCH_POOL_WINDOW_DAYS",
    "SITE_SEARCH_RETRY_NOT_FAILING_CODE",
    "SITE_SEARCH_VALUE_DEFAULT_DAYS",
    "SITE_SEARCH_VALUE_MAX_DAYS",
    "SITE_SEARCH_VALUE_MAX_GOALS",
    "SITE_SEARCH_VALUE_PAGES",
    "SITE_TRACKED_KEYWORD_DUPLICATE_CODE",
    "SITE_TRACKED_KEYWORD_INVALID_CODE",
    "SITE_TRACKED_KEYWORD_LIMIT_CODE",
    "SITE_TRACKED_KEYWORD_NOT_FOUND_CODE",
    "SITE_TRAFFIC_OTHER_KEY",
    "SITE_WEB_PAGE_SOURCE_SITEMAP",
    "SITE_WEB_PAGE_SOURCE_WAYBACK",
    "TELEMETRY_DEFAULT_TIME",
    "USAGE_DEFAULT_LIMIT",
    "USAGE_MAX_LIMIT",
    "AdminUserRoleSlug",
]


# Auth project hosting
# Problem codes the app write routes answer with (409).
APP_USAGE_METER_LIMIT_CODE = "app_usage_meter_limit"
"""A usage batch that would register a meter past the app's 32; nothing in the batch is stored."""
APP_SERVER_CREDENTIAL_LIMIT_CODE = "app_server_credential_limit"
"""A server credential past the app's limit."""
APP_AUDIT_REPLAY_CHANGED_CODE = "app_audit_replay_changed"
"""A replayed audit event id with other content; the batch is rolled back."""

# Company domains
# 422: the name is not a full domain name.
COMPANY_DOMAIN_NAME_INVALID_CODE = "company_domain_name_invalid"
# 422: the name is a shared ending such as co.za, which nobody owns.
COMPANY_DOMAIN_PUBLIC_SUFFIX_CODE = "company_domain_public_suffix"
# 422: the name is one of Custd's own.
COMPANY_DOMAIN_PLATFORM_NAME_CODE = "company_domain_platform_name"
# 422: the scope is neither domain nor name.
COMPANY_DOMAIN_SCOPE_INVALID_CODE = "company_domain_scope_invalid"
# 404: the company has no such domain.
COMPANY_DOMAIN_NOT_FOUND_CODE = "company_domain_not_found"
# 409: the company's own record is not found in DNS now; nothing was taken.
DOMAIN_PROOF_MISSING_CODE = "domain_proof_missing"
# 409: another company holds names under the domain and none can be taken now.
DOMAIN_TAKEOVER_REFUSED_CODE = "domain_takeover_refused"

# Domain releases
# 409: the name's DNS still sends traffic, mail or sign-ins here; nothing was released.
DOMAIN_IN_USE_CODE = "domain_in_use"
# 503: the name's DNS could not be read; nothing was released.
DOMAIN_ROUTE_UNKNOWN_CODE = "domain_route_unknown"
# 404: the company holds no part of the name.
DOMAIN_NOT_HELD_CODE = "domain_not_held"
# 400: a release needs a reason.
DOMAIN_RELEASE_REASON_REQUIRED_CODE = "domain_release_reason_required"
# 503: a surface could not say who holds the name; retry.
DOMAIN_HOLDERS_UNAVAILABLE_CODE = "domain_holders_unavailable"
# 503: a surface could not release its holding; retry to finish the release.
DOMAIN_RELEASE_UNAVAILABLE_CODE = "domain_release_unavailable"

# Protected domains
# 404: staff do not protect the name, so a removal is already done.
PROTECTED_DOMAIN_NOT_FOUND_CODE = "protected_domain_not_found"
# 409: only the ranking protects the name, so staff cannot remove it.
PROTECTED_DOMAIN_RANKING_CODE = "protected_domain_ranking"
# 422: the name cannot be protected.
PROTECTED_DOMAIN_NAME_INVALID_CODE = "protected_domain_name_invalid"
# 404: the exception does not exist or was withdrawn.
PROTECTED_DOMAIN_EXCEPTION_NOT_FOUND_CODE = "protected_domain_exception_not_found"
# 422 on a customer surface: the domain is protected.
DOMAIN_PROTECTED_CODE = "domain_protected"
# 503 on a customer surface: the domain could not be checked.
DOMAIN_CHECK_UNAVAILABLE_CODE = "domain_check_unavailable"

# Site ai
SCOPE_TEMPLATE_SITE_AI_READ = "site-ai-read"

# Site campaign links
# A 409 on create_campaign_link: the domain already has an active link with this tagged URL.
SITE_CAMPAIGN_LINK_TAKEN_CODE = "site_campaign_link_taken"
# A 409 on create_campaign_link: the domain keeps its maximum of active links; archive one first.
SITE_CAMPAIGN_LINK_LIMIT_CODE = "site_campaign_link_limit"
# How many active campaign links one domain keeps.
SITE_CAMPAIGN_LINKS_MAX = 500

# Site domains
# Problem codes a caller branches on through RequestError.code.
# A 409 on request_audit: the tenant has not yet proven control of the domain.
SITE_DOMAIN_NOT_VERIFIED_CODE = "site_domain_not_verified"
# A 409 on connect_search: this deployment has no account or key for the provider.
SITE_SEARCH_NOT_CONFIGURED_CODE = "site_search_not_configured"
# A 404 on disconnect_search: the domain is not connected to that provider.
SITE_SEARCH_CONNECTION_NOT_FOUND_CODE = "site_search_connection_not_found"
# A 400 on get_page_facts, request_page_recheck or check_page: the URL is not on the domain's host.
SITE_PAGE_NOT_ON_DOMAIN_CODE = "site_page_not_on_domain"
# A 404 on get_page_facts: no audit or recheck has read the page yet; request_page_recheck reads it.
SITE_PAGE_NOT_READ_CODE = "site_page_not_read"
# A 429 on request_page_recheck: the domain has used its hourly page rechecks.
SITE_PAGE_RECHECK_LIMIT_CODE = "site_page_recheck_limit"
# How many rechecks list_page_rechecks reads in one call.
SITE_PAGE_RECHECK_READ_LIMIT = 30
# A 422 on create without a siteUuid: no one Site holds the host; name the Site.
SITE_CHOICE_REQUIRED_CODE = "site_choice_required"
# A 400 on request_search_inspection: the URL is not an http(s) URL on the domain's host.
SITE_SEARCH_INSPECTION_URL_INVALID_CODE = "site_search_inspection_url_invalid"
# A 409 on request_search_inspection: the domain is unverified or not connected to Google.
SITE_SEARCH_INSPECTION_NOT_CONNECTED_CODE = "site_search_inspection_not_connected"
# A 429 on request_search_inspection: the tenant has used its daily URL inspections.
SITE_SEARCH_INSPECTION_LIMIT_CODE = "site_search_inspection_limit"
# A 409 on enable_indexnow: the domain is not verified.
SITE_INDEXNOW_DOMAIN_UNVERIFIED_CODE = "site_indexnow_domain_unverified"
# A 409 on verify_indexnow or submit_indexnow: IndexNow is not enabled for the domain.
SITE_INDEXNOW_NOT_ENABLED_CODE = "site_indexnow_not_enabled"
# A 409 on submit_indexnow: the key file is not yet verified.
SITE_INDEXNOW_KEY_UNVERIFIED_CODE = "site_indexnow_key_unverified"
# A 400 on submit_indexnow: urls must be 1 to 100 distinct http(s) URLs on the domain's host.
SITE_INDEXNOW_URLS_INVALID_CODE = "site_indexnow_urls_invalid"
# A 429 on submit_indexnow: the tenant has used its daily IndexNow URLs.
SITE_INDEXNOW_LIMIT_CODE = "site_indexnow_limit"
# A 400 on set_lighthouse_pages: a page is not on the domain's host, or is its home page.
SITE_LIGHTHOUSE_PAGE_NOT_EXTRA_CODE = "site_lighthouse_page_not_extra"
# A 409 on save_report or replace_saved_report: the domain already has a report with this name.
SAVED_SITE_REPORT_NAME_TAKEN_CODE = "saved_site_report_name_taken"
# A 409 on save_report: the domain already keeps its maximum of saved reports.
SAVED_SITE_REPORT_LIMIT_CODE = "saved_site_report_limit"
# A 404 on delete_keyword_list or get_keyword_clusters: the Site has no list of that name.
SITE_KEYWORD_LIST_NOT_FOUND_CODE = "site_keyword_list_not_found"
# A 409 on save_keyword_list: the Site already keeps its maximum of keyword lists.
SITE_KEYWORD_LIST_LIMIT_CODE = "site_keyword_list_limit"
# A 400 on replay_access_log_hour: not the start of a finished UTC hour within the last 28 days.
ACCESS_LOG_HOUR_INVALID_CODE = "access_log_hour_invalid"
# A 400 on track_keyword or update_tracked_keyword: the keyword, country, device or position is invalid.
SITE_TRACKED_KEYWORD_INVALID_CODE = "site_tracked_keyword_invalid"
# A 409 on track_keyword: the Site already tracks its maximum of keywords.
SITE_TRACKED_KEYWORD_LIMIT_CODE = "site_tracked_keyword_limit"
# A 409 on track_keyword: the domain already tracks this keyword in this country and device.
SITE_TRACKED_KEYWORD_DUPLICATE_CODE = "site_tracked_keyword_duplicate"
# A 404 on update_tracked_keyword or untrack_keyword: the domain does not track this keyword.
SITE_TRACKED_KEYWORD_NOT_FOUND_CODE = "site_tracked_keyword_not_found"
# A 400 on get_rankings: days must be 1 to 90.
SITE_RANKINGS_DAYS_INVALID_CODE = "site_rankings_days_invalid"
# A 403 on list_search_pool_queries: the tenant has not joined the shared search pool.
SITE_SEARCH_POOL_NOT_JOINED_CODE = "site_search_pool_not_joined"
# A 403 on any search pool call from a credential bound to one Site.
SITE_SEARCH_POOL_SITE_BOUND_CODE = "site_search_pool_site_bound"
# A 400 on set_search_pool: joined must be true or false.
SITE_SEARCH_POOL_SETTING_INVALID_CODE = "site_search_pool_setting_invalid"
# A 400 on list_search_pool_queries: search is at most 100 characters and limit 1 to 200.
SITE_SEARCH_POOL_QUERY_INVALID_CODE = "site_search_pool_query_invalid"
# A 409 on retry_search_import: only a failing connection can be retried; reconnect a revoked one.
SITE_SEARCH_RETRY_NOT_FAILING_CODE = "site_search_retry_not_failing"
# A 400 on connect_analytics: propertyId is not a GA4 property's numeric ID (or properties/ID).
SITE_ANALYTICS_PROPERTY_INVALID_CODE = "site_analytics_property_invalid"
# A 404 on disconnect_analytics: the domain is not connected to GA4.
SITE_ANALYTICS_CONNECTION_NOT_FOUND_CODE = "site_analytics_connection_not_found"
SITE_RULE_IDS: tuple[SiteFindingRule, ...] = get_args(SiteFindingRule)
# The rules the scheduled uptime and TLS checks own; an audit leaves their findings alone.
SITE_CHECK_RULE_IDS: tuple[str, ...] = (
    SITE_RULE_UPTIME_DOWN,
    SITE_RULE_UPTIME_SLOW,
    SITE_RULE_TLS_INVALID,
    SITE_RULE_TLS_EXPIRING,
    SITE_RULE_TLS_EXPIRING_SOON,
    SITE_RULE_REGISTRATION_EXPIRING,
    SITE_RULE_DNS_UNEXPECTED,
    SITE_RULE_MAIL_ADDRESS,
    SITE_RULE_MAIL_ENCRYPTION,
    SITE_RULE_MAIL_REVERSE_DNS,
    SITE_RULE_MAIL_FORWARD_DNS,
    SITE_RULE_MAIL_BLOCKLIST_NORDSPAM,
    SITE_RULE_MAIL_BLOCKLIST_PSBL,
)

# Site export
# The export document's schema; a reader checks it before reading the rest.
SITE_INSIGHTS_EXPORT_SCHEMA = "custd.site-insights-export.v1"
# The most search metric rows one export_search_metrics page holds, and its default.
SITE_INSIGHTS_EXPORT_SEARCH_METRICS_MAX_LIMIT = 10000

# Site insights
# How many extra pages beyond the home page a domain may run Lighthouse on.
SITE_LIGHTHOUSE_MAX_EXTRA_PAGES = 5
# list_audit_pages paging: the server returns 50 pages by default and at most 200.
SITE_AUDIT_PAGES_DEFAULT_LIMIT = 50
SITE_AUDIT_PAGES_MAX_LIMIT = 200
# How many saved reports a domain keeps.
SITE_MAX_SAVED_REPORTS = 20

# Site next actions
# A next-actions read returns at most this many actions.
SITE_NEXT_ACTIONS_MAX = 3
# The kinds of SiteNextAction, in the order Custd ranks them.
SITE_NEXT_ACTION_VERIFY = "verify"
SITE_NEXT_ACTION_OUTAGE = "outage"
SITE_NEXT_ACTION_CERTIFICATE = "certificate"
SITE_NEXT_ACTION_RECONNECT_SEARCH = "reconnect-search"
SITE_NEXT_ACTION_FINDING = "finding"
SITE_NEXT_ACTION_FIRST_AUDIT_PENDING = "first-audit-pending"
SITE_NEXT_ACTION_CONNECT_SEARCH = "connect-search"
# Where an action is done.
SITE_NEXT_ACTION_PLACE_OWNERSHIP = "ownership"
SITE_NEXT_ACTION_PLACE_UPTIME = "uptime"
SITE_NEXT_ACTION_PLACE_SEARCH_SETTINGS = "search-settings"
SITE_NEXT_ACTION_PLACE_AUDIT = "audit"
SITE_NEXT_ACTION_PLACE_FINDING = "finding"
SITE_NEXT_ACTION_PLACE_PAGE = "page"
# What Custd cannot check yet.
SITE_NOT_CHECKED_UPTIME = "uptime"
SITE_NOT_CHECKED_AUDIT = "audit"
SITE_NOT_CHECKED_SEARCH = "search"
# The producer provisioning template of the tenant-wide, read-only next-actions credential.
SCOPE_TEMPLATE_SITE_INSIGHTS_READ = "site-insights-read"

# Site rankings
# Country and device "all" track every country or device; a country is otherwise an ISO 3166-1
# alpha-3 code such as zaf.
SITE_RANK_COUNTRY_ALL = "all"
SITE_RANK_DEVICE_ALL = "all"
SITE_RANK_DEVICE_DESKTOP = "desktop"
SITE_RANK_DEVICE_MOBILE = "mobile"
SITE_RANK_DEVICE_TABLET = "tablet"
SITE_MAX_TRACKED_KEYWORDS = 50
SITE_DEFAULT_NOTIFY_POSITION = 10
SITE_RANKINGS_DEFAULT_DAYS = 28
SITE_RANKINGS_MAX_DAYS = 90

# Site search pool
SITE_SEARCH_POOL_QUERIES_DEFAULT_LIMIT = 50
SITE_SEARCH_POOL_QUERIES_MAX_LIMIT = 200
SITE_SEARCH_POOL_SEARCH_MAX_LENGTH = 100
# A pooled query needs this many contributing tenants and impressions over the window.
SITE_SEARCH_POOL_MIN_CONTRIBUTORS = 5
SITE_SEARCH_POOL_MIN_IMPRESSIONS = 100
SITE_SEARCH_POOL_WINDOW_DAYS = 28
# The shared search pool terms version current when this SDK was released
# (https://custd.com/docs/terms/shared-search-pool/). Joining is the organisation's consent, so the
# caller names the version it accepts; prefer the live SearchPoolSetting.termsVersion, since this
# constant goes stale when the terms change.
SITE_SEARCH_POOL_TERMS_VERSION = "2026-11-18"

# Site search value
SITE_SEARCH_IMPACT_DEFAULT_DAYS = 28
SITE_SEARCH_IMPACT_MIN_DAYS = 7
SITE_SEARCH_IMPACT_MAX_DAYS = 90
SITE_SEARCH_VALUE_DEFAULT_DAYS = 28
SITE_SEARCH_VALUE_MAX_DAYS = 90
SITE_SEARCH_VALUE_MAX_GOALS = 5
SITE_SEARCH_VALUE_PAGES = 50

# Site tasks
SITE_INSIGHTS_TASK_CHECKS = "site-checks"
SITE_INSIGHTS_TASK_AUDITS = "site-audits"
SITE_INSIGHTS_TASK_SEARCH_IMPORTS = "site-search-imports"
SITE_INSIGHTS_TASK_WEB_DATA = "site-web-data"
SITE_INSIGHTS_TASK_WEB_GRAPH = "site-web-graph"
SITE_INSIGHTS_TASK_ACCESS_LOGS = "site-access-logs"
SITE_INSIGHTS_TASK_SEARCH_POOL = "site-search-pool"

# Site web data
# Where a page URL was found.
SITE_WEB_PAGE_SOURCE_SITEMAP = "sitemap"
SITE_WEB_PAGE_SOURCE_WAYBACK = "wayback"
# Where keyword demand and related keywords come from.
SITE_KEYWORD_DEMAND_SOURCE_BING = "bing_keyword_research"

# Users
# A built-in role (the constants below) or the slug of a role the company defined.
AdminUserRoleSlug = str
ADMIN_USER_ROLE_TENANT_OWNER: AdminUserRoleSlug = "tenant_owner"
ADMIN_USER_ROLE_TENANT_ADMIN: AdminUserRoleSlug = "tenant_admin"
ADMIN_USER_ROLE_TENANT_INGEST_MANAGER: AdminUserRoleSlug = "tenant_ingest_manager"
ADMIN_USER_ROLE_TENANT_ANALYST: AdminUserRoleSlug = "tenant_analyst"

# OAuth clients
# What a client is created for: pass one as ``purposeProfile`` in place of roles and scopes.
OAUTH_PURPOSE_SITE_INSIGHTS = "site_insights"
"""Manages one existing Site's Site Insights domains. Needs ``siteUuid``."""
OAUTH_PURPOSE_TELEMETRY = "telemetry"
"""Can only send the telemetry of one existing Site. Needs ``siteUuid``.

Custd takes the Site from the credential, so the telemetry itself need not name one."""
OAUTH_PURPOSE_PROTECTED_DOMAINS = "protected_domains"
"""Lets a hosting platform sync protected domain names. Only platform operators may create one."""

# Sign-in domains
# Problem codes the sign-in domain calls answer with.
AUTH_DOMAIN_LIMIT_REACHED_CODE = "auth_domain_limit_reached"
"""The company holds as many login addresses as it may.

``used`` and ``limit`` on the error hold the counts. Final until an address is released or the limit is raised.
"""
AUTH_DOMAIN_SET_UP_TOO_OFTEN_CODE = "auth_domain_set_up_too_often"
"""A name, or the company's names together, was removed and set up again too often this week.

``RequestError.retry_at`` says when it is possible again."""
LOGIN_ADDRESS_HELD_CODE = "login_address_held"
"""An environment still has a login address, so it and its project cannot be deleted. Remove the address first."""
LINKED_SITE_CHANGED_CODE = "linked_site_changed"
"""A named site is not one the client linked to what is being deleted. Read the deletion preview again."""
ENVIRONMENT_HOLDS_DIRECTORY_STORE_CODE = "environment_holds_directory_store"
"""Cleanup of an owned provider client is still observed for the environment.

Offboard the environment to finish it."""
PROJECT_HOLDS_DIRECTORY_STORE_CODE = "project_holds_directory_store"
"""Cleanup of an owned provider client is still observed for one of the project's environments.

Offboard that environment to finish it."""
AUTH_DOMAIN_PAUSED_CODE = "auth_domain_paused"
"""An operator hold. Admission never clears it."""
AUTH_DOMAIN_RETIRING_CODE = "auth_domain_retiring"
"""The realm is being retired, so it accepts no further change."""
AUTH_DOMAIN_RETIRED_CODE = "auth_domain_retired"
"""The address was removed. Bind or mint one to turn sign-in on again."""
AUTH_DOMAIN_SLOT_UNINSTALLED_CODE = "auth_domain_slot_uninstalled"
"""The stored claim names a realm slot this deployment no longer installs; it is not moved."""
AUTH_DOMAIN_NOT_BOUND_CODE = "auth_domain_not_bound"
"""The environment holds no address."""
AUTH_DOMAIN_CONFLICT_CODE = "auth_domain_conflict"
"""The address conflicts with another binding, or the stored claim disagrees with it."""
AUTH_DOMAIN_BUSY_CODE = "auth_domain_busy"
"""Reconciliation is already running; read the domain again once it finishes."""
AUTH_DOMAIN_UNVERIFIED_CODE = "auth_domain_unverified"
"""No proven company domain covers the host; the problem names the one to prove first."""
AUTH_DOMAIN_UNAVAILABLE_CODE = "auth_domain_unavailable"
"""This deployment cannot provision sign-in domains at all."""
AUTH_DOMAIN_IMAGE_OVERRIDE_ACTIVE_CODE = "auth_domain_image_override_active"
"""The realm already holds an incident image override; clear it first."""
AUTH_DOMAIN_IMAGE_OVERRIDE_SPENT_CODE = "auth_domain_image_override_spent"
"""The realm must serve a forward release before another image override."""
AUTH_DOMAIN_IMAGE_OVERRIDE_NOT_FOUND_CODE = "auth_domain_image_override_not_found"
"""The realm holds no image override to clear."""
AUTH_DOMAIN_IMAGE_OVERRIDE_INVALID_CODE = "auth_domain_image_override_invalid"
"""An override that does not name one component, one exact image and an expiry within 24 hours."""

# Durable jobs
# Codes on a durable job call Custd refuses with 409.
DURABLE_JOB_IDEMPOTENCY_CONFLICT_CODE = "durable_job_idempotency_conflict"
"""An idempotency key already used in this environment for a job with other details."""
DURABLE_JOB_NOT_RETRYABLE_CODE = "durable_job_not_retryable"
"""A retry of a job that does not need attention."""
DURABLE_JOB_NOT_CANCELLABLE_CODE = "durable_job_not_cancellable"
"""A cancel of a job that is running or completed."""
SIGNING_SECRET_ROTATION_IN_PROGRESS_CODE = "signing_secret_rotation_in_progress"
"""A rotation within 24 hours of the last one, without force or revokePrevious."""

# App hosting
# Problem codes app hosting answers with, beyond the generic ones.
REMOVAL_NOT_CONFIRMED_CODE = "removal_not_confirmed"
"""A removal whose confirmation does not name the project environment it removes; nothing was removed."""
ENVIRONMENT_LIMIT_REACHED_CODE = "environment_limit_reached"
"""A first declaration past the company's limit of server-side app environments."""
INVALID_LIMIT_CODE = "invalid_limit"
"""An environment limit outside 0 to 100."""
NO_DATABASE_CODE = "no_database"
"""An export of an app that has no database."""
DATABASE_EXPORT_REFUSED_CODE = "database_export_refused"
"""Hosting's refusal of an export or download, in its own words."""
DATABASE_EXPORT_NOT_FOUND_CODE = "database_export_not_found"
"""A download of an export the app does not have."""
LOG_HISTORY_RANGE_TOO_LONG_CODE = "log_history_range_too_long"
"""A log-history window longer than six hours."""
LOG_HISTORY_TOO_OLD_CODE = "log_history_too_old"
"""A log-history window older than 30 days."""
INVALID_LOG_HISTORY_RANGE_CODE = "invalid_log_history_range"
"""Malformed start, end or limit parameters on a log-history request."""
INVALID_USAGE_RANGE_CODE = "invalid_usage_range"
"""A usage range the API does not offer."""
INVALID_USAGE_SPEED_CODE = "invalid_usage_speed"
"""A live usage speed the API does not offer."""
DATABASE_RESTORE_NOT_CONFIRMED_CODE = "database_restore_not_confirmed"
"""A database restore without confirm: true."""
DATABASE_RESTORE_REFUSED_CODE = "database_restore_refused"
"""Hosting's refusal of a database restore, in its own words."""
DATABASE_RESTORE_NOT_FOUND_CODE = "database_restore_not_found"
"""A read of a database restore the app does not have."""
NOT_PROVISIONED_CODE = "not_provisioned"
"""The app's environment has not been created yet."""
INVALID_SCHEDULE_KEY_CODE = "invalid_schedule_key"
"""A malformed scheduled job key."""
INVALID_SCHEDULE_RUN_CODE = "invalid_schedule_run"
"""A malformed scheduled job run name."""
HOSTING_CONFLICT_CODE = "hosting_conflict"
"""An active conflicting run prevents queuing an immediate schedule run."""
NOT_PER_ORGANISATION_DATABASE_CODE = "not_per_organisation_database"
"""Org-database endpoints require database.perOrganisation = true in the declaration."""
ORG_DATABASE_NOT_READY_CODE = "org_database_not_ready"
"""The organisation database is not yet provisioned for that operation."""
CONFIRM_REQUIRED_CODE = "confirm_required"
"""A destructive org-database operation requires confirm: true."""
BUCKET_NOT_DECLARED_CODE = "bucket_not_declared"
"""The project environment has no declared bucket."""
BUCKET_RESTORE_NOT_CONFIRMED_CODE = "bucket_restore_not_confirmed"
"""A bucket object restore without confirm: true."""
INVALID_BUCKET_RESTORE_REQUEST_CODE = "invalid_bucket_restore_request"
"""A bucket object restore missing key or versionId."""
BUCKET_OBJECT_NOT_FOUND_CODE = "bucket_object_not_found"
"""The named object or version was not found in the bucket."""
INVALID_BUCKET_VERSION_QUERY_CODE = "invalid_bucket_version_query"
"""Malformed prefix, marker or limit parameters on a bucket version listing."""
BUCKET_OPERATION_REFUSED_CODE = "bucket_operation_refused"
"""Hosting's refusal of a bucket object operation, in its own words."""

# Telemetry queries
# The service reads this as "no time given": ``to`` becomes now, and ``from`` 24 hours before ``to``.
TELEMETRY_DEFAULT_TIME = "0001-01-01T00:00:00Z"

# Producer scope templates
SCOPE_TEMPLATE_HOSTING_EMAIL_DELIVERY = "hosting-email-delivery"
"""Writes only hosting-email-delivery events into an owned data space, each verified with the keys
set by ``ProducerProvisioningClient.set_signing_keys``."""
SCOPE_TEMPLATE_HOSTING_PANEL_READ = "hosting-panel-read"
"""The read-only credential a parent's panel reads one data space's reporting and Site Insights with."""
SCOPE_TEMPLATE_HOSTING_CAMPAIGN_RENDER = "hosting-campaign-render"
"""A renderer credential scoped to campaign.email.render in its owned tenant."""

# USAGE_DEFAULT_LIMIT is the row cap the service applies when a request omits one.
USAGE_DEFAULT_LIMIT = 500

# The key (or path) that collects the site traffic rows beyond each day's top rows.
SITE_TRAFFIC_OTHER_KEY = "(other)"
