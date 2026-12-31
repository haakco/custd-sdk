<?php

declare(strict_types=1);

namespace HaakCo\LaravelCustd;

use HaakCo\Custd\CustdSignature;
use HaakCo\Custd\Workflows\CallRequest;
use HaakCo\Custd\Workflows\Handler;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The route Custd calls for durable workflows and app reviews. Bind the SDK's Handler in the container, and register this
 * controller in routes/api.php: a route with CSRF protection refuses the calls.
 */
final class AnswerWorkflowCalls
{
    private const MAX_BODY_BYTES = 1024 * 1024;

    public function __construct(private readonly Handler $handler)
    {
    }

    public function __invoke(Request $request): Response
    {
        $body = self::readBoundedBody($request);
        $answer = $this->handler->handle(new CallRequest(
            $request->header(CustdSignature::WORKFLOW_HEADER),
            $body,
            $request->header(CustdSignature::WORKFLOW_PREVIOUS_HEADER),
        ));

        return new Response($answer->body, $answer->status, $answer->headers);
    }

    /**
     * Reads at most MAX_BODY_BYTES + 1 bytes from the request stream so an oversized upload cannot exhaust memory
     * before size and signature checks run.
     */
    private static function readBoundedBody(Request $request): string
    {
        $stream = $request->getContent(asResource: true);
        if (!is_resource($stream)) {
            return '';
        }
        $body = stream_get_contents($stream, self::MAX_BODY_BYTES + 1);

        return is_string($body) ? $body : '';
    }
}
