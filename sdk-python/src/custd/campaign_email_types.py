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


class CampaignRenderResult(TypedDict):
    companyUuid: str
    companySlug: str
    html: str
    subject: str
    text: str
