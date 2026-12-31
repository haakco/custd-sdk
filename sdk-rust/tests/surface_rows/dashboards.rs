//! Surface conformance rows for operational dashboards and read-only shares.

use std::collections::BTreeMap;

use custd_sdk::{
    CloneDashboardRequest, CreateDashboardRequest, CreateDashboardShareRequest,
    CreatedDashboardShare, Dashboard, DashboardLabelMatch, DashboardList, DashboardListQuery,
    DashboardPanelDisplayConfig, DashboardPanelInput, DashboardPanelKind,
    DashboardPanelQueryConfig, DashboardPanelQueryRequest, DashboardPanelQueryResult,
    DashboardQueryPreviewRequest, DashboardQuerySource, DashboardShareList, DashboardVariable,
    DashboardVisibility, SharedDashboard, UpdateDashboardRequest, query_shared_dashboard_panel,
    read_shared_dashboard,
};

use super::round_trip;
use crate::surface_conformance::{Row, bodiless, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "dashboards-api GET /api/v1/dashboards",
            "/api/v1/dashboards?folder=ops&tag=prod&search=overview&includeBuiltins=true",
            |c| {
                let _ = c.custd.list_dashboards(&DashboardListQuery {
                    folder: Some("ops".to_owned()),
                    tag: Some("prod".to_owned()),
                    search: Some("overview".to_owned()),
                    include_builtins: Some(true),
                });
            },
            round_trip::<DashboardList>,
        ),
        row(
            "dashboards-api POST /api/v1/dashboards",
            "/api/v1/dashboards",
            |c| {
                let _ = c.custd.create_dashboard(&create_dashboard_request());
            },
            round_trip::<Dashboard>,
        ),
        row(
            "dashboards-api POST /api/v1/dashboards/query-preview",
            "/api/v1/dashboards/query-preview",
            |c| {
                let _ = c
                    .custd
                    .preview_dashboard_query(&DashboardQueryPreviewRequest {
                        panel_kind: DashboardPanelKind::Timeseries,
                        query_source: Some(DashboardQuerySource::Metric),
                        query_config: panel_query_config(),
                        from: Some("2026-11-20T06:00:00Z".to_owned()),
                        to: Some("2026-11-21T06:00:00Z".to_owned()),
                        range: Some("6h".to_owned()),
                        variables: BTreeMap::from([("service".to_owned(), "api".to_owned())]),
                    });
            },
            round_trip::<DashboardPanelQueryResult>,
        ),
        row(
            "dashboards-api GET /api/v1/dashboards/{uuid}",
            "/api/v1/dashboards/dash-1",
            |c| {
                let _ = c.custd.get_dashboard("dash-1");
            },
            round_trip::<Dashboard>,
        ),
        row(
            "dashboards-api PATCH /api/v1/dashboards/{uuid}",
            "/api/v1/dashboards/dash-1",
            |c| {
                let _ = c.custd.update_dashboard(
                    "dash-1",
                    &UpdateDashboardRequest {
                        version: 1,
                        title: Some("API Overview v2".to_owned()),
                        slug: Some("api-overview".to_owned()),
                        description: Some("Updated".to_owned()),
                        folder: Some("ops".to_owned()),
                        default_range: Some("12h".to_owned()),
                        refresh_seconds: Some(30),
                        tags: vec!["prod".to_owned()],
                        visibility: Some(DashboardVisibility::Company),
                        variables: vec![dashboard_variable()],
                        panels: vec![panel_input()],
                    },
                );
            },
            round_trip::<Dashboard>,
        ),
        bodiless(
            "dashboards-api DELETE /api/v1/dashboards/{uuid}",
            "/api/v1/dashboards/dash-1",
            |c| {
                let _ = c.custd.delete_dashboard("dash-1");
            },
        ),
        row(
            "dashboards-api POST /api/v1/dashboards/{uuid}/clone",
            "/api/v1/dashboards/dash-1/clone",
            |c| {
                let _ = c.custd.clone_dashboard(
                    "dash-1",
                    &CloneDashboardRequest {
                        title: Some("API Overview Copy".to_owned()),
                        slug: Some("api-overview-copy".to_owned()),
                        folder: Some("ops".to_owned()),
                        visibility: Some(DashboardVisibility::Private),
                    },
                );
            },
            round_trip::<Dashboard>,
        ),
        row(
            "dashboards-api POST /api/v1/dashboards/{uuid}/panels/{panelUuid}/query",
            "/api/v1/dashboards/dash-1/panels/panel-1/query",
            |c| {
                let _ = c
                    .custd
                    .query_dashboard_panel("dash-1", "panel-1", &panel_query_request());
            },
            round_trip::<DashboardPanelQueryResult>,
        ),
        row(
            "dashboards-api GET /api/v1/dashboards/{uuid}/shares",
            "/api/v1/dashboards/dash-1/shares",
            |c| {
                let _ = c.custd.list_dashboard_shares("dash-1");
            },
            round_trip::<DashboardShareList>,
        ),
        row(
            "dashboards-api POST /api/v1/dashboards/{uuid}/shares",
            "/api/v1/dashboards/dash-1/shares",
            |c| {
                let _ = c.custd.create_dashboard_share(
                    "dash-1",
                    &CreateDashboardShareRequest {
                        label: "Client status view".to_owned(),
                        allow_range_change: Some(true),
                        expires_at: Some("2026-11-21T06:00:00Z".to_owned()),
                        locked_range: Some("24h".to_owned()),
                        locked_variables: BTreeMap::from([(
                            "service".to_owned(),
                            "api".to_owned(),
                        )]),
                    },
                );
            },
            round_trip::<CreatedDashboardShare>,
        ),
        bodiless(
            "dashboards-api DELETE /api/v1/dashboards/{uuid}/shares/{shareUuid}",
            "/api/v1/dashboards/dash-1/shares/share-1",
            |c| {
                let _ = c.custd.revoke_dashboard_share("dash-1", "share-1");
            },
        ),
        row(
            "dashboards-api GET /api/v1/shared-dashboards/current",
            "/api/v1/shared-dashboards/current",
            |c| {
                let _ = read_shared_dashboard(&c.base_url, "share-token-1");
            },
            round_trip::<SharedDashboard>,
        ),
        row(
            "dashboards-api POST /api/v1/shared-dashboards/current/panels/{panelUuid}/query",
            "/api/v1/shared-dashboards/current/panels/panel-1/query",
            |c| {
                let _ = query_shared_dashboard_panel(
                    &c.base_url,
                    "panel-1",
                    &panel_query_request(),
                    "share-token-1",
                );
            },
            round_trip::<DashboardPanelQueryResult>,
        ),
    ]
}

