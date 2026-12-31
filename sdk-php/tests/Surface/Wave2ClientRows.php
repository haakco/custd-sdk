<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\Admin\App as App;
use HaakCo\Custd\Admin\AuthProject as AP;
use HaakCo\Custd\AppNotifications as AN;
use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Files as Files;
use HaakCo\Custd\ProjectSecrets as PS;

/** Wave2ClientRows are the conformance rows for files, app notifications, project secrets, app processing, and auth takeover. */
final class Wave2ClientRows
{
    private const ORG = '01950000-0000-7000-8000-000000000001';

    private const ENV = '01950000-0000-7000-8000-000000000030';

    private const PROJ = '01950000-0000-7000-8000-000000000020';

    private const FILE = '01950000-0000-7000-8000-000000000101';

    private const BUCKET = '01950000-0000-7000-8000-000000000301';

    private const BACKUP = '01950000-0000-7000-8000-000000000351';

    private const CRED = '01950000-0000-7000-8000-000000000401';

    private const SECRET = '01950000-0000-7000-8000-000000000801';

    private const BINDING = '01950000-0000-7000-8000-000000000803';

    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        return [
            // Files & Buckets (21)
            ['files-api POST /api/v1/files/organisations/{orgId}/files', 'POST', ['orgId' => self::ORG], fn (CustdClient $c) => $c->files()->uploadFile(self::ORG, 'hello', new Files\UploadFileOptions('document', 'intake.pdf', 'application/pdf', 'k-1', str_repeat('a', 64)))],
            ['files-api PUT /api/v1/files/organisations/{orgId}/files/{fileId}/content', 'PUT', ['orgId' => self::ORG, 'fileId' => self::FILE], fn (CustdClient $c) => $c->files()->replaceFileContent(self::ORG, self::FILE, 'hello', new Files\ReplaceFileContentOptions('intake.pdf', 'application/pdf', str_repeat('a', 64)))],
            ['files-api GET /api/v1/files/organisations/{orgId}/files', 'GET', ['orgId' => self::ORG], fn (CustdClient $c) => $c->files()->listFiles(self::ORG, new Files\ListFilesQuery('document', 10, 0))],
            ['files-api GET /api/v1/files/organisations/{orgId}/files/{fileId}', 'GET', ['orgId' => self::ORG, 'fileId' => self::FILE], fn (CustdClient $c) => $c->files()->getFile(self::ORG, self::FILE)],
            ['files-api POST /api/v1/files/organisations/{orgId}/files/{fileId}/grants', 'POST', ['orgId' => self::ORG, 'fileId' => self::FILE], fn (CustdClient $c) => $c->files()->createDownloadGrant(self::ORG, self::FILE, new Files\CreateDownloadGrantRequest('attachment', 300))],
            ['files-api GET /api/v1/files/downloads/{grantToken}', 'GET', ['grantToken' => 'grant-1'], fn (CustdClient $c) => $c->files()->downloadFile('grant-1', self::ORG, self::ENV)],
            ['files-api DELETE /api/v1/files/organisations/{orgId}/files/{fileId}', 'DELETE', ['orgId' => self::ORG, 'fileId' => self::FILE], fn (CustdClient $c) => $c->files()->deleteFile(self::ORG, self::FILE)],
            ['files-api GET /api/v1/files/organisations/{orgId}/usage', 'GET', ['orgId' => self::ORG], fn (CustdClient $c) => $c->files()->getFileUsage(self::ORG)],
            ['files-api PUT /api/v1/files/organisations/{orgId}/quota', 'PUT', ['orgId' => self::ORG], fn (CustdClient $c) => $c->files()->setFileQuota(self::ORG, new Files\SetFileQuotaRequest(1024, 10))],
            ['files-api GET /api/v1/files/organisations/{orgId}/export', 'GET', ['orgId' => self::ORG], fn (CustdClient $c) => $c->files()->exportOrganisationFiles(self::ORG)],
            ['files-api POST /api/v1/files/organisations/{orgId}/files/lookup-idempotency', 'POST', ['orgId' => self::ORG], fn (CustdClient $c) => $c->files()->lookupIdempotencyKeys(self::ORG, new Files\LookupIdempotencyKeysRequest(['k-1']))],
            ['files-api POST /api/v1/files/environments/{envId}/buckets', 'POST', ['envId' => self::ENV], fn (CustdClient $c) => $c->files()->createBucket(self::ENV, new Files\CreateBucketRequest('exports', 'sse', 1024, 'enabled', 14))],
            ['files-api GET /api/v1/files/environments/{envId}/buckets', 'GET', ['envId' => self::ENV], fn (CustdClient $c) => $c->files()->listBuckets(self::ENV)],
            ['files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}', 'GET', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->getBucket(self::ENV, self::BUCKET)],
            ['files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}', 'DELETE', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->deleteBucket(self::ENV, self::BUCKET)],
            ['files-api PUT /api/v1/files/environments/{envId}/buckets/{bucketId}/versioning', 'PUT', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->updateBucketVersioning(self::ENV, self::BUCKET, new Files\UpdateBucketVersioningRequest('enabled', 30))],
            ['files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/versions', 'GET', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->listBucketVersions(self::ENV, self::BUCKET, new Files\BucketVersionQuery('a/', null, null, 25))],
            ['files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/restore', 'POST', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->restoreBucketObject(self::ENV, self::BUCKET, new Files\RestoreBucketObjectRequest('a/b', 'v1', true))],
            ['files-api GET /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials', 'GET', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->listBucketCredentials(self::ENV, self::BUCKET)],
            ['files-api POST /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials', 'POST', ['envId' => self::ENV, 'bucketId' => self::BUCKET], fn (CustdClient $c) => $c->files()->issueBucketCredential(self::ENV, self::BUCKET)],
            ['files-api DELETE /api/v1/files/environments/{envId}/buckets/{bucketId}/credentials/{credentialId}', 'DELETE', ['envId' => self::ENV, 'bucketId' => self::BUCKET, 'credentialId' => self::CRED], fn (CustdClient $c) => $c->files()->revokeBucketCredential(self::ENV, self::BUCKET, self::CRED)],
            ['files-api POST /api/v1/files/environments/{envId}/sqlite-backups', 'POST', ['envId' => self::ENV], fn (CustdClient $c) => $c->files()->createSqliteBackup(self::ENV, new Files\SqliteBackupCreateRequest('orders-db', '/data/orders.db'))],
            ['files-api GET /api/v1/files/environments/{envId}/sqlite-backups', 'GET', ['envId' => self::ENV], fn (CustdClient $c) => $c->files()->listSqliteBackups(self::ENV)],
            ['files-api GET /api/v1/files/environments/{envId}/sqlite-backups/health', 'GET', ['envId' => self::ENV], fn (CustdClient $c) => $c->files()->getSqliteBackupsHealth(self::ENV)],
            ['files-api GET /api/v1/files/environments/{envId}/sqlite-backups/{backupId}', 'GET', ['envId' => self::ENV, 'backupId' => self::BACKUP], fn (CustdClient $c) => $c->files()->getSqliteBackup(self::ENV, self::BACKUP)],
            ['files-api DELETE /api/v1/files/environments/{envId}/sqlite-backups/{backupId}', 'DELETE', ['envId' => self::ENV, 'backupId' => self::BACKUP], fn (CustdClient $c) => $c->files()->deleteSqliteBackup(self::ENV, self::BACKUP)],
            ['files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/credentials', 'POST', ['envId' => self::ENV, 'backupId' => self::BACKUP], fn (CustdClient $c) => $c->files()->rotateSqliteBackupCredential(self::ENV, self::BACKUP)],
            ['files-api DELETE /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/credentials/{credentialId}', 'DELETE', ['envId' => self::ENV, 'backupId' => self::BACKUP, 'credentialId' => self::CRED], fn (CustdClient $c) => $c->files()->revokeSqliteBackupCredential(self::ENV, self::BACKUP, self::CRED)],
            ['files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/downloads', 'POST', ['envId' => self::ENV, 'backupId' => self::BACKUP], fn (CustdClient $c) => $c->files()->requestSqliteBackupDownload(self::ENV, self::BACKUP, new Files\SqliteBackupRequestDownloadRequest('2026-12-30T14:30:00Z'))],
            ['files-api GET /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/operations', 'GET', ['envId' => self::ENV, 'backupId' => self::BACKUP], fn (CustdClient $c) => $c->files()->listSqliteBackupOperations(self::ENV, self::BACKUP)],
            ['files-api POST /api/v1/files/environments/{envId}/sqlite-backups/{backupId}/verify', 'POST', ['envId' => self::ENV, 'backupId' => self::BACKUP], fn (CustdClient $c) => $c->files()->triggerSqliteBackupVerify(self::ENV, self::BACKUP)],

            // App Notifications (16)
            ['notification-api POST /v1/notifications/environments/{environmentId}/templates', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->createAppNotificationTemplate(self::ENV, new AN\CreateTemplateRequest('reminder', 'email', 'Hello {{name}}', ['name'], 'Hi'))],
            ['notification-api GET /v1/notifications/environments/{environmentId}/templates', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->listAppNotificationTemplates(self::ENV)],
            ['notification-api GET /v1/notifications/environments/{environmentId}/templates/{templateKey}', 'GET', ['environmentId' => self::ENV, 'templateKey' => 'reminder'], fn (CustdClient $c) => $c->appNotifications()->getAppNotificationTemplate(self::ENV, 'reminder', 1)],
            ['notification-api GET /v1/notifications/environments/{environmentId}/templates/{templateKey}/versions/{version}', 'GET', ['environmentId' => self::ENV, 'templateKey' => 'reminder', 'version' => '1'], fn (CustdClient $c) => $c->appNotifications()->getAppNotificationTemplateVersion(self::ENV, 'reminder', 1)],
            ['notification-api POST /v1/notifications/environments/{environmentId}/preview', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->previewAppNotificationTemplate(self::ENV, new AN\TemplatePreviewRequest('reminder', 1, ['name' => 'Alice']))],
            ['notification-api POST /v1/notifications/environments/{environmentId}/templates/{templateKey}/preview', 'POST', ['environmentId' => self::ENV, 'templateKey' => 'reminder'], fn (CustdClient $c) => $c->appNotifications()->previewAppNotificationTemplateByKey(self::ENV, 'reminder', new AN\TemplatePreviewRequest(null, 1, ['name' => 'Alice']))],
            ['notification-api GET /v1/notifications/environments/{environmentId}/sms-provider', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->getAppSmsProvider(self::ENV)],
            ['notification-api PUT /v1/notifications/environments/{environmentId}/sms-provider', 'PUT', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->upsertAppSmsProvider(self::ENV, new AN\UpsertSmsProviderRequest('bulksms', self::SECRET))],
            ['notification-api POST /v1/notifications/environments/{environmentId}/send', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->sendAppNotification(self::ENV, new AN\SendNotificationRequest('reminder', 'src-1', 1, 'a@example.com'))],
            ['notification-api POST /v1/notifications/environments/{environmentId}/cancel', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->cancelAppNotification(self::ENV, new AN\CancelNotificationRequest('src-1'))],
            ['notification-api GET /v1/notifications/environments/{environmentId}/deliveries/{sourceKey}', 'GET', ['environmentId' => self::ENV, 'sourceKey' => 'src-1'], fn (CustdClient $c) => $c->appNotifications()->getAppNotificationStatus(self::ENV, 'src-1')],
            ['notification-api GET /v1/notifications/environments/{environmentId}/captured-messages', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->listCapturedMessages(self::ENV, 'email', 'a@example.com', '2026-12-01T00:00:00Z', 20)],
            ['notification-api GET /v1/notifications/environments/{environmentId}/captured-messages/{messageId}', 'GET', ['environmentId' => self::ENV, 'messageId' => self::FILE], fn (CustdClient $c) => $c->appNotifications()->getCapturedMessage(self::ENV, self::FILE)],
            ['notification-api DELETE /v1/notifications/environments/{environmentId}/captured-messages', 'DELETE', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->appNotifications()->clearCapturedMessages(self::ENV)],

            // Project Secrets (5)
            ['project-secrets PUT /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{name}', 'PUT', ['projectId' => self::PROJ, 'envId' => self::ENV, 'name' => 'openai-vision'], fn (CustdClient $c) => $c->projectSecrets()->putProjectSecret(self::PROJ, self::ENV, 'openai-vision', new PS\PutSecretRequest('OpenAI key', 'sk-test'))],
            ['project-secrets GET /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets', 'GET', ['projectId' => self::PROJ, 'envId' => self::ENV], fn (CustdClient $c) => $c->projectSecrets()->listProjectSecrets(self::PROJ, self::ENV)],
            ['project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}', 'DELETE', ['projectId' => self::PROJ, 'envId' => self::ENV, 'secretId' => self::SECRET], fn (CustdClient $c) => $c->projectSecrets()->deleteProjectSecret(self::PROJ, self::ENV, self::SECRET)],
            ['project-secrets POST /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}/bindings', 'POST', ['projectId' => self::PROJ, 'envId' => self::ENV, 'secretId' => self::SECRET], fn (CustdClient $c) => $c->projectSecrets()->createProjectSecretBinding(self::PROJ, self::ENV, self::SECRET, new PS\CreateBindingRequest('processing-api', 'processing_vision_openai'))],
            ['project-secrets DELETE /api/v1/project-secrets/projects/{projectId}/environments/{envId}/secrets/{secretId}/bindings/{bindingId}', 'DELETE', ['projectId' => self::PROJ, 'envId' => self::ENV, 'secretId' => self::SECRET, 'bindingId' => self::BINDING], fn (CustdClient $c) => $c->projectSecrets()->revokeProjectSecretBinding(self::PROJ, self::ENV, self::SECRET, self::BINDING)],

            // App Processing (8)
            ['processing-api POST /api/v1/processing/environments/{environmentId}/jobs', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->createProcessingJob(self::ENV, new App\AppProcessingCreateJobRequest(self::FILE, self::ORG, App\AppProcessingMode::AUTO))],
            ['processing-api GET /api/v1/processing/environments/{environmentId}/jobs', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->listProcessingJobs(self::ENV, self::ORG, 50, 0)],
            ['processing-api GET /api/v1/processing/environments/{environmentId}/jobs/{jobId}', 'GET', ['environmentId' => self::ENV, 'jobId' => 'job-1'], fn (CustdClient $c) => $c->adminApps()->getProcessingJob(self::ENV, 'job-1', self::ORG)],
            ['processing-api GET /api/v1/processing/environments/{environmentId}/status', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->getProcessingStatus(self::ENV)],
            ['processing-api POST /api/v1/processing/environments/{environmentId}/candidates/merge', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->mergeProcessingCandidates(self::ENV, new App\AppProcessingMergeCandidatesRequest(self::ORG, ['r1', 'r2']))],
            ['processing-api GET /api/v1/processing/environments/{environmentId}/config', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->getAppProcessingConfig(self::ENV)],
            ['processing-api PUT /api/v1/processing/environments/{environmentId}/config', 'PUT', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->updateAppProcessingConfig(self::ENV, new App\AppProcessingConfigUpdateRequest(true, 1000, [new App\AppProcessingDocumentCategory('invoice', 'Invoice')]))],
            ['processing-api GET /api/v1/processing/environments/{environmentId}/usage', 'GET', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->getAppProcessingUsage(self::ENV, '2026-12', self::ORG)],

            // Environment runtime & dev helpers (6)
            ['admin-api POST /api/v1/admin/environments/{environmentId}/audit-events', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->recordEnvironmentAuditEvents(self::ENV, new App\AppAuditEventBatch([new App\AppAuditEvent('evt-1', 'task.created', 'task', App\AppAuditOutcome::SUCCESS, '2026-12-01T00:00:00Z')]))],
            ['admin-api POST /api/v1/admin/environments/{environmentId}/usage', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->recordEnvironmentUsage(self::ENV, new App\AppUsageBatch([new App\AppUsageFact(1, 'tasks', 'count', 1, '2026-12-01T00:00:00Z')]))],
            ['admin-api POST /api/v1/admin/environments/{environmentId}/principal-authority', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->checkEnvironmentPrincipalAuthority(self::ENV, new App\AppPrincipalAuthorityRequest(self::ORG, self::FILE))],
            ['admin-api POST /api/v1/admin/environments/{environmentId}/dev-sessions', 'POST', ['environmentId' => self::ENV], fn (CustdClient $c) => $c->adminApps()->createEnvironmentDevSession(self::ENV, new App\DevSessionCreateRequest(label: 'local', services: ['files', 'notifications']))],
            ['admin-api DELETE /api/v1/admin/environments/{environmentId}/dev-sessions/{clientId}', 'DELETE', ['environmentId' => self::ENV, 'clientId' => 'client-1'], fn (CustdClient $c) => $c->adminApps()->deleteEnvironmentDevSession(self::ENV, 'client-1')],
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/dev-sample-people', 'POST', ['projectId' => self::PROJ, 'environmentId' => self::ENV], fn (CustdClient $c) => $c->adminAuthProjects()->seedAuthProjectDevSamplePeople(self::PROJ, self::ENV, new AP\DevSamplePeopleRequest(true))],

            // Auth Takeover (4)
            ['admin-api POST /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/principals/import', 'POST', ['projectId' => self::PROJ, 'environmentId' => self::ENV], fn (CustdClient $c) => $c->adminAuthProjects()->importApplicationPrincipals(self::PROJ, self::ENV, new AP\PrincipalImportRequest([new AP\PrincipalImportRow('alice@example.com')]))],
            ['admin-api PATCH /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/organisations/{organisationId}', 'PATCH', ['projectId' => self::PROJ, 'environmentId' => self::ENV, 'organisationId' => self::ORG], fn (CustdClient $c) => $c->adminAuthProjects()->updateAuthProjectOrganisation(self::PROJ, self::ENV, self::ORG, new AP\OrganisationPolicyUpdateRequest(true))],
            ['admin-api GET /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks', 'GET', ['projectId' => self::PROJ, 'environmentId' => self::ENV], fn (CustdClient $c) => $c->adminAuthProjects()->getAuthProjectAccountWebhook(self::PROJ, self::ENV)],
            ['admin-api PUT /api/v1/admin/auth-projects/{projectId}/environments/{environmentId}/account-webhooks', 'PUT', ['projectId' => self::PROJ, 'environmentId' => self::ENV], fn (CustdClient $c) => $c->adminAuthProjects()->upsertAuthProjectAccountWebhook(self::PROJ, self::ENV, new AP\EnvironmentAccountWebhookUpsertRequest('https://app.example.com/hook', true, ['principal.suspended']))],
        ];
    }
}
