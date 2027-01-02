<?php

declare(strict_types=1);

use App\Http\Controllers\AttachmentController;
use App\Http\Controllers\CustdGatewayController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\VisitorController;
use App\Http\Middleware\SignedIn;
use HaakCo\Custd\App\AppUserGateway;
use Illuminate\Support\Facades\Route;

Route::get('/healthz', static fn (): array => ['ok' => true, 'storage' => 'postgres']);

// No sign-in: it answers each caller with that caller's own address.
Route::get('/api/visitor', VisitorController::class);

// Everything under /api needs a Custd sign-in, even a path that does not exist.
Route::middleware(SignedIn::class)->group(function (): void {
    Route::any(AppUserGateway::PREFIX . '/{path}', CustdGatewayController::class)->where('path', '.*');

    Route::prefix('api')->where(['id' => '[A-Za-z0-9_-]+'])->group(function (): void {
        Route::get('/me', [TaskController::class, 'me']);
        Route::get('/tasks', [TaskController::class, 'index']);
        Route::post('/tasks', [TaskController::class, 'store']);
        Route::patch('/tasks/{id}', [TaskController::class, 'update']);
        Route::delete('/tasks/{id}', [TaskController::class, 'destroy'])->middleware('administrator');
        Route::post('/tasks/{id}/complete', [TaskController::class, 'toggleComplete']);
        Route::post('/tasks/{id}/notify', [TaskController::class, 'notify'])->middleware('administrator');
        Route::put('/tasks/{id}/attachment', [AttachmentController::class, 'store']);
        Route::get('/tasks/{id}/attachment', [AttachmentController::class, 'show']);
        Route::any('/{path}', static fn () => abort(404))->where('path', '.*');
    });
});