fn panel_query_config() -> DashboardPanelQueryConfig {
    DashboardPanelQueryConfig {
        metric: Some("http.server.requests".to_owned()),
        aggregate: Some("rate".to_owned()),
        service_name: Some("api".to_owned()),
        filters: vec![DashboardLabelMatch {
            label: "http.route".to_owned(),
            prefixes: vec!["/api/".to_owned()],
            ..Default::default()
        }],
        ..Default::default()
    }
}

fn panel_input() -> DashboardPanelInput {
    DashboardPanelInput {
        title: "Request rate".to_owned(),
        panel_kind: DashboardPanelKind::Timeseries,
        query_source: Some(DashboardQuerySource::Metric),
        query_config: panel_query_config(),
        display_config: DashboardPanelDisplayConfig {
            unit: Some("req/s".to_owned()),
            ..Default::default()
        },
        col_span: None,
        description: None,
        position_order: None,
        row_span: None,
        section_title: None,
        uuid: None,
    }
}

fn dashboard_variable() -> DashboardVariable {
    DashboardVariable {
        name: "service".to_owned(),
        label: Some("Service".to_owned()),
        default: Some("api".to_owned()),
        options: vec!["api".to_owned(), "worker".to_owned()],
    }
}

fn create_dashboard_request() -> CreateDashboardRequest {
    CreateDashboardRequest {
        title: "API Overview".to_owned(),
        slug: Some("api-overview".to_owned()),
        description: Some("Core request latency and error rate".to_owned()),
        folder: Some("ops".to_owned()),
        default_range: Some("6h".to_owned()),
        refresh_seconds: Some(30),
        tags: vec!["prod".to_owned()],
        visibility: Some(DashboardVisibility::Company),
        variables: vec![dashboard_variable()],
        panels: vec![panel_input()],
    }
}

fn panel_query_request() -> DashboardPanelQueryRequest {
    DashboardPanelQueryRequest {
        from: Some("2026-11-20T06:00:00Z".to_owned()),
        to: Some("2026-11-21T06:00:00Z".to_owned()),
        range: Some("6h".to_owned()),
        variables: BTreeMap::from([("service".to_owned(), "api".to_owned())]),
    }
}
