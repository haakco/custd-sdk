<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Middleware\ValidatePostSize as ValidateEveryPostSize;

/**
 * PHP's post_max_size limits POST only. Attachments are sent with PUT, and have their own limit in
 * {@see \App\Http\Controllers\AttachmentController}.
 */
final class ValidatePostSize extends ValidateEveryPostSize
{
    public function handle($request, Closure $next)
    {
        return $request->isMethod('PUT') ? $next($request) : parent::handle($request, $next);
    }
}
