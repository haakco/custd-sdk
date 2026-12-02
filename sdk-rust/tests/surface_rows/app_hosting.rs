use custd_sdk::{
    AppHostingDeclaration, AppHostingDeclarationResponse, AppHostingEnvironment,
    AppHostingEnvironmentList, AppHostingGitHubCallback, AppHostingGitHubCallbackRequest,
    AppHostingGitHubConnect, AppHostingGitHubConnection, AppHostingGitHubRepositoryRequest,
    AppHostingGitHubRepositorySelection, AppHostingLogs, AppHostingResourceStatus,
    AppHostingSelectedRepository, AppHostingStatus,
};

use super::round_trip;
use crate::{Row, bodiless, row};

fn env() -> AppHostingEnvironment {
    AppHostingEnvironment {
        company_slug: "acme".into(),
        project_environment_uuid: "env-1".into(),
    }
}

pub fn rows() -> Vec<Row> {
    vec![
        bodiless(
            "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/secrets/{name}",
            "/api/v1/app-hosting/companies/acme/environments/env-1/secrets/API_KEY",
            |c| drop(c.custd.set_app_hosting_secret(&env(), "API_KEY", "value")),
        ),
        bodiless(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/server-credential",
            "/api/v1/app-hosting/companies/acme/environments/env-1/server-credential",
            |c| drop(c.custd.give_app_hosting_server_credential(&env())),
        ),
        row(
            "app-delivery PUT /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/declaration",
            "/api/v1/app-hosting/companies/acme/environments/env-1/declaration",
            |c| {
                let _ = c
                    .custd
                    .declare_app_hosting(&env(), &AppHostingDeclaration::default());
            },
            round_trip::<AppHostingDeclarationResponse>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/deploys",
            "/api/v1/app-hosting/companies/acme/environments/env-1/deploys",
            |c| {
                let _ = c.custd.deploy_app_hosting(&env());
            },
            round_trip::<AppHostingStatus>,
        ),
        row(
            "app-delivery DELETE /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}",
            "/api/v1/app-hosting/companies/acme/environments/env-1",
            |c| {
                let _ = c.custd.remove_app_hosting(&env());
            },
            round_trip::<AppHostingStatus>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/status",
            "/api/v1/app-hosting/companies/acme/environments/env-1/status",
            |c| {
                let _ = c.custd.app_hosting_status(&env());
            },
            round_trip::<AppHostingStatus>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/logs",
            "/api/v1/app-hosting/companies/acme/environments/env-1/logs",
            |c| {
                let _ = c.custd.app_hosting_logs(&env());
            },
            round_trip::<AppHostingLogs>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/resources",
            "/api/v1/app-hosting/companies/acme/environments/env-1/resources",
            |c| {
                let _ = c.custd.app_hosting_resources(&env());
            },
            round_trip::<AppHostingResourceStatus>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/connect",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/connect",
            |c| {
                let _ = c.custd.connect_app_hosting_github(&env());
            },
            round_trip::<AppHostingGitHubConnect>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/callback",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/callback",
            |c| {
                let _ = c.custd.complete_app_hosting_github(
                    &env(),
                    &AppHostingGitHubCallbackRequest::default(),
                );
            },
            round_trip::<AppHostingGitHubCallback>,
        ),
        row(
            "app-delivery POST /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/repository",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/repository",
            |c| {
                let _ = c.custd.select_app_hosting_repository(
                    &env(),
                    &AppHostingGitHubRepositoryRequest::default(),
                );
            },
            round_trip::<AppHostingGitHubRepositorySelection>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/declaration",
            "/api/v1/app-hosting/companies/acme/environments/env-1/declaration",
            |c| {
                let _ = c.custd.app_hosting_declaration(&env());
            },
            round_trip::<AppHostingDeclarationResponse>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github/repository",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github/repository",
            |c| {
                let _ = c.custd.app_hosting_repository(&env());
            },
            round_trip::<AppHostingSelectedRepository>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments",
            "/api/v1/app-hosting/companies/acme/environments",
            |c| {
                let _ = c.custd.list_app_hosting_environments("acme");
            },
            round_trip::<AppHostingEnvironmentList>,
        ),
        row(
            "app-delivery GET /api/v1/app-hosting/companies/{companySlug}/environments/{projectEnvironmentUuid}/github",
            "/api/v1/app-hosting/companies/acme/environments/env-1/github",
            |c| {
                let _ = c.custd.app_hosting_github(&env());
            },
            round_trip::<AppHostingGitHubConnection>,
        ),
    ]
}
