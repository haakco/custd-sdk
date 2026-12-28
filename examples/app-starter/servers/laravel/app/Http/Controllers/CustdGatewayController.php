<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use HaakCo\Custd\App\AppUserGateway;
use HaakCo\Custd\App\AppUserGatewayRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** Serves Custd's ready-made screens (team, inbox, CSV import) to the web app. */
final class CustdGatewayController
{
    public function __invoke(Request $request, AppUserGateway $gateway): Response
    {
        $answer = $gateway->handle(new AppUserGatewayRequest(
            method: $request->method(),
            path: substr($request->getPathInfo(), strlen(AppUserGateway::PREFIX)),
            query: array_filter($request->query->all(), is_string(...)),
            body: $request->getContent(),
            bearerToken: $request->bearerToken() ?? '',
        ));

        return new Response($answer->body, $answer->status, $answer->headers);
    }
}
