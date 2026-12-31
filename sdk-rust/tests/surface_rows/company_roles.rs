use custd_sdk::{
    CompanyRole, CompanyRoleCreateRequest, CompanyRoleDeleteResult, CompanyRoleList,
    CompanyRoleUpdateRequest, SuperuserList,
};

use super::{body, round_trip};
use crate::surface_conformance::{Row, row};

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/admin/company-roles",
            "/api/v1/admin/company-roles?companySlug=acme",
            |c| drop(c.custd.list_company_roles(Some("acme"))),
            round_trip::<CompanyRoleList>,
        ),
        row(
            "admin-api POST /api/v1/admin/company-roles",
            "/api/v1/admin/company-roles?companySlug=acme",
            |c| {
                drop(c.custd.create_company_role(
                    &body::<CompanyRoleCreateRequest>(r#"{"slug":"support","name":"Support"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<CompanyRole>,
        ),
        row(
            "admin-api GET /api/v1/admin/company-roles/{roleSlug}",
            "/api/v1/admin/company-roles/support?companySlug=acme",
            |c| drop(c.custd.get_company_role("support", Some("acme"))),
            round_trip::<CompanyRole>,
        ),
        row(
            "admin-api PUT /api/v1/admin/company-roles/{roleSlug}",
            "/api/v1/admin/company-roles/support?companySlug=acme",
            |c| {
                drop(c.custd.update_company_role(
                    "support",
                    &body::<CompanyRoleUpdateRequest>(r#"{"name":"Support"}"#),
                    Some("acme"),
                ))
            },
            round_trip::<CompanyRole>,
        ),
        row(
            "admin-api DELETE /api/v1/admin/company-roles/{roleSlug}",
            "/api/v1/admin/company-roles/support?companySlug=acme",
            |c| drop(c.custd.delete_company_role("support", Some("acme"))),
            round_trip::<CompanyRoleDeleteResult>,
        ),
        row(
            "admin-api GET /api/v1/admin/superusers",
            "/api/v1/admin/superusers",
            |c| drop(c.custd.list_superusers()),
            round_trip::<SuperuserList>,
        ),
        row(
            "admin-api PUT /api/v1/admin/superusers/{userUuid}",
            "/api/v1/admin/superusers/u-1",
            |c| drop(c.custd.grant_superuser("u-1")),
            round_trip::<SuperuserList>,
        ),
        row(
            "admin-api DELETE /api/v1/admin/superusers/{userUuid}",
            "/api/v1/admin/superusers/u-1",
            |c| drop(c.custd.remove_superuser("u-1")),
            round_trip::<SuperuserList>,
        ),
    ]
}
