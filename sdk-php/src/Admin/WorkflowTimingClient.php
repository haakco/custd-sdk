<?php

declare(strict_types=1);

namespace HaakCo\Custd\Admin;

use HaakCo\Custd\Admin\WorkflowTiming\BatchResult;
use HaakCo\Custd\Admin\WorkflowTiming\Observation;
use HaakCo\Custd\Admin\WorkflowTiming\ObservationResult;

/**
 * WorkflowTimingClient records work another system performed.
 *
 * Custd is not the controller here: the consumer keeps ownership of its own
 * lifecycle and reports the facts it observed after its own commit. Nothing in
 * this client executes, schedules, retries or cancels the consumer's work, and
 * every append is idempotent through the caller's deterministic key.
 */
final class WorkflowTimingClient
{
    use ApiClient;
    use WorkflowTimingClientOperations;

    private const MAX_BATCH_FACTS = 10000;
    private const MAX_BATCH_BYTES = 1 << 20;

    /**
     * append records one observed fact. Use the BatchResult::requireAccepted()
     * result rather than the transport status: a rejected item is not an append.
     */
    public function append(string $companySlug, Observation $observation): BatchResult
    {
        return $this->send('/observations', $companySlug, ['observation' => $observation->toPayload()]);
    }

    /**
     * appendBatch splits imports into requests of at most 10,000 facts and 1 MiB
     * of JSON. Results retain their original input indexes. Each request commits
     * independently; after a transport error, replay the same idempotency keys.
     * Call requireAccepted() to detect item rejections in every chunk.
     *
     * @param list<Observation> $observations
     */
    public function appendBatch(string $companySlug, array $observations): BatchResult
    {
        $chunks = $this->observationChunks($observations);
        $results = [];
        $accepted = $rejected = $duplicates = $offset = 0;
        foreach ($chunks as $chunk) {
            $sent = array_map(static fn (Observation $item): array => $item->toPayload(), $chunk);
            $batch = $this->send('/observations:batch', $companySlug, ['observations' => $sent]);
            $this->validateBatchResult($batch, count($chunk));
            foreach ($batch->results as $item) {
                $results[] = new ObservationResult(
                    $item->index + $offset,
                    $item->accepted,
                    $item->duplicate,
                    $item->workflowKey,
                    $item->externalRunId,
                    $item->idempotencyKey,
                    $item->runUuid,
                    $item->factUuid,
                    $item->errorCode,
                    $item->errorMessage,
                );
            }
            $accepted += $batch->accepted;
            $rejected += $batch->rejected;
            $duplicates += $batch->duplicates;
            $offset += count($chunk);
        }
        return new BatchResult($results, $accepted, $rejected, $duplicates);
    }

    /** @param list<Observation> $observations
     *  @return list<list<Observation>>
     */
    private function observationChunks(array $observations): array
    {
        if ($observations === []) {
            throw new \InvalidArgumentException('custd: at least one workflow timing observation is required');
        }
        $envelopeBytes = strlen('{"observations":[]}');
        $chunks = [];
        $start = 0;
        $size = $envelopeBytes;
        foreach ($observations as $index => $observation) {
            $itemBytes = strlen(json_encode($observation->toPayload(), JSON_THROW_ON_ERROR)) + 1;
            if ($envelopeBytes + $itemBytes > self::MAX_BATCH_BYTES) {
                throw new \InvalidArgumentException("custd: workflow timing observation {$index} exceeds the 1 MiB request limit");
            }
            if ($size + $itemBytes > self::MAX_BATCH_BYTES || $index - $start === self::MAX_BATCH_FACTS) {
                $chunks[] = array_slice($observations, $start, $index - $start);
                $start = $index;
                $size = $envelopeBytes;
            }
            $size += $itemBytes;
        }
        $chunks[] = array_slice($observations, $start);
        return $chunks;
    }

    private function validateBatchResult(BatchResult $batch, int $count): void
    {
        $accepted = $rejected = $duplicates = 0;
        foreach ($batch->results as $index => $item) {
            if ($item->index !== $index) {
                throw new \UnexpectedValueException('custd: workflow timing response has invalid item indexes');
            }
            if ($item->accepted) {
                $accepted++;
            } else {
                $rejected++;
            }
            if ($item->duplicate) {
                $duplicates++;
            }
        }
        if (count($batch->results) !== $count || $batch->accepted !== $accepted
            || $batch->rejected !== $rejected || $batch->duplicates !== $duplicates) {
            throw new \UnexpectedValueException('custd: workflow timing response does not account for every input; replay with the same idempotency keys');
        }
    }

    /** correct appends a superseding fact for an accepted observation. */
    public function correct(string $companySlug, Observation $observation): BatchResult
    {
        return $this->send('/corrections', $companySlug, ['observation' => $observation->toPayload()]);
    }

    /** @param array<string, mixed> $body */
    private function send(string $path, string $companySlug, array $body): BatchResult
    {
        return BatchResult::fromPayload(
            $this->http->object('POST', '/api/v1/admin/workflow-timings' . $path, ['companySlug' => $companySlug], $body),
        );
    }
}
