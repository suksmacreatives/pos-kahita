import React, { useState, useRef, useMemo, useEffect } from 'react';

export default function AktivitasSesiKasir({
    sessionHistory = [],
    formatRupiah,
    onReprintSales,
    onReprintShift,
    onRangeChange,
    outletId = null,
}) {
    const [periodeMakro, setPeriodeMakro] = useState('hari');
    const [statusFilter, setStatusFilter] = useState('all');

    const hariIniStr = useMemo(() => {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: 'Asia/Makassar',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(new Date());
        const ambil = (type) => parts.find((p) => p.type === type)?.value;
        return `${ambil('year')}-${ambil('month')}-${ambil('day')}`;
    }, []);

    const toYMD = (dateObj) => {
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const day = String(dateObj.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const parseLocalYMD = (dateStr) => {
        const [year, month, day] = String(dateStr).split('-').map(Number);
        return new Date(year, (month || 1) - 1, day || 1);
    };

    const [rangeTanggal, setRangeTanggal] = useState({
        start: hariIniStr,
        end: hariIniStr,
    });

    const [modeTanggal, setModeTanggal] = useState(null); // 'start' | 'end'
    const startDateInputRef = useRef(null);
    const endDateInputRef = useRef(null);

    // State UI
    const [activeDropdown, setActiveDropdown] = useState(null);
    const [selectedSesi, setSelectedSesi] = useState(null);

    useEffect(() => {
        const kini = parseLocalYMD(hariIniStr);

        if (periodeMakro === 'hari') {
            setRangeTanggal({ start: hariIniStr, end: hariIniStr });
        } else if (periodeMakro === 'bulan') {
            const awalBulan = new Date(kini.getFullYear(), kini.getMonth(), 1);
            setRangeTanggal({ start: toYMD(awalBulan), end: hariIniStr });
        } else if (periodeMakro === 'tahun') {
            const awalTahun = new Date(kini.getFullYear(), 0, 1);
            setRangeTanggal({ start: toYMD(awalTahun), end: hariIniStr });
        }

        setModeTanggal(null);
    }, [periodeMakro, hariIniStr]);

    useEffect(() => {
        if (typeof onRangeChange === 'function') {
            onRangeChange({ dari: rangeTanggal.start, sampai: rangeTanggal.end });
        }
    }, [rangeTanggal.start, rangeTanggal.end, onRangeChange]);

    // Tutup dropdown saat klik di luar menu
    useEffect(() => {
        if (activeDropdown === null) return;

        const handleOutsideClick = (e) => {
            if (!e.target.closest('[data-sesi-dropdown]')) {
                setActiveDropdown(null);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [activeDropdown]);

    // ----------------------------------------------------
    // FILTER DATA
    // ----------------------------------------------------
    const dataTersaring = useMemo(() => {
    const listAman = Array.isArray(sessionHistory) ? sessionHistory : [];
    const targetOutletId =
        outletId !== null && outletId !== undefined && outletId !== ''
            ? String(outletId)
            : null;

    return listAman.filter((item) => {
        if (!item) return false;

        if (targetOutletId) {
            const itemOutletId =
                item.outlet_id ??
                item.outletId ??
                item.outlet?.id ??
                item.outlet?.outlet_id ??
                null;

            // Jika item punya outlet_id dan tidak cocok dengan outlet aktif, sembunyikan
            if (itemOutletId === null || itemOutletId === undefined || itemOutletId === '') {
                return false;
            }
            if (String(itemOutletId) !== targetOutletId) {
                return false;
            }
        }

        const tanggalRaw =
            item.opened_at ||
            item.waktu_buka ||
            item.tanggal ||
            item.created_at ||
            item.waktu_buka_raw;

        if (!tanggalRaw) return true;

        const tanggalSesi = String(tanggalRaw)
            .split(' ')[0]
            .split('T')[0];

        const cocokTanggal =
            tanggalSesi >= rangeTanggal.start &&
            tanggalSesi <= rangeTanggal.end;

        const statusSesiSekarang = item.status || 'open';

        const cocokStatus =
            statusFilter === 'all' ||
            statusSesiSekarang.toLowerCase() === statusFilter.toLowerCase();

        return cocokTanggal && cocokStatus;
    });
}, [sessionHistory, rangeTanggal, statusFilter, outletId]);

    const itemsPerPage = 10;
    const maxTombolHalaman = 10;
    const [currentPage, setCurrentPage] = useState(1);

    useEffect(() => {
        setCurrentPage(1);
        setActiveDropdown(null);
    }, [rangeTanggal.start, rangeTanggal.end, statusFilter, outletId]);

    const totalPages = Math.max(1, Math.ceil(dataTersaring.length / itemsPerPage));
    const safePage = Math.min(currentPage, totalPages);

    const dataHalaman = useMemo(
        () => dataTersaring.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage),
        [dataTersaring, safePage]
    );

    const mulaiHalaman = Math.max(
        1,
        Math.min(
            safePage - Math.ceil(maxTombolHalaman / 2) + 1,
            totalPages - maxTombolHalaman + 1
        )
    );
    const daftarHalaman = Array.from(
        { length: Math.min(maxTombolHalaman, totalPages) },
        (_, i) => mulaiHalaman + i
    );

    const pindahHalaman = (halaman) => {
        setActiveDropdown(null);
        setCurrentPage(Math.max(1, Math.min(halaman, totalPages)));
    };

    // ----------------------------------------------------
    // UTILITIES
    // ----------------------------------------------------
    const formatLabelTanggal = (dateString) => {
        if (!dateString) return '';
        const opsi = { day: 'numeric', month: 'short', year: 'numeric' };
        return parseLocalYMD(dateString).toLocaleDateString('id-ID', opsi);
    };

    const bukaPickerTanggal = (mode) => {
        setModeTanggal(mode);
        setPeriodeMakro('custom');
        const ref = mode === 'start' ? startDateInputRef : endDateInputRef;
        if (ref.current) {
            try {
                if (typeof ref.current.showPicker === 'function') {
                    ref.current.showPicker();
                } else {
                    ref.current.click();
                }
            } catch (e) {
                ref.current.click();
            }
        }
    };

    const handleTanggalMulai = (e) => {
        const tanggalTerpilih = e.target.value;
        if (!tanggalTerpilih) return;
        setRangeTanggal((prev) => {
            const end = prev.end < tanggalTerpilih ? tanggalTerpilih : prev.end;
            return { start: tanggalTerpilih, end };
        });
        setModeTanggal(null);
        setPeriodeMakro('custom');
    };

    const handleTanggalAkhir = (e) => {
        const tanggalTerpilih = e.target.value;
        if (!tanggalTerpilih) return;
        setRangeTanggal((prev) => {
            const start = prev.start > tanggalTerpilih ? tanggalTerpilih : prev.start;
            return { start, end: tanggalTerpilih };
        });
        setModeTanggal(null);
        setPeriodeMakro('custom');
    };

    const geserTanggal = (jumlahHari) => {
        const tglAwal = parseLocalYMD(rangeTanggal.start);
        const tglAkhir = parseLocalYMD(rangeTanggal.end);

        tglAwal.setDate(tglAwal.getDate() + jumlahHari);
        tglAkhir.setDate(tglAkhir.getDate() + jumlahHari);

        setRangeTanggal({
            start: toYMD(tglAwal),
            end: toYMD(tglAkhir),
        });

        setPeriodeMakro('custom');
    };

    const renderRupiah = (nilai) => {
        if (formatRupiah) {
            return formatRupiah(nilai);
        }

        return `Rp ${(Number(nilai) || 0).toLocaleString('id-ID')}`;
    };

    const handlePilihReprintPenjualan = (sesi) => {
        setActiveDropdown(null);
        if (typeof onReprintSales === 'function') {
            onReprintSales(sesi);
        } else {
            setSelectedSesi(sesi);
        }
    };

    const handlePilihReprintTutupKasir = (sesi) => {
        setActiveDropdown(null);
        if (typeof onReprintShift === 'function') {
            onReprintShift(sesi);
        } else {
            setSelectedSesi(sesi);
        }
    };

    return (
        <div className="flex-1 flex flex-col min-h-full bg-[#f4f6f9]">
            {/* FILTER */}
            <div className="bg-white px-4 py-2.5 border-b border-slate-200/80 flex-shrink-0 w-full">
                <div className="flex flex-row items-center justify-between gap-2.5 w-full">
                    <div className="w-[160px] flex-shrink-0">
                        <select
                            value={periodeMakro}
                            onChange={(e) => setPeriodeMakro(e.target.value)}
                            className="bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-700 focus:outline-none focus:border-[#009664] cursor-pointer w-full"
                        >
                            <option value="hari">Hari ini</option>
                            <option value="bulan">Bulan ini</option>
                            <option value="tahun">Tahun ini</option>
                            <option value="custom">
                                Rentang Kustom
                            </option>
                        </select>
                    </div>

                    <div className="flex items-center bg-white border border-gray-200 rounded-lg overflow-hidden h-[34px] flex-1 min-w-0 relative">
                        <button
                            type="button"
                            onClick={() => geserTanggal(-1)}
                            className="px-3 text-xs font-bold text-gray-500 hover:bg-slate-50 active:bg-slate-100 transition border-r border-gray-200 h-full"
                            title="Hari sebelumnya"
                        >
                            &lt;
                        </button>

                        <button
                            type="button"
                            onClick={() => bukaPickerTanggal('start')}
                            className={`px-2.5 text-xs font-semibold transition h-full flex-1 truncate ${
                                modeTanggal === 'start'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'text-slate-700 hover:bg-slate-50/70'
                            }`}
                            title="Pilih tanggal awal"
                        >
                            Dari: {formatLabelTanggal(rangeTanggal.start)}
                        </button>

                        <span className="px-1 text-slate-300 text-sm">-</span>

                        <button
                            type="button"
                            onClick={() => bukaPickerTanggal('end')}
                            className={`px-2.5 text-xs font-semibold transition h-full flex-1 truncate ${
                                modeTanggal === 'end'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'text-slate-700 hover:bg-slate-50/70'
                            }`}
                            title="Pilih tanggal akhir"
                        >
                            Sampai: {formatLabelTanggal(rangeTanggal.end)}
                        </button>

                        <input
                            type="date"
                            ref={startDateInputRef}
                            value={rangeTanggal.start}
                            max={rangeTanggal.end}
                            onChange={handleTanggalMulai}
                            className="absolute opacity-0 pointer-events-none w-0 h-0"
                        />
                        <input
                            type="date"
                            ref={endDateInputRef}
                            value={rangeTanggal.end}
                            min={rangeTanggal.start}
                            onChange={handleTanggalAkhir}
                            className="absolute opacity-0 pointer-events-none w-0 h-0"
                        />

                        <button
                            type="button"
                            onClick={() => geserTanggal(1)}
                            className="px-3 text-xs font-bold text-gray-500 hover:bg-slate-50 active:bg-slate-100 transition border-l border-gray-200 h-full"
                            title="Hari berikutnya"
                        >
                            &gt;
                        </button>
                    </div>

                    <div className="w-[160px] flex-shrink-0">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-700 focus:outline-none focus:border-[#009664] cursor-pointer w-full"
                        >
                            <option value="all">Semua Status</option>
                            <option value="closed">Selesai</option>
                            <option value="open">Aktif Buka</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* TABLE — FULL TANPA SCROLL */}
            <div className="flex-1 p-3 md:p-4 overflow-visible">
                <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-visible">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-slate-50/90 border-b border-gray-200 text-[10px] uppercase text-slate-500 font-bold tracking-wider">
                                <th className="py-2.5 px-3.5">Waktu Buka</th>
                                <th className="py-2.5 px-3.5">Saldo Awal</th>
                                <th className="py-2.5 px-3.5">Kasir</th>
                                <th className="py-2.5 px-3.5">Waktu Tutup</th>
                                <th className="py-2.5 px-3.5">Saldo Akhir</th>
                                <th className="py-2.5 px-3.5 text-center w-16">Aksi</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-gray-100 text-xs text-gray-600 font-medium">
                            {dataHalaman.map((sesi, index) => {
                                const waktuTutupVal =
                                    sesi.waktuTutup || sesi.waktu_tutup;
                                const isOpenDropdown = activeDropdown === index;
                                const flipUp =
                                    dataHalaman.length > 2 &&
                                    index >= dataHalaman.length - 2;

                                return (
                                    <tr
                                        key={`${sesi.id || index}-${index}`}
                                        className="hover:bg-slate-50/70 transition-colors"
                                    >
                                        <td className="py-2.5 px-3.5 text-gray-600 whitespace-nowrap">
                                            {sesi.waktuBuka || sesi.waktu_buka || '-'}
                                        </td>

                                        <td className="py-2.5 px-3.5 font-bold text-gray-800 whitespace-nowrap">
                                            {renderRupiah(
                                                sesi.saldoAwal ?? sesi.saldo_awal ?? 0
                                            )}
                                        </td>

                                        <td className="py-2.5 px-3.5 font-bold text-[#009664] whitespace-nowrap">
                                            {sesi.kasir ||
                                                sesi.user?.name ||
                                                sesi.nama_kasir ||
                                                '-'}
                                        </td>

                                        <td className="py-2.5 px-3.5 text-gray-500 whitespace-nowrap">
                                            {waktuTutupVal || '-'}
                                        </td>

                                        <td className="py-2.5 px-3.5 font-bold text-gray-800 whitespace-nowrap">
                                            {waktuTutupVal ? (
                                                renderRupiah(
                                                    sesi.saldoAkhir ??
                                                        sesi.saldo_akhir ??
                                                        0
                                                )
                                            ) : (
                                                <span className="text-amber-600 bg-amber-50 border border-amber-200/70 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase">
                                                    Masih Buka
                                                </span>
                                            )}
                                        </td>

                                        <td
                                            className="py-2 px-3.5 text-center relative"
                                            data-sesi-dropdown
                                        >
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setActiveDropdown(
                                                        isOpenDropdown ? null : index
                                                    );
                                                }}
                                                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition ${
                                                    isOpenDropdown
                                                        ? 'bg-emerald-50 text-[#009664]'
                                                        : 'text-slate-500 hover:text-gray-800 hover:bg-slate-100'
                                                }`}
                                                title="Menu aksi sesi"
                                            >
                                                &#8942;
                                            </button>

                                            {isOpenDropdown && (
                                                <div
                                                    onClick={(e) => e.stopPropagation()}
                                                    className={`absolute right-3.5 ${
                                                        flipUp ? 'bottom-10' : 'top-10'
                                                    } w-52 bg-white border border-gray-200 rounded-xl shadow-xl py-1.5 z-50 text-left text-xs`}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handlePilihReprintPenjualan(sesi)
                                                        }
                                                        className="w-full px-3.5 py-2 text-gray-700 hover:bg-emerald-50 hover:text-[#009664] font-semibold flex items-center gap-2.5 transition"
                                                    >
                                                        <span>🧾</span>
                                                        <span>Reprint Penjualan</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handlePilihReprintTutupKasir(sesi)
                                                        }
                                                        className="w-full px-3.5 py-2 text-gray-700 hover:bg-emerald-50 hover:text-[#009664] font-semibold flex items-center gap-2.5 transition"
                                                    >
                                                        <span>🖨️</span>
                                                        <span>Reprint Tutup Kasir</span>
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}

                            {dataHalaman.length === 0 && (
                                <tr>
                                    <td
                                        colSpan="6"
                                        className="py-10 text-center italic text-slate-400"
                                    >
                                        Tidak ada data aktivitas sesi kasir dalam database pada rentang filter ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>

                    {dataTersaring.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-t border-gray-100 bg-slate-50/60 text-xs text-gray-500 rounded-b-xl">
                            <span>
                                Menampilkan{' '}
                                <b className="text-gray-700">
                                    {(safePage - 1) * itemsPerPage + 1}
                                </b>
                                {' – '}
                                <b className="text-gray-700">
                                    {Math.min(safePage * itemsPerPage, dataTersaring.length)}
                                </b>{' '}
                                dari <b className="text-gray-700">{dataTersaring.length}</b> sesi
                            </span>

                            <div className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => pindahHalaman(safePage - 1)}
                                    disabled={safePage === 1}
                                    className="px-2.5 h-7 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-500 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition cursor-pointer"
                                    title="Halaman sebelumnya"
                                >
                                    &lt;
                                </button>

                                {daftarHalaman.map((halaman) => (
                                    <button
                                        key={halaman}
                                        type="button"
                                        onClick={() => pindahHalaman(halaman)}
                                        className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                            safePage === halaman
                                                ? 'bg-[#009664] text-white shadow-sm'
                                                : 'bg-white border border-gray-200 text-gray-600 hover:bg-slate-50'
                                        }`}
                                    >
                                        {halaman}
                                    </button>
                                ))}

                                <button
                                    type="button"
                                    onClick={() => pindahHalaman(safePage + 1)}
                                    disabled={safePage === totalPages}
                                    className="px-2.5 h-7 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-500 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition cursor-pointer"
                                    title="Halaman berikutnya"
                                >
                                    &gt;
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* FALLBACK MODAL DETAIL SESI JIKA CALLBACK BELUM DIKIRIM */}
            {selectedSesi && (
                <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                    <div className="bg-white border border-gray-200 rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
                        <div className="flex items-center justify-between border-b pb-3">
                            <h3 className="font-black text-gray-800 uppercase tracking-wide">
                                Ringkasan Sesi Kasir
                            </h3>
                            <button
                                type="button"
                                onClick={() => setSelectedSesi(null)}
                                className="text-gray-400 hover:text-gray-700 font-bold"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="space-y-2 text-gray-600">
                            <div className="flex justify-between">
                                <span>Kasir:</span>
                                <span className="font-bold text-gray-800">
                                    {selectedSesi.kasir ||
                                        selectedSesi.user?.name ||
                                        selectedSesi.nama_kasir ||
                                        '-'}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span>Waktu Buka:</span>
                                <span className="font-semibold">
                                    {selectedSesi.waktuBuka ||
                                        selectedSesi.waktu_buka ||
                                        '-'}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span>Waktu Tutup:</span>
                                <span className="font-semibold">
                                    {selectedSesi.waktuTutup ||
                                        selectedSesi.waktu_tutup ||
                                        'Masih Buka'}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span>Saldo Awal:</span>
                                <span className="font-bold text-gray-800">
                                    {renderRupiah(
                                        selectedSesi.saldoAwal ??
                                            selectedSesi.saldo_awal ??
                                            0
                                    )}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span>Saldo Akhir:</span>
                                <span className="font-bold text-[#009664]">
                                    {selectedSesi.waktuTutup ||
                                    selectedSesi.waktu_tutup
                                        ? renderRupiah(
                                              selectedSesi.saldoAkhir ??
                                                  selectedSesi.saldo_akhir ??
                                                  0
                                          )
                                        : '-'}
                                </span>
                            </div>
                        </div>

                        <div className="flex justify-end pt-2 border-t">
                            <button
                                type="button"
                                onClick={() => setSelectedSesi(null)}
                                className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold transition"
                            >
                                Tutup
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}