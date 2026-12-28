<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    /** Every task belongs to one organisation, taken from the verified Custd sign-in. */
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table): void {
            $table->text('id')->primary();
            $table->text('organisation_id');
            $table->text('title');
            $table->boolean('completed')->default(false);
            $table->text('attachment_file_id')->nullable();
            $table->text('attachment_filename')->nullable();
            $table->text('created_by');
            $table->timestampTz('created_at', precision: 6);
            $table->timestampTz('updated_at', precision: 6);
            $table->index(['organisation_id', 'created_at']);
        });
    }
};
