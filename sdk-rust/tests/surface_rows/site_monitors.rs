use custd_sdk::{
    EncryptionAdvisoryId, EncryptionAdvisoryReportList, EncryptionRecheck,
    EncryptionRecheckRequest, SiteAlertDestination, SiteAlertDestinationList,
    SiteAlertDestinationRequest, SiteCampaignLinkBatchRequest, SiteCampaignLinkBatchResult,
    SiteCertificateHistory, SiteDmarcReportRequest, SiteDmarcReports, SiteDnsCheck,
    SiteDnsExpectationList, SiteDnsExpectationsRequest, SiteDnsHistory, SiteDomain,
    SiteEncryptionCheck, SiteHeartbeatCreate, SiteHeartbeatCredential, SiteHeartbeatList,
    SiteIncident, SiteIncidentListResponse, SiteMailCheck, SiteMailComplaintRequest,
    SiteMailComplaints, SiteMailSendersRequest, SiteMaintenanceWindow,
    SiteMaintenanceWindowRequest, SiteMaintenanceWindows, SitePostmasterReadingRequest,
    SitePostmasterSummary, SitePrivateUptimeCredential, SitePrivateUptimeMonitor,
    SitePrivateUptimeMonitorCreate, SitePrivateUptimeWork, SiteProbeListResponse,
    SiteProbesRequest, SiteRegionRun, SiteRegions, SiteRegionsRequest, SiteUptimeHistory,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/incidents",
            "/api/v1/site-domains/d-1/incidents?companySlug=acme",
            |c| drop(c.custd.list_site_incidents("d-1", Some("acme"))),
            round_trip::<SiteIncidentListResponse>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/incidents/{incidentUuid}/acknowledgment",
            "/api/v1/site-domains/d-1/incidents/i-1/acknowledgment?companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .acknowledge_site_incident("i-1", "d-1", Some("acme")),
                )
            },
            round_trip::<SiteIncident>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/uptime-check",
            "/api/v1/site-domains/d-1/uptime-check?companySlug=acme",
            |c| drop(c.custd.request_site_uptime_check("d-1", Some("acme"))),
            round_trip::<SiteDomain>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/heartbeats",
            "/api/v1/site-domains/d-1/heartbeats?companySlug=acme",
            |c| drop(c.custd.list_site_heartbeats("d-1", Some("acme"))),
            round_trip::<SiteHeartbeatList>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/heartbeats",
            "/api/v1/site-domains/d-1/heartbeats?companySlug=acme",
            |c| {
                drop(c.custd.create_site_heartbeat(
                    "d-1",
                    &body::<SiteHeartbeatCreate>(
                        r#"{"name":"x","schedule":{"cron":"x","graceMinutes":1,"timezone":"x"}}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SiteHeartbeatCredential>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/heartbeats/{monitorUuid}/credential",
            "/api/v1/site-domains/d-1/heartbeats/m-1/credential?companySlug=acme",
            |c| drop(c.custd.rotate_site_heartbeat("m-1", "d-1", Some("acme"))),
            round_trip::<SiteHeartbeatCredential>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/site-domains/{domainUuid}/heartbeats/{monitorUuid}",
            "/api/v1/site-domains/d-1/heartbeats/m-1?companySlug=acme",
            |c| drop(c.custd.delete_site_heartbeat("m-1", "d-1", Some("acme"))),
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/private-uptime",
            "/api/v1/site-domains/d-1/private-uptime?companySlug=acme",
            |c| drop(c.custd.get_private_uptime("d-1", Some("acme"))),
            round_trip::<SitePrivateUptimeMonitor>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/private-uptime",
            "/api/v1/site-domains/d-1/private-uptime?companySlug=acme",
            |c| {
                drop(c.custd.create_private_uptime(
                    "d-1",
                    &body::<SitePrivateUptimeMonitorCreate>(r#"{"networkLabel":"x"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<SitePrivateUptimeCredential>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/private-uptime/{monitorUuid}/credential",
            "/api/v1/site-domains/d-1/private-uptime/m-1/credential?companySlug=acme",
            |c| drop(c.custd.rotate_private_uptime("m-1", "d-1", Some("acme"))),
            round_trip::<SitePrivateUptimeCredential>,
        ),
        bodiless(
            "admin-api DELETE /api/v1/site-domains/{domainUuid}/private-uptime/{monitorUuid}",
            "/api/v1/site-domains/d-1/private-uptime/m-1?companySlug=acme",
            |c| drop(c.custd.delete_private_uptime("m-1", "d-1", Some("acme"))),
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/private-uptime/check",
            "/api/v1/site-domains/d-1/private-uptime/check?companySlug=acme",
            |c| drop(c.custd.request_private_uptime("d-1", Some("acme"))),
            round_trip::<SitePrivateUptimeWork>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/maintenance",
            "/api/v1/site-domains/d-1/maintenance?companySlug=acme",
            |c| drop(c.custd.list_site_maintenance("d-1", Some("acme"))),
            round_trip::<SiteMaintenanceWindows>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/maintenance",
            "/api/v1/site-domains/d-1/maintenance?companySlug=acme",
            |c| {
                drop(c.custd.schedule_site_maintenance(
                    "d-1",
                    &body::<SiteMaintenanceWindowRequest>(
                        r#"{"endsAt":"x","startsAt":"x","windowUuid":"x"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SiteMaintenanceWindow>,
        ),
        row(
            "admin-api DELETE /api/v1/site-domains/{domainUuid}/maintenance/{windowUuid}",
            "/api/v1/site-domains/d-1/maintenance/w-1?companySlug=acme",
            |c| drop(c.custd.cancel_site_maintenance("d-1", "w-1", Some("acme"))),
            round_trip::<SiteMaintenanceWindow>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/probes",
            "/api/v1/site-domains/d-1/probes?companySlug=acme",
            |c| drop(c.custd.list_site_probes("d-1", Some("acme"))),
            round_trip::<SiteProbeListResponse>,
        ),
        row(
            "admin-api PUT /api/v1/site-domains/{domainUuid}/probes",
            "/api/v1/site-domains/d-1/probes?companySlug=acme",
            |c| {
                drop(c.custd.set_site_probes(
                    "d-1",
                    &body::<SiteProbesRequest>(r#"{"probes":[]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<SiteProbeListResponse>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/uptime-history",
            "/api/v1/site-domains/d-1/uptime-history?responseDays=7&region=uk&companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .get_site_uptime_history("d-1", Some(7), Some("uk"), Some("acme")),
                )
            },
            round_trip::<SiteUptimeHistory>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/alert-destination",
            "/api/v1/site-domains/alert-destination?siteUuid=s-1&companySlug=acme",
            |c| {
                drop(
                    c.custd
                        .get_site_alert_destination(Some("s-1"), Some("acme")),
                )
            },
            round_trip::<SiteAlertDestination>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/alert-destinations",
            "/api/v1/site-domains/alert-destinations?companySlug=acme",
            |c| drop(c.custd.list_site_alert_destinations(Some("acme"))),
            round_trip::<SiteAlertDestinationList>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/dns-check",
            "/api/v1/site-domains/d-1/dns-check?companySlug=acme",
            |c| drop(c.custd.get_site_dns_check("d-1", Some("acme"))),
            round_trip::<SiteDnsCheck>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/dns-check",
            "/api/v1/site-domains/d-1/dns-check?companySlug=acme",
            |c| drop(c.custd.request_site_dns_check("d-1", Some("acme"))),
            round_trip::<SiteDnsCheck>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/dns-expectations",
            "/api/v1/site-domains/d-1/dns-expectations?companySlug=acme",
            |c| drop(c.custd.list_site_dns_expectations("d-1", Some("acme"))),
            round_trip::<SiteDnsExpectationList>,
        ),
        row(
            "admin-api PUT /api/v1/site-domains/{domainUuid}/dns-expectations",
            "/api/v1/site-domains/d-1/dns-expectations?companySlug=acme",
            |c| {
                drop(c.custd.set_site_dns_expectations(
                    "d-1",
                    &body::<SiteDnsExpectationsRequest>(r#"{"expectations":[]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<SiteDnsExpectationList>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/regions",
            "/api/v1/site-domains/d-1/regions?companySlug=acme",
            |c| drop(c.custd.list_site_regions("d-1", Some("acme"))),
            round_trip::<SiteRegions>,
        ),
        row(
            "admin-api PUT /api/v1/site-domains/{domainUuid}/regions",
            "/api/v1/site-domains/d-1/regions?companySlug=acme",
            |c| {
                drop(c.custd.set_site_regions(
                    "d-1",
                    &body::<SiteRegionsRequest>(r#"{"regions":["uk"]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<SiteRegions>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/region-check",
            "/api/v1/site-domains/d-1/region-check?companySlug=acme",
            |c| drop(c.custd.request_site_region_check("d-1", Some("acme"))),
            round_trip::<SiteRegionRun>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/region-check",
            "/api/v1/site-domains/d-1/region-check?companySlug=acme",
            |c| drop(c.custd.get_site_region_check("d-1", Some("acme"))),
            round_trip::<SiteRegionRun>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/certificate-history",
            "/api/v1/site-domains/d-1/certificate-history?companySlug=acme",
            |c| drop(c.custd.get_site_certificate_history("d-1", Some("acme"))),
            round_trip::<SiteCertificateHistory>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/encryption-check",
            "/api/v1/site-domains/d-1/encryption-check?companySlug=acme",
            |c| drop(c.custd.get_site_encryption_check("d-1", Some("acme"))),
            round_trip::<SiteEncryptionCheck>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/campaign-links/batch",
            "/api/v1/site-domains/d-1/campaign-links/batch?companySlug=acme",
            |c| {
                drop(c.custd.create_site_campaign_links_batch(
                    "d-1",
                    &body::<SiteCampaignLinkBatchRequest>(
                        r#"{"campaign":"x","sources":[{"source":"x"}],"url":"x"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SiteCampaignLinkBatchResult>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/encryption-advisories",
            "/api/v1/site-domains/encryption-advisories?advisoryId=legacy-tls&companySlug=acme",
            |c| {
                drop(c.custd.list_site_encryption_advisories(
                    Some(EncryptionAdvisoryId::LegacyTls),
                    Some("acme"),
                ))
            },
            round_trip::<EncryptionAdvisoryReportList>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/encryption-recheck",
            "/api/v1/site-domains/encryption-recheck?companySlug=acme",
            |c| {
                drop(c.custd.recheck_site_encryption(
                    &body::<EncryptionRecheckRequest>(r#"{"advisoryId":"legacy-tls"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<EncryptionRecheck>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/dns-history",
            "/api/v1/site-domains/d-1/dns-history?companySlug=acme",
            |c| drop(c.custd.list_site_dns_history("d-1", Some("acme"))),
            round_trip::<SiteDnsHistory>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/dmarc-reports",
            "/api/v1/site-domains/d-1/dmarc-reports?companySlug=acme",
            |c| drop(c.custd.get_site_dmarc_reports("d-1", Some("acme"))),
            round_trip::<SiteDmarcReports>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/dmarc-reports",
            "/api/v1/site-domains/d-1/dmarc-reports?companySlug=acme",
            |c| {
                drop(c.custd.add_site_dmarc_report(
                    "d-1",
                    &body::<SiteDmarcReportRequest>(
                        r#"{"reportKey":"k","policyDomain":"example.com","reporter":"google.com","periodStart":"2026-12-07T00:00:00Z","periodEnd":"2026-12-08T00:00:00Z","sources":[{"address":"192.0.2.1","messages":5,"disposition":"none","dkimAligned":false,"spfAligned":true}]}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SiteDmarcReports>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/mail-check",
            "/api/v1/site-domains/d-1/mail-check?companySlug=acme",
            |c| drop(c.custd.get_site_mail_check("d-1", Some("acme"))),
            round_trip::<SiteMailCheck>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/mail-check",
            "/api/v1/site-domains/d-1/mail-check?companySlug=acme",
            |c| drop(c.custd.request_site_mail_check("d-1", Some("acme"))),
            round_trip::<SiteMailCheck>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/mail-complaints",
            "/api/v1/site-domains/d-1/mail-complaints?companySlug=acme",
            |c| drop(c.custd.get_site_mail_complaints("d-1", Some("acme"))),
            round_trip::<SiteMailComplaints>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/mail-complaints",
            "/api/v1/site-domains/d-1/mail-complaints?companySlug=acme",
            |c| {
                drop(c.custd.add_site_mail_complaint(
                    "d-1",
                    &body::<SiteMailComplaintRequest>(
                        r#"{"reportKey":"yahoo-1","provider":"yahoo","incidents":3,"reportedDomains":["mail.example.com"],"reportedAt":"2026-12-12T09:30:00Z"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SiteMailComplaints>,
        ),
        row(
            "admin-api GET /api/v1/site-domains/{domainUuid}/mail-postmaster",
            "/api/v1/site-domains/d-1/mail-postmaster?companySlug=acme",
            |c| drop(c.custd.get_site_mail_postmaster("d-1", Some("acme"))),
            round_trip::<SitePostmasterSummary>,
        ),
        row(
            "admin-api POST /api/v1/site-domains/{domainUuid}/mail-postmaster",
            "/api/v1/site-domains/d-1/mail-postmaster?companySlug=acme",
            |c| {
                drop(c.custd.add_site_mail_postmaster_reading(
                    "d-1",
                    &body::<SitePostmasterReadingRequest>(
                        r#"{"metricDate":"2026-12-11","status":"ok","spamRate":0.002,"polledAt":"2026-12-12T10:00:00Z"}"#,
                    ),
                    Some("acme"),
                ))
            },
            round_trip::<SitePostmasterSummary>,
        ),
        row(
            "admin-api PUT /api/v1/site-domains/{domainUuid}/mail-senders",
            "/api/v1/site-domains/d-1/mail-senders?companySlug=acme",
            |c| {
                drop(c.custd.set_site_mail_senders(
                    "d-1",
                    &body::<SiteMailSendersRequest>(r#"{"senders":[]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<SiteMailCheck>,
        ),
        row(
            "admin-api PUT /api/v1/site-domains/alert-destination",
            "/api/v1/site-domains/alert-destination?siteUuid=s-1&companySlug=acme",
            |c| {
                drop(c.custd.set_site_alert_destination(
                    Some("s-1"),
                    &body::<SiteAlertDestinationRequest>(r#"{"memberUuids":["u-1"]}"#),
                    Some("acme"),
                ))
            },
            round_trip::<SiteAlertDestination>,
        ),
    ]
}
