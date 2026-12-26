<?php

declare(strict_types=1);

use App\Http\Controllers\CustdGatewayController;
use App\Http\Controllers\TaskController;
use HaakCo\Custd\App\AppUserGateway;
use Illuminate\Support\Facades\Route;

Route::get('/healthz', [TaskController::class, 'healthz']);

Route::any(AppUserGateway::PREFIX . '/{path}', CustdGatewayController::class)->where('path', '.*');

Route::prefix('api')->group(function (): void {
    Route::get('/me', [TaskController::class, 'me']);
    Route::get('/tasks', [TaskController::class, 'index']);
    Route::post('/tasks', [TaskController::class, 'store']);
    Route::patch('/tasks/{id}', [TaskController::class, 'update']);
    Route::post('/tasks/{id}/complete', [TaskController::class, 'toggleComplete']);
    Route::delete('/tasks/{id}', [TaskController::class, 'destroy']);
    Route::post('/tasks/{id}/attachment', [TaskController::class, 'uploadAttachment']);
    Route::get('/tasks/{id}/attachment', [TaskController::class, 'downloadAttachment']);
    Route::post('/tasks/{id}/remind', [TaskController::class, 'remind']);
    Route::post('/tasks/{id}/notify', [TaskController::class, 'notify']);
});
