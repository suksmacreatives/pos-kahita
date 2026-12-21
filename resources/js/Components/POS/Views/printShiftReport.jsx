import { useEffect, useRef } from "react";

export default function PrintShiftReport({
    data,
    formatRupiah,
    onFinished,
    logoutAfterPrint = true,
}) {
    const printedKeyRef = useRef(null);

    useEffect(() => {
        if (!data) return;

        const sessionKey = `${data.id ?? "shift"}-${data.closed_at || data.waktu_tutup || ""}-${logoutAfterPrint ? "close" : "reprint"}`;
        if (printedKeyRef.current === sessionKey) return;
        printedKeyRef.current = sessionKey;

        const formatShiftDateTime = (val) => {
            if (!val) return "-";
            const str = String(val).trim();
            // Pertahankan format DD-MM-YYYY HH:mm (tanpa detik) agar sama dengan struk tutup kasir asli
            if (/^\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}/.test(str)) {
                return str.slice(0, 16);
            }
            const matchIso = str.match(
                /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/
            );
            if (matchIso) {
                const [, yyyy, mm, dd, hh, min] = matchIso;
                return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
            }
            const d = new Date(str.replace(" ", "T"));
            if (Number.isNaN(d.getTime())) return str;
            const dd = String(d.getDate()).padStart(2, "0");
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const yyyy = d.getFullYear();
            const hh = String(d.getHours()).padStart(2, "0");
            const min = String(d.getMinutes()).padStart(2, "0");
            return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
        };

        const printToOripos = async () => {
            try {
                console.log("=================================");
                console.log("MULAI PRINT TUTUP KASIR (VIA BACKEND)");
                console.log("Data:", data);
                console.log("=================================");

                // =====================================================
                // FORMAT BARIS 80MM
                // Area aman printer 80mm
                // =====================================================
                const printWidth = 32;

                const textRow = (label, value, bold = false) => {
                    const left = String(label || "");
                    const right = String(value || "");
                    const maxLeft = 19;
                    const safeLeft = left.substring(0, maxLeft);
                    const spaces = Math.max(
                        1,
                        printWidth - safeLeft.length - right.length
                    );

                    const line =
                        safeLeft +
                        " ".repeat(spaces) +
                        right;

                    return {
                        type: "text",
                        text: line,
                        ...(bold ? { bold: true } : {}),
                    };
                };

                const row = (label, value, options = {}) => {
                    const numberValue = Number(value || 0);

                    if (
                        numberValue === 0 &&
                        options.showZero !== true
                    ) {
                        return null;
                    }

                    return textRow(
                        label,
                        formatRupiah(numberValue),
                        options.bold === true
                    );
                };

                const content = [];

                const savedConfig =
                    localStorage.getItem("master_nota_config");

                const notaConfig = savedConfig
                    ? JSON.parse(savedConfig)
                    : {
                        namaToko: "KAHITA BUSANA",
                        alamatToko: "",
                        telpToko: "",
                        showNamaToko: true,
                        showAlamat: true,
                        showTelp: true,
                        showHeaderTerimakasih: true,
                        showFooterNote: true,
                        teksTerimakasih: "Terima Kasih",
                        teksFooterNote: "",
                    };

                // Nama toko
                if (notaConfig.showNamaToko && notaConfig.namaToko) {
                    content.push({
                        type: "text",
                        text: notaConfig.namaToko,
                        align: "center",
                        bold: true,
                    });
                }

                // Alamat
                if (notaConfig.showAlamat && notaConfig.alamatToko) {
                    content.push({
                        type: "text",
                        text: notaConfig.alamatToko,
                        align: "center",
                    });
                }

                // Telepon
                if (notaConfig.showTelp && notaConfig.telpToko) {
                    content.push({
                        type: "text",
                        text: notaConfig.telpToko,
                        align: "center",
                    });
                }

                content.push({ type: "divider" });

                // -----------------------------------------------------
                // JUDUL
                // -----------------------------------------------------
                content.push({
                    type: "text",
                    text: "REKAP TUTUP KASIR",
                    align: "center",
                    bold: true,
                });

                // -----------------------------------------------------
                // INFORMASI SHIFT
                // -----------------------------------------------------
                content.push({
                    type: "text",
                    text: `Kasir : ${data.kasir || "-"}`,
                });

                content.push({
                    type: "text",
                    text: `Buka  : ${formatShiftDateTime(data.opened_at || data.waktu_buka)}`,
                });

                content.push({
                    type: "text",
                    text: `Tutup : ${formatShiftDateTime(data.closed_at || data.waktu_tutup)}`,
                });

                content.push({ type: "divider" });

                const modalAwal = row("Modal Awal", data.starting_cash);
                if (modalAwal) {
                    content.push(modalAwal);
                }

                content.push({ type: "feed", lines: 1 });

                const paymentMethods = [
                    ["Tunai", data.tunai],
                    ["QRIS", data.qris],
                    ["Debit", data.debit],
                    ["Transfer", data.transfer],
                ];

                paymentMethods.forEach(([label, value]) => {
                    const nominal = Number(value || 0);
                    if (nominal > 0) {
                        content.push(
                            textRow(label, formatRupiah(nominal))
                        );
                    }
                });

                content.push({ type: "divider" });

                const totalPenjualan = Number(
                    data.total_penjualan ?? 0
                );

                content.push(
                    textRow(
                        "TOTAL PENJUALAN",
                        formatRupiah(totalPenjualan),
                        true
                    )
                );

                content.push({ type: "divider" });

                const startingCash = Number(data.starting_cash || 0);
                const tunaiPenjualan = Number(data.tunai || 0);
                const cashSeharusnya = startingCash + tunaiPenjualan;

                content.push(
                    textRow(
                        "Cash Seharusnya",
                        formatRupiah(cashSeharusnya),
                        true
                    )
                );

                const pemasukan = Number(
                    data.total_pemasukan ??
                    data.pemasukan ??
                    data.cash_in ??
                    0
                );

                const pengeluaran = Number(
                    data.pengeluaran_umum ??
                    data.pengeluaran ??
                    data.cash_out ??
                    data.total_pengeluaran ??
                    0
                );

                if (pemasukan > 0) {
                    content.push(
                        textRow("Pemasukan", formatRupiah(pemasukan))
                    );
                }

                if (pengeluaran > 0) {
                    content.push(
                        textRow("Pengeluaran", formatRupiah(pengeluaran))
                    );
                }

                const cashAktualSistem =
                    cashSeharusnya + pemasukan - pengeluaran;

                content.push({ type: "divider" });

                content.push(
                    textRow(
                        "Cash Aktual Sistem",
                        formatRupiah(cashAktualSistem),
                        true
                    )
                );

                const cashFisik = Number(
                    data.physical_cash ?? data.saldo_akhir ?? 0
                );

                content.push(
                    textRow(
                        "Cash Fisik",
                        formatRupiah(cashFisik),
                        true
                    )
                );

                const discrepancy = cashFisik - cashAktualSistem;

                if (discrepancy !== 0) {
                    content.push({ type: "divider" });

                    const selisihLabel =
                        discrepancy > 0
                            ? "SELISIH LEBIH"
                            : "SELISIH KURANG";

                    content.push(
                        textRow(
                            selisihLabel,
                            formatRupiah(Math.abs(discrepancy)),
                            true
                        )
                    );
                }

                content.push({ type: "divider" });

                const products = Array.isArray(data.products) ? data.products : [];
                const totalTransaksi = Number(data.total_transaksi || 0);
                const totalItem =
                    Number(data.total_item || 0) ||
                    products.reduce(
                        (sum, item) => sum + Number(item.qty ?? item.quantity ?? 0),
                        0
                    );

                if (totalTransaksi > 0) {
                    content.push(
                        textRow("Total Transaksi", String(totalTransaksi))
                    );
                }

                if (totalItem > 0) {
                    content.push(
                        textRow("Total Item", String(totalItem))
                    );
                }

                if (products.length > 0) {
                    content.push({ type: "divider" });

                    content.push({
                        type: "text",
                        text: "PRODUK TERJUAL",
                        align: "center",
                        bold: true,
                    });

                    products.forEach((item) => {
                        const nama = item.nama || item.name || "Produk";
                        const qty = Number(item.qty ?? item.quantity ?? 0);

                        content.push(textRow(nama, `x${qty}`));
                    });
                }

                content.push({ type: "divider" });

                if (notaConfig.showHeaderTerimakasih) {
                    content.push({
                        type: "text",
                        text: notaConfig.teksTerimakasih || "Terima Kasih",
                        align: "center",
                        bold: true,
                    });
                }

                if (notaConfig.showFooterNote && notaConfig.teksFooterNote) {
                    content.push({
                        type: "text",
                        text: notaConfig.teksFooterNote,
                        align: "center",
                    });
                }

                content.push({ type: "feed", lines: 2 });

                console.log("Mengirim data ke backend proxy...");

                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 5000);

                let response;
                try {
                    response = await fetch("http://localhost:9100/print", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            cut: true,
                            content: content,
                        }),
                        signal: controller.signal,
                    });
                } finally {
                    clearTimeout(timeoutId);
                }

                if (!response.ok) {
                    throw new Error(
                        "Gagal mencetak rekap tutup kasir (Status: " +
                            response.status +
                            ")"
                    );
                }

                console.log("✅ STRUK TUTUP KASIR BERHASIL DICETAK");

                if (onFinished) {
                    onFinished();
                }

                if (!logoutAfterPrint) {
                    return;
                }
            } catch (error) {
                console.error("PRINT ERROR:", error);
                printedKeyRef.current = null;

                if (onFinished) {
                    onFinished();
                }

                if (logoutAfterPrint) {
                    window.location.href = "/login";
                }
            }
        };

        printToOripos();
    }, [data, formatRupiah, onFinished, logoutAfterPrint]);

    return null;
}