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
    public function __construct(private readonly Handler $handler)
    {
    }

    public function __invoke(Request $request): Response
    {
        $answer = $this->handler->handle(new CallRequest(
            $request->header(CustdSignature::WORKFLOW_HEADER),
            $request->getContent(),
            $request->header(CustdSignature::WORKFLOW_PREVIOUS_HEADER),
        ));

        return new Response($answer->body, $answer->status, $answer->headers);
    }
}
