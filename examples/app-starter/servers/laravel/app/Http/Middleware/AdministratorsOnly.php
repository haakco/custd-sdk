<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class AdministratorsOnly
{
    public function handle(Request $request, Closure $next): Response
    {
        $person = $request->user();
        abort_unless(in_array('administrator', [$person->role, ...$person->roles], true), 403, 'administrator_required');

        return $next($request);
    }
}
