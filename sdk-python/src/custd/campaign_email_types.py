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
