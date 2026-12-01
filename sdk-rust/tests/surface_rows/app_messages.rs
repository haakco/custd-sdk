use custd_sdk::{
    AppMessageAddressBookCard, AppMessageAddressBookRequest, AppMessageAddressBookResponse,
    AppMessageAlias, AppMessageAliasBatch, AppMessageAliasBatchResponse, AppMessageBatchRequest,
    AppMessageBatchResponse, AppMessageChatsRequest, AppMessageChatsResponse,
    AppMessageConnectorAction, AppMessageConnectorConnection, AppMessageConnectorControl,
    AppMessageConnectorEnrollment, AppMessageConnectorReport, AppMessageConnectorStatus,
    AppMessageContactBatch, AppMessageContactBatchResponse, AppMessageContextRequest,
    AppMessageContextResponse, AppMessageCoverageReport, AppMessageDeleteSourceResponse,
    AppMessageMediaMetadata, AppMessageMediaRef, AppMessageMediaUpload, AppMessageMutationBatch,
    AppMessageMutationBatchResponse, AppMessageObservationBatch,
    AppMessageObservationBatchResponse, AppMessagePeopleRequest, AppMessagePeopleResponse,
    AppMessageReadResponse, AppMessageSearchRequest, AppMessageSearchResponse, AppMessageSession,
    AppMessageSource,
};

use super::round_trip;
use crate::{Row, bodiless, row};

const MESSAGE: &str = "0195f0a0-0000-4000-8000-000000000001";
const MEDIA: &str = "0195f0a0-0000-4000-8000-000000000002";

