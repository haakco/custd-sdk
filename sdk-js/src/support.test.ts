import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  type AddSupportMessageRequest,
  type AddSupportStaffNoteRequest,
  type AssignSupportTicketRequest,
  type CreateEnvironmentServerCredentialRequest,
  type CreateSupportDeskRequest,
  type CreateSupportDownloadLinkInput,
  type CreateSupportMailboxRequest,
  CustdClient,
  isSupportUnavailableError,
  type MarkSupportTicketReadRequest,
  type OpenSupportStaffTicketRequest,
  type OpenSupportTicketRequest,
  type ReplySupportStaffTicketRequest,
  type ResolveSupportTicketRequest,
  type SaveSupportDraftRequest,
  type SupportAccount,
  type SupportActorUser,
  SupportError,
  supportActorFromSignInToken,
  type UpdateEnvironmentServerCredentialRequest,
  type UpdateSupportDeskSettingsInput,
  type UpdateSupportMailboxRequest,
} from "./index";

type SupportDeskFixture = {
  ids: {
    environmentUuid: string;
    otherEnvironmentUuid: string;
    deskUuid: string;
    mailboxUuid: string;
    ticketUuid: string;
    messageUuid: string;
    attachmentUuid: string;
    deliveryUuid: string;
    exportUuid: string;
    staffUserUuid: string;
    accountId: string;
    requesterId: string;
    clientId: string;
  };
  openTicketRequest: OpenSupportTicketRequest;
  openTicketResponse: Record<string, unknown>;
  listTicketsResponse: Record<string, unknown>;
  ticketDetailResponse: Record<string, unknown>;
  listMessagesResponse: Record<string, unknown>;
  addMessageRequest: AddSupportMessageRequest;
  addMessageResponse: Record<string, unknown>;
  resolveTicketRequest: ResolveSupportTicketRequest;
  resolveTicketResponse: Record<string, unknown>;
  markReadRequest: MarkSupportTicketReadRequest;
  uploadAttachmentResponse: Record<string, unknown>;
  createAttachmentLinkRequest: CreateSupportDownloadLinkInput;
  downloadLinkResponse: Record<string, unknown>;
  eraseAccountResponse: Record<string, unknown>;
  anonymiseRequesterResponse: Record<string, unknown>;
  staff: {
    listDesksResponse: Record<string, unknown>;
    createDeskRequest: CreateSupportDeskRequest;
    createDeskResponse: Record<string, unknown>;
    listQueueResponse: Record<string, unknown>;
    deskSettingsResponse: Record<string, unknown>;
    updateDeskSettingsRequest: UpdateSupportDeskSettingsInput;
    deskStatusResponse: Record<string, unknown>;
    listMailboxesResponse: Record<string, unknown>;
    createMailboxRequest: CreateSupportMailboxRequest;
    updateMailboxRequest: UpdateSupportMailboxRequest;
    mailbox: Record<string, unknown>;
    openStaffTicketRequest: OpenSupportStaffTicketRequest;
    staffTicketDetailResponse: Record<string, unknown>;
    replyStaffTicketRequest: ReplySupportStaffTicketRequest;
    addStaffNoteRequest: AddSupportStaffNoteRequest;
    staffReplyMessage: Record<string, unknown>;
    staffNoteMessage: Record<string, unknown>;
    assignTicketRequest: AssignSupportTicketRequest;
    staffTicket: Record<string, unknown>;
    saveDraftRequest: SaveSupportDraftRequest;
    staffDraft: Record<string, unknown>;
    retryDeliveryResponse: Record<string, unknown>;
    exportResponse: Record<string, unknown>;
    staffMembersResponse: Record<string, unknown>;
    queueSummaryResponse: Record<string, unknown>;
    queueLiveGrantResponse: Record<string, unknown>;
    scheduledReplyResponse: Record<string, unknown>;
    sortingCalls: { method: string; path: string; body?: unknown; answer?: unknown }[];
  };
  environmentServerCredentials: {
    listResponse: Record<string, unknown>;
    createRequest: CreateEnvironmentServerCredentialRequest;
    createResponse: Record<string, unknown>;
    updateRequest: UpdateEnvironmentServerCredentialRequest;
    updateResponse: Record<string, unknown>;
  };
  errors: Record<
    string,
    {
      status: number;
      retryAfterSeconds?: number;
      body: Record<string, unknown>;
      expectedCode: string;
      expectedUnavailable: boolean;
    }
  >;
  signInTokens: {
    validMatching: {
      token: string;
      expectedEnvironmentUuid: string;
      expectedAccount: SupportAccount;
      expectedUser: SupportActorUser;
    };
    validAlternateClaims: {
      token: string;
      expectedEnvironmentUuid: string;
      expectedAccount: SupportAccount;
      expectedUser: SupportActorUser;
    };
    mismatchedEnvironment: { token: string; expectedEnvironmentUuid: string };
    missingEnvironment: { token: string; expectedEnvironmentUuid: string };
    missingAccount: { token: string; expectedEnvironmentUuid: string };
  };
};

