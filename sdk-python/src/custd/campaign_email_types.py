"""Shared campaign email request and response DTOs."""

from typing import TypedDict


class CampaignEmailRevision(TypedDict):
    artifactJson: str
    publishedAt: str
    revision: str


class PublishOwnedCampaignEmailRevisionRequest(TypedDict):
    artifactJson: str
    ownerSubject: str
    revision: str


class PreviewOwnedCampaignEmailRevisionRequest(TypedDict):
    ownerSubject: str
    slots: dict[str, str]


class CampaignDraftSource(TypedDict):
    sourceFormat: str
    markup: str
    subject: str
    previewText: str
    text: str
    variables: dict[str, str]


class PreviewOwnedCampaignEmailDraftRequest(TypedDict):
    ownerSubject: str
    source: CampaignDraftSource
    values: dict[str, str]


class CampaignDraftPreviewContent(TypedDict):
    subject: str
    html: str
    text: str


class CampaignDraftPublication(TypedDict):
    revision: str
    artifactJson: str


class CampaignDraftPreviewResult(TypedDict):
    preview: CampaignDraftPreviewContent
    publication: CampaignDraftPublication


class CampaignRenderResult(TypedDict):
    companyUuid: str
    companySlug: str
    html: str
    subject: str
    text: str
