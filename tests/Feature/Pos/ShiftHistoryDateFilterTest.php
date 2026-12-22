<?php

namespace Tests\Feature\Pos;

use App\Models\CashRegisterShift;
use App\Models\Outlet;
use Carbon\Carbon;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ShiftHistoryDateFilterTest extends TestCase
{
    use RefreshDatabase;

    private function buatShift(User $kasir, Outlet $outlet, string $openedAt, string $createdAt): CashRegisterShift
    {
        return CashRegisterShift::create([
            'user_id' => $kasir->id,
            'outlet_id' => $outlet->id,
            'opened_at' => $openedAt,
            'starting_cash' => 100000,
            'status' => 'open',
            'created_at' => $createdAt,
        ]);
    }

    public function test_riwayat_shift_filter_berdasarkan_opened_at_dan_rentang_dari_sampai(): void
    {
        $outlet = Outlet::factory()->create();
        $outletLain = Outlet::factory()->create();
        $kasir = User::factory()->create(['role' => 'cashier', 'outlet_id' => $outlet->id]);

        $pagi = $this->buatShift($kasir, $outlet, '2026-12-16 07:30:00', '2026-12-15 23:30:00');
        $sore = $this->buatShift($kasir, $outlet, '2026-12-18 19:11:50', '2026-12-18 11:11:50');
        $hariIni = $this->buatShift($kasir, $outlet, '2026-12-22 16:56:56', '2026-12-22 08:56:56');
        $outletLainShift = $this->buatShift($kasir, $outletLain, '2026-12-18 10:00:00', '2026-12-18 02:00:00');

        $response = $this->actingAs($kasir)
            ->getJson('/pos/riwayat-shift?dari=2026-12-16&sampai=2026-12-18')
            ->assertOk()
            ->assertJsonCount(2);

        $ids = collect($response->json())->pluck('id')->all();

        $this->assertContains($pagi->id, $ids);
        $this->assertContains($sore->id, $ids);
        $this->assertNotContains($hariIni->id, $ids);
        $this->assertNotContains($outletLainShift->id, $ids);
    }

    public function test_riwayat_shift_default_hanya_shift_hari_ini_wita(): void
    {
        $outlet = Outlet::factory()->create();
        $kasir = User::factory()->create(['role' => 'cashier', 'outlet_id' => $outlet->id]);

        $sekarangWita = Carbon::now('Asia/Makassar');
        $lamaWita = $sekarangWita->copy()->subDays(4);
        $lama = $this->buatShift(
            $kasir,
            $outlet,
            $lamaWita->format('Y-m-d H:i:s'),
            $lamaWita->copy()->utc()->format('Y-m-d H:i:s')
        );
        $hariIni = $this->buatShift(
            $kasir,
            $outlet,
            $sekarangWita->format('Y-m-d H:i:s'),
            $sekarangWita->copy()->utc()->format('Y-m-d H:i:s')
        );

        $response = $this->actingAs($kasir)
            ->getJson('/pos/riwayat-shift')
            ->assertOk()
            ->assertJsonCount(1);

        $this->assertEquals([$hariIni->id], collect($response->json())->pluck('id')->all());
        $this->assertNotContains($lama->id, collect($response->json())->pluck('id')->all());
    }

    public function test_riwayat_shift_menolak_rentang_terbalik(): void
    {
        $outlet = Outlet::factory()->create();
        $kasir = User::factory()->create(['role' => 'cashier', 'outlet_id' => $outlet->id]);

        $this->actingAs($kasir)
            ->getJson('/pos/riwayat-shift?dari=2026-12-20&sampai=2026-12-18')
            ->assertStatus(422);
    }
}