const fixture = JSON.parse(
  readFileSync(new URL("../../contract-fixtures/support-desk.json", import.meta.url), "utf8"),
) as SupportDeskFixture;

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      ...(status === 204 ? {} : { "content-type": "application/json" }),
      ...extraHeaders,
    },
  });
}

describe("SupportClient and SupportEnvironmentClient", () => {
  it("runs all 12 client-server support operations against contract-fixtures/support-desk.json", async () => {
    const zipBytes = new TextEncoder().encode("PK\x03\x04support-export");
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.openTicketResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.listTicketsResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.ticketDetailResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.listMessagesResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.addMessageResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.resolveTicketResponse, 200))
      .mockResolvedValueOnce(jsonResponse(null, 204))
      .mockResolvedValueOnce(jsonResponse(fixture.uploadAttachmentResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.downloadLinkResponse, 201))
      .mockResolvedValueOnce(new Response(zipBytes, { status: 200, headers: { "content-type": "application/zip" } }))
      .mockResolvedValueOnce(jsonResponse(fixture.eraseAccountResponse, 200))
      .mockResolvedValueOnce(jsonResponse(fixture.anonymiseRequesterResponse, 200));

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "support-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });
    const envClient = client.support.environment(fixture.ids.environmentUuid);

    const opened = await envClient.openTicket(fixture.openTicketRequest, { idempotencyKey: "idem-open-1" });
    expect(opened.ticketUuid).toBe(fixture.ids.ticketUuid);
    expect(opened.number).toBe(1042);

    const listed = await envClient.listTickets({
      accountId: fixture.ids.accountId,
      userId: fixture.ids.requesterId,
      status: "waiting_on_support",
      limit: 25,
      cursor: "c1",
    });
    expect(listed.items).toHaveLength(1);
    expect(listed.nextCursor).toBe("eyJvIjoxfQ");

    const detail = await envClient.getTicket(fixture.ids.ticketUuid, fixture.ids.accountId, {
      userId: fixture.ids.requesterId,
    });
    expect(detail.participants).toHaveLength(1);
    expect(detail.links).toHaveLength(1);

    const messages = await envClient.listMessages(fixture.ids.ticketUuid, fixture.ids.accountId);
    expect(messages.items).toHaveLength(1);
    expect("kindSlug" in messages.items[0]).toBe(false);

    const added = await envClient.addMessage(fixture.ids.ticketUuid, fixture.addMessageRequest, {
      idempotencyKey: "idem-msg-1",
    });
    expect(added.sequence).toBe(2);

    const resolved = await envClient.resolveTicket(fixture.ids.ticketUuid, fixture.resolveTicketRequest);
    expect(resolved.statusSlug).toBe("resolved");

    await envClient.markRead(fixture.ids.ticketUuid, fixture.markReadRequest);

    const uploaded = await envClient.uploadAttachment(
      fixture.ids.accountId,
      "screenshot.png",
      new TextEncoder().encode("png-bytes"),
    );
    expect(uploaded.attachmentUuid).toBe(fixture.ids.attachmentUuid);

    const link = await envClient.createAttachmentLink(fixture.ids.attachmentUuid, fixture.createAttachmentLinkRequest);
    expect(link.url).toContain("tok-123");

    const exported = await envClient.exportAccount(fixture.ids.accountId);
    expect(new TextDecoder().decode(exported)).toBe("PK\x03\x04support-export");

    const erased = await envClient.eraseAccount(fixture.ids.accountId);
    expect(erased.erasedTickets).toBe(1);

    const anon = await envClient.anonymiseRequester(fixture.ids.requesterId);
    expect(anon.name).toBe("Deleted user");

    // Verify Idempotency-Key headers and multipart payload
    const openHeaders = (fetchImpl.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(openHeaders["Idempotency-Key"]).toBe("idem-open-1");
    const msgHeaders = (fetchImpl.mock.calls[4][1] as RequestInit).headers as Record<string, string>;
    expect(msgHeaders["Idempotency-Key"]).toBe("idem-msg-1");
    const uploadInit = fetchImpl.mock.calls[7][1] as RequestInit;
    const uploadHeaders = uploadInit.headers as Record<string, string>;
    expect(uploadHeaders["Content-Type"]).toContain("multipart/form-data; boundary=");
    const uploadBody = new TextDecoder().decode(uploadInit.body as Uint8Array);
    expect(uploadBody).toContain('name="accountId"');
    expect(uploadBody).toContain(fixture.ids.accountId);
    expect(uploadBody).toContain('filename="screenshot.png"');
    expect(uploadBody).toContain("png-bytes");
  });

  it("runs all 20 staff/desk operations and 4 environment server credential operations", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(fixture.staff.listDesksResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.createDeskResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.listQueueResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.deskSettingsResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.deskSettingsResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.deskStatusResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.listMailboxesResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.mailbox, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.mailbox))
      .mockResolvedValueOnce(jsonResponse(fixture.openTicketResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffTicketDetailResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffReplyMessage, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffNoteMessage, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffTicket))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffTicket))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffDraft))
      .mockResolvedValueOnce(jsonResponse(null, 204))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.retryDeliveryResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.exportResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.exportResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.environmentServerCredentials.listResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.environmentServerCredentials.createResponse, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.environmentServerCredentials.updateResponse))
      .mockResolvedValueOnce(jsonResponse(null, 204));

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "staff-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    expect((await client.support.listDesks()).items).toHaveLength(1);
    expect((await client.support.createDesk(fixture.staff.createDeskRequest)).desk.deskUuid).toBe(fixture.ids.deskUuid);
    expect((await client.support.listQueue({ view: "waiting", query: "backups" })).items).toHaveLength(1);
    expect((await client.support.getDeskSettings(fixture.ids.deskUuid)).environmentNoticeStaff).toHaveLength(1);
    expect(
      (await client.support.updateDeskSettings(fixture.ids.deskUuid, fixture.staff.updateDeskSettingsRequest)).desk
        .deskUuid,
    ).toBe(fixture.ids.deskUuid);
    const status = await client.support.getDeskStatus(fixture.ids.deskUuid);
    expect(status.failedDeliveryCount).toBe(1);
    expect(status.usageToday.emailsSent).toBe(25);
    expect(status.fairUseCaps.maxEmailsPerDay).toBe(5000);
    expect((await client.support.listMailboxes(fixture.ids.deskUuid)).items).toHaveLength(1);
    expect((await client.support.createMailbox(fixture.ids.deskUuid, fixture.staff.createMailboxRequest)).name).toBe(
      "General",
    );
    expect(
      (
        await client.support.updateMailbox(
          fixture.ids.deskUuid,
          fixture.ids.mailboxUuid,
          fixture.staff.updateMailboxRequest,
        )
      ).mailboxUuid,
    ).toBe(fixture.ids.mailboxUuid);
    expect(
      (
        await client.support.openStaffTicket(fixture.ids.deskUuid, fixture.staff.openStaffTicketRequest, {
          idempotencyKey: "idem-staff-open",
        })
      ).ticketUuid,
    ).toBe(fixture.ids.ticketUuid);
    expect((await client.support.getStaffTicket(fixture.ids.deskUuid, fixture.ids.ticketUuid)).messages).toHaveLength(
      2,
    );
    expect(
      (
        await client.support.replyStaffTicket(
          fixture.ids.deskUuid,
          fixture.ids.ticketUuid,
          fixture.staff.replyStaffTicketRequest,
          { idempotencyKey: "idem-staff-reply" },
        )
      ).kindSlug,
    ).toBe("public");
    expect(
      (
        await client.support.addStaffNote(
          fixture.ids.deskUuid,
          fixture.ids.ticketUuid,
          fixture.staff.addStaffNoteRequest,
          { idempotencyKey: "idem-staff-note" },
        )
      ).kindSlug,
    ).toBe("note");
    expect(
      (
        await client.support.assignTicket(
          fixture.ids.deskUuid,
          fixture.ids.ticketUuid,
          fixture.staff.assignTicketRequest,
        )
      ).ticketUuid,
    ).toBe(fixture.ids.ticketUuid);
    expect((await client.support.resolveStaffTicket(fixture.ids.deskUuid, fixture.ids.ticketUuid)).ticketUuid).toBe(
      fixture.ids.ticketUuid,
    );
    expect(
      (await client.support.saveDraft(fixture.ids.deskUuid, fixture.ids.ticketUuid, fixture.staff.saveDraftRequest))
        .kindSlug,
    ).toBe("public");
    await client.support.deleteDraft(fixture.ids.deskUuid, fixture.ids.ticketUuid, "note");
    expect((await client.support.retryDelivery(fixture.ids.deskUuid, fixture.ids.deliveryUuid)).deliveryUuid).toBe(
      fixture.ids.deliveryUuid,
    );
    expect((await client.support.createExport(fixture.ids.deskUuid)).exportUuid).toBe(fixture.ids.exportUuid);
    expect((await client.support.getExport(fixture.ids.deskUuid, fixture.ids.exportUuid)).status).toBe("ready");

    // Environment server credentials (P0d)
    const listedCreds = await client.admin.authProjects.listEnvironmentServerCredentials(fixture.ids.environmentUuid);
    expect(listedCreds.credentials).toHaveLength(1);
    const createdCred = await client.admin.authProjects.createEnvironmentServerCredential(
      fixture.ids.environmentUuid,
      fixture.environmentServerCredentials.createRequest,
    );
    expect(createdCred.clientSecret).toBe("sec-once-only");
    const updatedCred = await client.admin.authProjects.updateEnvironmentServerCredential(
      fixture.ids.environmentUuid,
      fixture.ids.clientId,
      fixture.environmentServerCredentials.updateRequest,
    );
    expect(updatedCred.services).toEqual(["support", "files"]);
    await client.admin.authProjects.deleteEnvironmentServerCredential(
      fixture.ids.environmentUuid,
      fixture.ids.clientId,
    );
  });

  it("maps every support problem code and 503/transport unavailable to typed SupportError", async () => {
    for (const [name, tc] of Object.entries(fixture.errors)) {
      const fetchImpl = vi
        .fn()
        .mockResolvedValueOnce(
          jsonResponse(
            tc.body,
            tc.status,
            tc.retryAfterSeconds ? { "Retry-After": String(tc.retryAfterSeconds) } : undefined,
          ),
        );
      const client = new CustdClient({
        baseUrl: "http://localhost:8080",
        getToken: () => "tok",
        fetch: fetchImpl as unknown as typeof fetch,
      });
      const envClient = client.support.environment(fixture.ids.environmentUuid);

      let caught: unknown;
      try {
        await envClient.openTicket(fixture.openTicketRequest, { idempotencyKey: `idem-${name}` });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(SupportError);
      const sErr = caught as SupportError;
      expect(sErr.code).toBe(tc.expectedCode);
      expect(sErr.unavailable).toBe(tc.expectedUnavailable);
      expect(isSupportUnavailableError(sErr)).toBe(tc.expectedUnavailable);
      if (tc.retryAfterSeconds) {
        expect(sErr.retryAfterSeconds).toBe(tc.retryAfterSeconds);
      }
      if (tc.expectedCode === "ticket_changed") {
        expect(sErr.currentLastSequence).toBe(3);
        expect(sErr.newerMessages).toHaveLength(1);
      }
    }

    // Network/transport failure -> unavailable=true
    const failingFetch = vi.fn().mockRejectedValueOnce(new TypeError("network down"));
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "tok",
      fetch: failingFetch as unknown as typeof fetch,
    });
    await expect(
      client.support.environment(fixture.ids.environmentUuid).listTickets({ accountId: fixture.ids.accountId }),
    ).rejects.toSatisfy((err: unknown) => err instanceof SupportError && err.unavailable === true);
  });

  it("extracts Support actor from Custd sign-in JWT and refuses missing or mismatched environments", () => {
    const valid = supportActorFromSignInToken(
      `Bearer ${fixture.signInTokens.validMatching.token}`,
      fixture.signInTokens.validMatching.expectedEnvironmentUuid,
    );
    expect(valid.account).toEqual(fixture.signInTokens.validMatching.expectedAccount);
    expect(valid.user).toEqual(fixture.signInTokens.validMatching.expectedUser);

    const alt = supportActorFromSignInToken(
      fixture.signInTokens.validAlternateClaims.token,
      fixture.signInTokens.validAlternateClaims.expectedEnvironmentUuid,
    );
    expect(alt.account).toEqual(fixture.signInTokens.validAlternateClaims.expectedAccount);
    expect(alt.user).toEqual(fixture.signInTokens.validAlternateClaims.expectedUser);

    expect(() =>
      supportActorFromSignInToken(
        fixture.signInTokens.mismatchedEnvironment.token,
        fixture.signInTokens.mismatchedEnvironment.expectedEnvironmentUuid,
      ),
    ).toThrow(/environment/i);
    expect(() =>
      supportActorFromSignInToken(
        fixture.signInTokens.missingEnvironment.token,
        fixture.signInTokens.missingEnvironment.expectedEnvironmentUuid,
      ),
    ).toThrow(/environment/i);
    expect(() =>
      supportActorFromSignInToken(
        fixture.signInTokens.missingAccount.token,
        fixture.signInTokens.missingAccount.expectedEnvironmentUuid,
      ),
    ).toThrow(/organisation|account/i);
    expect(() => supportActorFromSignInToken("not-a-jwt", fixture.ids.environmentUuid)).toThrow();
  });

  it("supports desk environments, mailbox sources, ticket links, staff attachments, requesters, errorUuid filter, and PublicMessage.attachments (SF7/SF8)", async () => {
    const sampleSource = {
      sourceUuid: "src-1",
      mailboxUuid: fixture.ids.mailboxUuid,
      sourceSlug: "email",
      state: "active",
      intakeAddress: "support@example.test",
      testVerified: true,
      createdAt: "2026-12-21T00:00:00Z",
    };
    const sampleEnv = {
      deskUuid: fixture.ids.deskUuid,
      environmentUuid: fixture.ids.environmentUuid,
      appName: "Meridian",
      createdAt: "2026-12-21T00:00:00Z",
      updatedAt: "2026-12-21T00:00:00Z",
    };
    const heldMail = {
      openedCount: 1,
      failedCount: 2,
      failures: [
        { inboundUuid: "in-1", code: "rate_limited", message: "Too many emails" },
        { inboundUuid: "in-2", message: "Try again" },
      ],
    };
    const sampleLink = {
      linkUuid: "lnk-1",
      kind: "error_issue",
      id: "err-1",
      appEnvironmentUuid: fixture.ids.environmentUuid,
      consolePath: "/errors/err-1",
    };
    const sampleAttachment = {
      attachmentUuid: "att-staff-1",
      filename: "logs.txt",
      contentType: "text/plain",
      sizeBytes: 9,
      createdAt: "2026-12-21T00:00:00Z",
    };
    const fileBytes = new TextEncoder().encode("log-bytes");

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ items: [sampleEnv] }))
      .mockResolvedValueOnce(jsonResponse(sampleEnv))
      .mockResolvedValueOnce(jsonResponse(null, 204))
      .mockResolvedValueOnce(jsonResponse(sampleSource, 201))
      .mockResolvedValueOnce(jsonResponse(null, 204))
      .mockResolvedValueOnce(
        jsonResponse(
          { sourceUuid: "src-1", sentTo: "ops@example.test", messageId: "m-1", sentAt: "2026-12-21T00:00:00Z" },
          202,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ ...heldMail, tickets: [fixture.staff.staffTicket] }))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.listQueueResponse))
      .mockResolvedValueOnce(jsonResponse(sampleLink, 201))
      .mockResolvedValueOnce(jsonResponse(null, 204))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffTicket))
      .mockResolvedValueOnce(jsonResponse(fixture.staff.staffTicket))
      .mockResolvedValueOnce(jsonResponse(sampleAttachment, 201))
      .mockResolvedValueOnce(jsonResponse(fixture.downloadLinkResponse, 201))
      .mockResolvedValueOnce(
        jsonResponse({
          items: [
            {
              requester: fixture.anonymiseRequesterResponse,
              ticketCount: 3,
            },
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse(fixture.anonymiseRequesterResponse))
      .mockResolvedValueOnce(jsonResponse(fixture.eraseAccountResponse))
      .mockResolvedValueOnce(new Response(fileBytes, { status: 200, headers: { "content-type": "text/plain" } }))
      .mockResolvedValueOnce(new Response("PKzip", { status: 200, headers: { "content-type": "application/zip" } }))
      .mockResolvedValueOnce(
        jsonResponse({
          items: [
            {
              ...(fixture.listMessagesResponse.items as Array<Record<string, unknown>>)[0],
              attachments: [sampleAttachment],
            },
          ],
        }),
      );

    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "staff-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });
    const d = fixture.ids.deskUuid;
    const t = fixture.ids.ticketUuid;

    expect((await client.support.listDeskEnvironments(d)).items).toEqual([sampleEnv]);
    expect(
      (await client.support.connectDeskEnvironment(d, fixture.ids.environmentUuid, { appName: "Meridian" })).appName,
    ).toBe("Meridian");
    await client.support.disconnectDeskEnvironment(d, fixture.ids.environmentUuid);

    expect(
      (await client.support.addMailboxSource(d, fixture.ids.mailboxUuid, { sourceSlug: "email" })).sourceUuid,
    ).toBe("src-1");
    await client.support.deleteMailboxSource(d, "src-1");
    expect((await client.support.testMailboxSource(d, "src-1", { forwardEmail: "ops@example.test" })).messageId).toBe(
      "m-1",
    );
    const opened = await client.support.openHeldMailboxMail(d, "src-1");
    expect(opened).toMatchObject(heldMail);
    expect(opened.failures?.map((failure) => failure.code)).toEqual(["rate_limited", undefined]);

    await client.support.listQueue({ errorUuid: "err-1" });

    expect((await client.support.addStaffTicketLink(d, t, { kind: "error_issue", targetUuid: "err-1" })).linkUuid).toBe(
      "lnk-1",
    );
    await client.support.deleteStaffTicketLink(d, t, "lnk-1");
    expect((await client.support.moveTicketMailbox(d, t, { mailboxUuid: fixture.ids.mailboxUuid })).ticketUuid).toBe(t);
    expect(
      (
        await client.support.linkTicketAccount(d, t, {
          environmentUuid: fixture.ids.environmentUuid,
          accountId: fixture.ids.accountId,
          accountName: "Acme",
        })
      ).ticketUuid,
    ).toBe(t);

    expect((await client.support.uploadStaffAttachment(d, "logs.txt", fileBytes)).attachmentUuid).toBe("att-staff-1");
    expect(
      (await client.support.createStaffAttachmentLink(d, "att-staff-1", { disposition: "inline", ttlSeconds: 60 })).url,
    ).toContain("tok-123");

    const found = await client.support.searchRequesters(d, "ada@example.test");
    expect(found.items[0].ticketCount).toBe(3);
    expect((await client.support.anonymiseStaffRequester(d, fixture.ids.requesterId)).name).toBe("Deleted user");
    expect((await client.support.eraseStaffAccount(d, fixture.ids.accountId)).erasedTickets).toBe(1);

    const downloaded = await client.support.downloadAttachmentByToken("tok-123");
    expect(new TextDecoder().decode(downloaded)).toBe("log-bytes");

    const archive = await client.support.downloadExport(d, fixture.ids.exportUuid);
    expect(archive.contentType).toBe("application/zip");
    expect(await new Response(archive.body).text()).toBe("PKzip");

    const msgs = await client.support.environment(fixture.ids.environmentUuid).listMessages(t, fixture.ids.accountId);
    expect(msgs.items[0].attachments).toEqual([sampleAttachment]);

    const calls = fetchImpl.mock.calls.map(([url, init]) => ({
      method: (init as RequestInit)?.method ?? "GET",
      url: String(url),
    }));
    expect(calls[0]).toEqual({ method: "GET", url: `http://localhost:8080/api/v1/support/desks/${d}/environments` });
    expect(calls[1]).toEqual({
      method: "PUT",
      url: `http://localhost:8080/api/v1/support/desks/${d}/environments/${fixture.ids.environmentUuid}`,
    });
    expect(calls[2]).toEqual({
      method: "DELETE",
      url: `http://localhost:8080/api/v1/support/desks/${d}/environments/${fixture.ids.environmentUuid}`,
    });
    expect(calls[3]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/mailboxes/${fixture.ids.mailboxUuid}/sources`,
    });
    expect(calls[4]).toEqual({
      method: "DELETE",
      url: `http://localhost:8080/api/v1/support/desks/${d}/sources/src-1`,
    });
    expect(calls[5]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/sources/src-1/test`,
    });
    expect(calls[6]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/sources/src-1/open-held`,
    });
    expect(calls[7]).toEqual({ method: "GET", url: "http://localhost:8080/api/v1/support/queue?errorUuid=err-1" });
    expect(calls[8]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/tickets/${t}/links`,
    });
    expect(calls[9]).toEqual({
      method: "DELETE",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/tickets/${t}/links/lnk-1`,
    });
    expect(calls[10]).toEqual({
      method: "PUT",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/tickets/${t}/mailbox`,
    });
    expect(calls[11]).toEqual({
      method: "PUT",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/tickets/${t}/account`,
    });
    expect(calls[12]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/attachments`,
    });
    const staffUploadBody = new TextDecoder().decode((fetchImpl.mock.calls[12][1] as RequestInit).body as Uint8Array);
    expect(staffUploadBody).not.toContain('name="accountId"');
    expect(staffUploadBody).toContain('filename="logs.txt"');
    expect(calls[13]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/attachments/att-staff-1/link`,
    });
    expect(calls[14]).toEqual({
      method: "GET",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/requesters?email=ada%40example.test`,
    });
    expect(calls[15]).toEqual({
      method: "POST",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/requesters/${fixture.ids.requesterId}/anonymise`,
    });
    expect(calls[16]).toEqual({
      method: "DELETE",
      url: `http://localhost:8080/api/v1/support/desks/${d}/staff/accounts/${fixture.ids.accountId}`,
    });
    expect(calls[17]).toEqual({
      method: "GET",
      url: "http://localhost:8080/api/v1/support/downloads/tok-123",
    });
    expect(calls[18]).toEqual({
      method: "GET",
      url: `http://localhost:8080/api/v1/support/desks/${d}/exports/${fixture.ids.exportUuid}?download=true`,
    });
  });

  it("works an Inbox: staff, counts, live grant, reopen, and a reply taken back", async () => {
    const ticketPath = "/api/v1/support/desks/desk-1/staff/tickets/ticket-1";
    const answers: Record<string, unknown> = {
      "/api/v1/support/staff": fixture.staff.staffMembersResponse,
      "/api/v1/support/queue/summary": fixture.staff.queueSummaryResponse,
      "/api/v1/support/queue/live-grant": fixture.staff.queueLiveGrantResponse,
      [`${ticketPath}/reopen`]: { ticketUuid: "ticket-1" },
      [`${ticketPath}/scheduled-replies`]: fixture.staff.scheduledReplyResponse,
      [`${ticketPath}/scheduled-replies/scheduled-1`]: fixture.staff.scheduledReplyResponse,
    };
    const fetchImpl = vi
      .fn()
      .mockImplementation(async (url: string | URL) => jsonResponse(answers[new URL(String(url)).pathname]));
    const { support } = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "staff-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    expect((await support.listStaff()).items[0]?.isYou).toBe(true);
    expect((await support.getQueueSummary()).unread).toBe(3);
    expect((await support.createQueueLiveGrant()).channel).toBe("inbox");
    expect((await support.reopenStaffTicket("desk-1", "ticket-1")).ticketUuid).toBe("ticket-1");
    const request = { text: "All fixed.", resolve: true };
    const held = await support.scheduleStaffReply("desk-1", "ticket-1", request, { idempotencyKey: "idem-1" });
    expect((await support.cancelScheduledReply("desk-1", "ticket-1", held.scheduledReplyUuid)).text).toBe("All fixed.");
    expect(() => support.cancelScheduledReply("desk-1", "ticket-1", " ")).toThrow("scheduledReplyUuid is required");

    const sent = fetchImpl.mock.calls.map(([url, init]) => [init.method, new URL(String(url)).pathname, init.body]);
    expect(sent).toEqual([
      ["GET", "/api/v1/support/staff", undefined],
      ["GET", "/api/v1/support/queue/summary", undefined],
      ["POST", "/api/v1/support/queue/live-grant", undefined],
      ["POST", `${ticketPath}/reopen`, undefined],
      ["POST", `${ticketPath}/scheduled-replies`, JSON.stringify(request)],
      ["DELETE", `${ticketPath}/scheduled-replies/scheduled-1`, undefined],
    ]);
  });

  it("sorts tickets: tags, saved replies, priority, snooze and merge", async () => {
    const calls = fixture.staff.sortingCalls;
    const sent: unknown[] = [];
    const { support } = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "staff-token",
      fetch: (async (url: string | URL, init?: RequestInit) => {
        const { answer } = calls[sent.length] ?? {};
        const body = init?.body ? { body: JSON.parse(String(init.body)) } : {};
        sent.push({
          method: init?.method,
          path: new URL(String(url)).pathname.replace("/api/v1/support", ""),
          ...body,
        });
        return answer ? jsonResponse(answer) : new Response(null, { status: 204 });
      }) as typeof fetch,
    });
    const at = ["desk-1", "ticket-1"] as const;
    const text = { title: "Password reset", text: "Hi {name}, use the reset link." };

    expect((await support.listTags("desk-1")).tags[0]?.ticketCount).toBe(7);
    expect((await support.renameTag("desk-1", "tag-1", { name: "Billing" })).name).toBe("Billing");
    await support.deleteTag("desk-1", "tag-1");
    expect((await support.changeTicketTags(...at, { add: ["Billing"], remove: ["Old"] })).tags).toHaveLength(1);
    expect((await support.listSavedReplies("desk-1")).savedReplies[0]?.title).toBe("Password reset");
    expect((await support.createSavedReply("desk-1", text)).savedReplyUuid).toBe("reply-1");
    expect((await support.updateSavedReply("desk-1", "reply-1", text)).text).toBe(text.text);
    await support.deleteSavedReply("desk-1", "reply-1");
    expect((await support.setTicketPriority(...at, { priority: "urgent" })).priority).toBe("urgent");
    expect((await support.snoozeTicket(...at, { until: "2026-12-21T09:00:00Z" })).snoozedUntil).toBeTruthy();
    await support.wakeTicket(...at);
    expect((await support.mergeTicket(...at, { intoTicketUuid: "ticket-2" })).mergedInto?.number).toBe(1043);
    expect((await support.unmergeTicket(...at)).mergedInto).toBeUndefined();

    expect(sent).toEqual(calls.map(({ answer, ...call }) => call));
    expect(() => support.setTicketPriority("desk-1", " ", { priority: "normal" })).toThrow("ticketUuid is required");
  });

  it("lists who gets ticket emails and changes one person", async () => {
    const answer = {
      items: [{ userUuid: "user-1", name: "Priya Shah", email: "priya@example.com", enabled: false }],
      everyoneTurnedOff: true,
    };
    const fetchImpl = vi.fn().mockImplementation(async () => jsonResponse(answer));
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "staff-token",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    expect(await client.support.listTicketEmailStaff()).toEqual(answer);
    expect((await client.support.setTicketEmailStaff("user-1", false)).everyoneTurnedOff).toBe(true);
    expect(() => client.support.setTicketEmailStaff(" ", false)).toThrow("userUuid is required");

    const sent = fetchImpl.mock.calls.map(([url, init]) => [init.method, new URL(String(url)).pathname, init.body]);
    expect(sent).toEqual([
      ["GET", "/api/v1/support/ticket-emails/staff", undefined],
      ["PUT", "/api/v1/support/ticket-emails/staff/user-1", JSON.stringify({ enabled: false })],
    ]);
  });

  it("replaces app and environment server credentials and types optional SF14 support fields", async () => {
    const replacedApp = {
      clientId: "app-srv-1",
      clientSecret: "sec-new-app",
      app: "meridian",
      environmentId: fixture.ids.environmentUuid,
      scope: "apps.audit.write",
      scopes: ["apps.audit.write"],
      services: ["support"],
    };
    const replacedEnv = {
      clientId: "env-srv-1",
      clientSecret: "sec-new-env",
      environmentId: fixture.ids.environmentUuid,
      scope: "support.manage",
      scopes: ["support.manage"],
      services: ["support", "files"],
    };
    const baseQueueItems = (fixture.staff.listQueueResponse as { items: Array<{ ticket: Record<string, unknown> }> })
      .items;
    const queue = {
      items: [
        {
          ticket: {
            ...baseQueueItems[0].ticket,
            hasFailedDelivery: true,
          },
          deskName: "Main",
          mailboxName: "Inbox",
          unreadCount: 1,
          hasFailedDelivery: true,
        },
      ],
      totalCount: 1,
      heldCount: 2,
      heldSourceUuid: "src-held-1",
      heldDeskUuid: fixture.ids.deskUuid,
    };
    const detail = {
      ...fixture.staff.staffTicketDetailResponse,
      activeWriters: [
        {
          staffUserUuid: "user-1",
          authorName: "Alice Writer",
          kindSlug: "public",
          updatedAt: "2026-12-21T00:00:00Z",
        },
      ],
    };

    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(replacedApp))
      .mockResolvedValueOnce(jsonResponse(replacedEnv))
      .mockResolvedValueOnce(jsonResponse(queue))
      .mockResolvedValueOnce(jsonResponse(detail));
    const client = new CustdClient({
      baseUrl: "http://localhost:8080",
      getToken: () => "tok",
      fetch: fetchImpl as unknown as typeof fetch,
    });

    expect(await client.admin.authProjects.replaceAppServerCredential("meridian", "app-srv-1")).toEqual(replacedApp);
    expect(
      await client.admin.authProjects.replaceEnvironmentServerCredential(fixture.ids.environmentUuid, "env-srv-1"),
    ).toEqual(replacedEnv);
    const gotQueue = await client.support.listQueue();
    expect(gotQueue.heldCount).toBe(2);
    expect(gotQueue.heldSourceUuid).toBe("src-held-1");
    expect(gotQueue.heldDeskUuid).toBe(fixture.ids.deskUuid);
    expect(gotQueue.items[0].hasFailedDelivery).toBe(true);
    expect(gotQueue.items[0].ticket.hasFailedDelivery).toBe(true);
    const gotDetail = await client.support.getStaffTicket(fixture.ids.deskUuid, fixture.ids.ticketUuid);
    expect(gotDetail.activeWriters[0].authorName).toBe("Alice Writer");

    expect(fetchImpl.mock.calls[0][0]).toBe(
      "http://localhost:8080/api/v1/admin/apps/meridian/server-credentials/app-srv-1/replace",
    );
    expect((fetchImpl.mock.calls[0][1] as RequestInit).method).toBe("POST");
    expect(fetchImpl.mock.calls[1][0]).toBe(
      `http://localhost:8080/api/v1/admin/environments/${fixture.ids.environmentUuid}/server-credentials/env-srv-1/replace`,
    );
    expect((fetchImpl.mock.calls[1][1] as RequestInit).method).toBe("POST");
  });
});
