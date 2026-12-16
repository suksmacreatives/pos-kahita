<?php

namespace App\Http\Controllers\POS;

use App\Http\Controllers\Controller;
use App\Models\Transaction;
use App\Models\TransactionItem;
use App\Models\CashRegisterShift;
use App\Models\CashTransaction;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Carbon\Carbon;

class DashboardPosController extends Controller
{
    public function dapatkanDataSidebar()
    {
        $user = Auth::user();
        $outletId = $user->outlet_id ?? 1;

        // 1. DATA TRANSAKSI UTAMA (Untuk DataPenjualan.jsx & VoidTransaksi.jsx)
        $shiftAktif = CashRegisterShift::where('user_id', $user->id)
    ->where('status', 'open')
    ->first();

$semuaTransaksi = collect();

if ($shiftAktif) {
$semuaTransaksi = Transaction::with([
    'transaction_items',
    'user',
    'voidUser'
])
->where('shift_id', $shiftAktif->id)
->where('outlet_id', $outletId)
->latest()
->get();
}

$riwayatVoid = Transaction::with([
    'transaction_items',
    'user',
    'voidUser'
])
->where('outlet_id', $outletId)
->where('status', 'void')
->latest()
->get();
        // 2. LAPORAN KASIR AKTIVITAS SESI (Untuk KasirAktivitas.jsx)
        $riwayatShift = CashRegisterShift::where('outlet_id', $outletId)
            ->with('user')
            ->orderBy('id', 'desc')
            ->get();

        $kasKasirMasaKini = [
            'modal_awal' => $shiftAktif ? $shiftAktif->starting_cash : 0,
            'system_cash' => $shiftAktif ? $shiftAktif->system_cash : 0,
            'total_kas' => $shiftAktif
                ? ($shiftAktif->starting_cash + $shiftAktif->system_cash)
                : 0,
        ];

        $cashTransactions = collect();
        if ($shiftAktif) {
            $cashTransactions = CashTransaction::where(
                'shift_id',
                $shiftAktif->id
            )
            ->get();
        }

        // 4. LAPORAN PRODUK TERJUAL (Untuk ProdukTerjual.jsx)
        $totalOmset = Transaction::where('outlet_id', $outletId)->where('status', 'completed')->sum('grand_total');
        $volumeTerjual = TransactionItem::whereHas('transaction', function($q) use ($outletId) {
                $q->where('outlet_id', $outletId)->where('status', 'completed');
            })->sum('quantity');

        // Menghitung model/variasi unik yang laku terjual
        $variasiUnikTerjual = TransactionItem::whereHas('transaction', function($q) use ($outletId) {
                $q->where('outlet_id', $outletId)->where('status', 'completed');
            })
            ->distinct(['product_id', 'variant_color', 'variant_size'])
            ->count();

        $rataRataOmsetPerNota = Transaction::where('outlet_id', $outletId)->where('status', 'completed')->avg('grand_total') ?? 0;

        // Data Tabel Produk Terjual Terlaris (Menyesuaikan dengan tabel bawah)
        $tabelProdukTerjual = DB::table('transaction_items')
            ->join('transactions', 'transaction_items.transaction_id', '=', 'transactions.id')
            ->select(
                'transaction_items.product_name_snapshot as nama_produk',
                'transaction_items.variant_color as warna',
                'transaction_items.variant_size as ukuran',
                DB::raw('SUM(transaction_items.quantity) as total_qty'),
                DB::raw('SUM(transaction_items.total_price) as total_omset')
            )
            ->where('transactions.outlet_id', $outletId)
            ->where('transactions.status', 'completed')
            ->groupBy('product_name_snapshot', 'variant_color', 'variant_size')
            ->orderBy('total_qty', 'desc')
            ->get();

        // 5. JENIS BAYAR PIE-CHART DATA (Untuk JenisBayar.jsx)
        $laporanJenisBayar = DB::table('transactions')
            ->select('payment_method as metode', DB::raw('SUM(grand_total) as total_dana'), DB::raw('COUNT(id) as total_transaksi'))
            ->where('outlet_id', $outletId)
            ->where('status', 'completed')
            ->groupBy('payment_method')
            ->get();
            $penjualanTunai = 0;
$penjualanNonTunai = 0;
$voidTunai = 0;
$voidNonTunai = 0;

if ($shiftAktif) {

    $penjualanTunai = Transaction::where('shift_id', $shiftAktif->id)
        ->where('outlet_id', $outletId)
        ->where('payment_method', 'Tunai')
        ->sum('grand_total');

    $penjualanNonTunai = Transaction::where('shift_id', $shiftAktif->id)
        ->where('outlet_id', $outletId)
        ->where('payment_method', '!=', 'Tunai')
        ->sum('grand_total');

    $voidTunai = Transaction::where('shift_id', $shiftAktif->id)
        ->where('outlet_id', $outletId)
        ->where('status', 'void')
        ->where('payment_method', 'Tunai')
        ->sum('grand_total');

    $voidNonTunai = Transaction::where('shift_id', $shiftAktif->id)
        ->where('outlet_id', $outletId)
        ->where('status', 'void')
        ->where('payment_method', '!=', 'Tunai')
        ->sum('grand_total');
}

        // Kumpulkan semua data untuk di-return
        return [
    'semua_transaksi' => $semuaTransaksi,
    'riwayat_void' => $riwayatVoid,

    // gabungkan transaksi kas manual + transaksi penjualan/void
    'cash_transactions' => $cashTransactions,
    'riwayat_shift' => $riwayatShift,
    'kas_kasir_aktif' => $kasKasirMasaKini,
    'analisis_produk' => [
        'total_omset' => $totalOmset,
        'volume_terjual' => $volumeTerjual,
        'variasi_terjual' => $variasiUnikTerjual,
        'rata_rata_omset' => round($rataRataOmsetPerNota),
        'list_tabel' => $tabelProdukTerjual,
    ],
    'jenis_bayar' => $laporanJenisBayar,
    'kas_summary' => [
        'penjualan_tunai'     => $penjualanTunai,
        'penjualan_non_tunai' => $penjualanNonTunai,
        'void_tunai'          => $voidTunai,
        'void_non_tunai'      => $voidNonTunai,
    ],
];
    }
}