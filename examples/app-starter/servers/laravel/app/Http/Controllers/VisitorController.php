<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use HaakCo\Custd\CustdVisitorAddress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Who Custd says is calling, read the two ways a hosted app can. */
final class VisitorController
{
    /** A null way could not tell. Use the address for rate limits and abuse controls, never one the caller chose. */
    public function __invoke(Request $request): JsonResponse
    {
        // The signed header: Custd signs the address, and the app holds only the public key.
        $signed = CustdVisitorAddress::verify(
            getenv(CustdVisitorAddress::PUBLIC_KEY_ENV) ?: null,
            getenv('CUSTD_ENVIRONMENT_ID') ?: null,
            $request->headers->get(CustdVisitorAddress::HEADER),
        );
        // The forwarded chain: read from the right, past Custd's proxies.
        $forwarded = CustdVisitorAddress::forwarded(
            implode(',', $request->headers->all('x-forwarded-for')),
            getenv(CustdVisitorAddress::TRUSTED_PROXY_CIDRS_ENV) ?: null,
        );

        return new JsonResponse(['address' => $signed ?? $forwarded, 'signed' => $signed, 'forwarded' => $forwarded]);
    }
}
