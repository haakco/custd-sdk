<?php

declare(strict_types=1);

namespace HaakCo\Custd\Tests\Surface;

use HaakCo\Custd\CustdClient;
use HaakCo\Custd\Reviews as RV;
use HaakCo\Custd\Workflows as WF;

/** WorkflowRows are the conformance rows for durable workflows and app reviews. */
final class WorkflowRows
{
    /** @return list<array{string, string, array<string, string>, \Closure}> */
    public static function rows(): array
    {
        return [
            ['workflow-api GET /api/v1/workflows/environments', 'GET', [], fn (CustdClient $c) => $c->workflows()->listWorkflowEnvironments()],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->listWorkflowDefinitions('env-1')],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}', 'GET', ['environmentUuid' => 'env-1', 'workflowKey' => 'backup'], fn (CustdClient $c) => $c->workflows()->getWorkflowDefinition('env-1', 'backup')],
            ['workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/definitions/{workflowKey}', 'PUT', ['environmentUuid' => 'env-1', 'workflowKey' => 'backup'], fn (CustdClient $c) => $c->workflows()->publishWorkflowDefinition('env-1', 'backup', new WF\PublishRequest('Backup', [new WF\Step('copy', WF\StepKind::CALL, ['end'])]))],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/export', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->exportWorkflowData('env-1', 'site-42')],
            ['workflow-api DELETE /api/v1/workflows/environments/{environmentUuid}/references/{reference}', 'DELETE', ['environmentUuid' => 'env-1', 'reference' => 'site-42'], fn (CustdClient $c) => $c->workflows()->eraseWorkflowReference('env-1', 'site-42')],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->listWorkflowRuns('env-1', 'run-9', 10, 'needs_attention', 'site-42', 'backup')],
            ['workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs', 'POST', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->startWorkflowRun('env-1', new WF\StartRunRequest('backup', ['site' => 42], 'site-42', 'backup-site-42'), 'start-1')],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}', 'GET', ['environmentUuid' => 'env-1', 'runUuid' => 'run-1'], fn (CustdClient $c) => $c->workflows()->getWorkflowRun('env-1', 'run-1')],
            ['workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/cancel', 'POST', ['environmentUuid' => 'env-1', 'runUuid' => 'run-1'], fn (CustdClient $c) => $c->workflows()->cancelWorkflowRun('env-1', 'run-1')],
            ['workflow-api POST /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/retry', 'POST', ['environmentUuid' => 'env-1', 'runUuid' => 'run-1'], fn (CustdClient $c) => $c->workflows()->retryWorkflowRun('env-1', 'run-1')],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/runs/{runUuid}/steps', 'GET', ['environmentUuid' => 'env-1', 'runUuid' => 'run-1'], fn (CustdClient $c) => $c->workflows()->listWorkflowRunSteps('env-1', 'run-1', '4', 10)],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/settings', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->getWorkflowSettings('env-1')],
            ['workflow-api PUT /api/v1/workflows/environments/{environmentUuid}/settings', 'PUT', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->putWorkflowSettings('env-1', new WF\PutSettingsRequest('https://hub.example.com/custd', true, 5, 7))],
            ['workflow-api POST /api/v1/workflows/environments/{environmentUuid}/settings/test', 'POST', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->testWorkflowSettings('env-1')],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/signing-secret', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->getWorkflowSigningSecret('env-1')],
            ['workflow-api POST /api/v1/workflows/environments/{environmentUuid}/signing-secret/rotate', 'POST', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->rotateWorkflowSigningSecret('env-1', new WF\RotateSecretRequest(true))],
            ['workflow-api GET /api/v1/workflows/environments/{environmentUuid}/usage', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->workflows()->getWorkflowUsage('env-1', 7)],
            ['workflow-api GET /api/v1/workflows/runs', 'GET', [], fn (CustdClient $c) => $c->workflows()->listCompanyWorkflowRuns('run-9', 10, 'running', 'site-42', 'backup', 'env-1')],
            ['workflow-api GET /api/v1/reviews', 'GET', [], fn (CustdClient $c) => $c->reviews()->listCompanyReviews(cursor: 'review-9', limit: 10, status: 'waiting', typeKey: 'flagged-file', reference: 'site-42', fingerprint: '9f2c', answer: 'safe', environmentUuid: 'env-1')],
            ['workflow-api GET /api/v1/reviews/environments/{environmentUuid}/export', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->reviews()->exportReviews('env-1', 'site-42')],
            ['workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->reviews()->listReviews('env-1', cursor: 'review-9', limit: 10, status: 'decided', typeKey: 'flagged-file', reference: 'site-42', fingerprint: '9f2c', answer: 'safe')],
            ['workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items', 'POST', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->reviews()->createReview('env-1', new RV\CreateReviewRequest([new RV\ReviewEvidence('Changed lines', '+ eval($x);')], '9f2c', 'site-42', 'a.php', 'flagged-file'))],
            ['workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}', 'GET', ['environmentUuid' => 'env-1', 'reviewUuid' => 'review-1'], fn (CustdClient $c) => $c->reviews()->getReview('env-1', 'review-1')],
            ['workflow-api GET /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions', 'GET', ['environmentUuid' => 'env-1', 'reviewUuid' => 'review-1'], fn (CustdClient $c) => $c->reviews()->listReviewDecisions('env-1', 'review-1', 'decision-9', 10)],
            ['workflow-api POST /api/v1/reviews/environments/{environmentUuid}/items/{reviewUuid}/decisions', 'POST', ['environmentUuid' => 'env-1', 'reviewUuid' => 'review-1'], fn (CustdClient $c) => $c->reviews()->decideReview('env-1', 'review-1', new RV\DecideReviewRequest('safe', 'A theme file.'))],
            ['workflow-api DELETE /api/v1/reviews/environments/{environmentUuid}/references/{reference}', 'DELETE', ['environmentUuid' => 'env-1', 'reference' => 'site-42'], fn (CustdClient $c) => $c->reviews()->eraseReviewReference('env-1', 'site-42')],
            ['workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types', 'GET', ['environmentUuid' => 'env-1'], fn (CustdClient $c) => $c->reviews()->listReviewTypes('env-1')],
            ['workflow-api GET /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}', 'GET', ['environmentUuid' => 'env-1', 'typeKey' => 'flagged-file'], fn (CustdClient $c) => $c->reviews()->getReviewType('env-1', 'flagged-file')],
            ['workflow-api PUT /api/v1/reviews/environments/{environmentUuid}/types/{typeKey}', 'PUT', ['environmentUuid' => 'env-1', 'typeKey' => 'flagged-file'], fn (CustdClient $c) => $c->reviews()->declareReviewType('env-1', 'flagged-file', new RV\DeclareReviewTypeRequest([new RV\ReviewAnswer('safe', 'Safe')], 'Flagged file', true))],
        ];
    }
}
