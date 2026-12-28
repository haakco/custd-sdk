<?php

declare(strict_types=1);

namespace App\Custd;

use Closure;
use Illuminate\Http\JsonResponse;

/** Custd refused or did not answer. The web app sees 502 and the code; the log has the reason. */
final class CustdFailure extends \RuntimeException
{
    private function __construct(private readonly string $errorCode, \Throwable $cause)
    {
        parent::__construct($cause->getMessage(), previous: $cause);
    }

    /**
     * @template T
     * @param Closure(): T $call
     * @return T
     */
    public static function guard(string $errorCode, Closure $call): mixed
    {
        try {
            return $call();
        } catch (\Throwable $error) {
            throw new self($errorCode, $error);
        }
    }

    public function render(): JsonResponse
    {
        return new JsonResponse(['error' => $this->errorCode], 502);
    }
}
