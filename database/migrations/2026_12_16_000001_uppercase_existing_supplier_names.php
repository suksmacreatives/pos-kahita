<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('suppliers')->update([
            'nama' => DB::raw('UPPER(nama)'),
        ]);
    }

    public function down(): void
    {
    }
};