pub fn rows() -> Vec<Row> {
    vec![
        row(
            "admin-api GET /api/v1/app/messages/session",
            "/api/v1/app/messages/session",
            |c| {
                let _ = c.custd.app_message_session();
            },
            round_trip::<AppMessageSession>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/batch",
            "/api/v1/app/messages/batch",
            |c| {
                let _ = c.custd.import_app_messages(&AppMessageBatchRequest {
                    source: AppMessageSource::Sms,
                    messages: vec![],
                });
            },
            round_trip::<AppMessageBatchResponse>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/search",
            "/api/v1/app/messages/search",
            |c| {
                let _ = c.custd.search_app_messages(&AppMessageSearchRequest {
                    query: Some("test".into()),
                    ..Default::default()
                });
            },
            round_trip::<AppMessageSearchResponse>,
        ),
        row(
            "admin-api GET /api/v1/app/messages/{messageUuid}",
            "/api/v1/app/messages/0195f0a0-0000-4000-8000-000000000001",
            |c| {
                let _ = c.custd.get_app_message(MESSAGE);
            },
            round_trip::<AppMessageReadResponse>,
        ),
        row(
            "admin-api GET /api/v1/app/messages/{messageUuid}/context",
            "/api/v1/app/messages/0195f0a0-0000-4000-8000-000000000001/context?limit=10&before=older",
            |c| {
                let _ = c.custd.app_message_context(&AppMessageContextRequest {
                    message_uuid: MESSAGE.into(),
                    limit: Some(10),
                    before: Some("older".into()),
                    after: None,
                });
            },
            round_trip::<AppMessageContextResponse>,
        ),
        row(
            "admin-api DELETE /api/v1/app/messages/sources/{source}",
            "/api/v1/app/messages/sources/sms",
            |c| {
                let _ = c.custd.delete_app_message_source(AppMessageSource::Sms);
            },
            round_trip::<AppMessageDeleteSourceResponse>,
        ),
        row(
            "admin-api PUT /api/v1/app/messages/{messageUuid}/media",
            "/api/v1/app/messages/0195f0a0-0000-4000-8000-000000000001/media",
            |c| {
                let _ = c.custd.upload_app_message_media(AppMessageMediaUpload {
                    message_uuid: MESSAGE.into(),
                    image: b"archive-bytes".to_vec(),
                });
            },
            round_trip::<AppMessageMediaMetadata>,
        ),
        bodiless(
            "admin-api GET /api/v1/app/messages/{messageUuid}/media/{mediaUuid}",
            "/api/v1/app/messages/0195f0a0-0000-4000-8000-000000000001/media/0195f0a0-0000-4000-8000-000000000002",
            |c| {
                let _ = c.custd.download_app_message_media(&AppMessageMediaRef {
                    message_uuid: MESSAGE.into(),
                    media_uuid: MEDIA.into(),
                });
            },
        ),
        bodiless(
            "admin-api GET /api/v1/app/messages/{messageUuid}/media/{mediaUuid}/thumbnail",
            "/api/v1/app/messages/0195f0a0-0000-4000-8000-000000000001/media/0195f0a0-0000-4000-8000-000000000002/thumbnail",
            |c| {
                let _ = c.custd.download_app_message_thumbnail(&AppMessageMediaRef {
                    message_uuid: MESSAGE.into(),
                    media_uuid: MEDIA.into(),
                });
            },
        ),
        row(
            "admin-api GET /api/v1/app/messages/connector",
            "/api/v1/app/messages/connector",
            |c| drop(c.custd.get_app_message_connector()),
            round_trip::<AppMessageConnectorStatus>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/connector/control",
            "/api/v1/app/messages/connector/control",
            |c| {
                drop(
                    c.custd
                        .control_app_message_connector(&AppMessageConnectorControl {
                            action: AppMessageConnectorAction::Pause,
                        }),
                )
            },
            round_trip::<AppMessageConnectorStatus>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/connector/enroll",
            "/api/v1/app/messages/connector/enroll",
            |c| drop(c.custd.enroll_app_message_connector()),
            round_trip::<AppMessageConnectorEnrollment>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/connector/report",
            "/api/v1/app/messages/connector/report",
            |c| {
                drop(
                    c.custd
                        .report_app_message_connector(&AppMessageConnectorReport {
                            connection_state: AppMessageConnectorConnection::Syncing,
                            pending_media: 0,
                        }),
                )
            },
            round_trip::<AppMessageConnectorStatus>,
        ),
        row(
            "admin-api GET /api/v1/app/messages/connector/session",
            "/api/v1/app/messages/connector/session",
            |c| drop(c.custd.app_message_connector_session()),
            round_trip::<AppMessageSession>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/mutations",
            "/api/v1/app/messages/mutations",
            |c| {
                drop(c.custd.mutate_app_messages(&AppMessageMutationBatch {
                    source: AppMessageSource::WhatsApp,
                    source_generation: 2,
                    mutations: vec![],
                }))
            },
            round_trip::<AppMessageMutationBatchResponse>,
        ),
        row(
            "admin-api GET /api/v1/app/messages/coverage",
            "/api/v1/app/messages/coverage",
            |c| drop(c.custd.app_message_coverage()),
            round_trip::<AppMessageCoverageReport>,
        ),
        row(
            "admin-api GET /api/v1/app/messages/people",
            "/api/v1/app/messages/people?query=ann&limit=10",
            |c| {
                drop(c.custd.app_message_people(&AppMessagePeopleRequest {
                    query: Some("ann".into()),
                    limit: Some(10),
                }))
            },
            round_trip::<AppMessagePeopleResponse>,
        ),
        row(
            "admin-api GET /api/v1/app/messages/chats",
            "/api/v1/app/messages/chats?query=fam&limit=10",
            |c| {
                drop(c.custd.app_message_chats(&AppMessageChatsRequest {
                    query: Some("fam".into()),
                    limit: Some(10),
                }))
            },
            round_trip::<AppMessageChatsResponse>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/observations",
            "/api/v1/app/messages/observations",
            |c| {
                drop(c.custd.observe_app_messages(&AppMessageObservationBatch {
                    source: AppMessageSource::WhatsApp,
                    source_generation: Some(2),
                    observations: vec![],
                }))
            },
            round_trip::<AppMessageObservationBatchResponse>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/people/address-book",
            "/api/v1/app/messages/people/address-book",
            |c| {
                drop(
                    c.custd
                        .import_app_message_address_book(&AppMessageAddressBookRequest {
                            cards: vec![AppMessageAddressBookCard {
                                display_name: "Ann".into(),
                                phones: vec!["+27821234567".into()],
                                emails: vec!["ann@example.com".into()],
                            }],
                        }),
                )
            },
            round_trip::<AppMessageAddressBookResponse>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/contacts",
            "/api/v1/app/messages/contacts",
            |c| {
                drop(
                    c.custd
                        .record_app_message_contacts(&AppMessageContactBatch {
                            source: AppMessageSource::WhatsApp,
                            source_generation: Some(2),
                            contacts: vec![],
                            chat_names: vec![],
                        }),
                )
            },
            round_trip::<AppMessageContactBatchResponse>,
        ),
        row(
            "admin-api POST /api/v1/app/messages/aliases",
            "/api/v1/app/messages/aliases",
            |c| {
                drop(c.custd.link_app_message_aliases(&AppMessageAliasBatch {
                    source: AppMessageSource::WhatsApp,
                    source_generation: Some(2),
                    aliases: vec![AppMessageAlias {
                        address: "27820000000@s.whatsapp.net".into(),
                        alias: "1234@lid".into(),
                    }],
                }))
            },
            round_trip::<AppMessageAliasBatchResponse>,
        ),
    ]
}
