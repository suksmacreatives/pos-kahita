import React, { useState, useMemo } from 'react';
import { router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import { Download, Plus, Layers, ArrowUpDown, AlertTriangle, Inbox } from 'lucide-react';

import OutletStatCard from '@/Components/Admin/Inventory/Outlet/OutletStatCard';
import StokOutletTable from '@/Components/Admin/Inventory/Outlet/StokOutletTable';
import PenerimaanGudangTable from '@/Components/Admin/Inventory/Outlet/PenerimaanGudangTable';
import KonfirmasiTerimaModal from '@/Components/Admin/Inventory/Outlet/KonfirmasiTerimaModal';
import TransferOutletTable from '@/Components/Admin/Inventory/Outlet/TransferOutletTable';
import FormTransferModal from '@/Components/Admin/Inventory/Outlet/FormTransferModal';
import ReturGudangTable from '@/Components/Admin/Inventory/Outlet/ReturGudangTable';
import FormReturGudangModal from '@/Components/Admin/Inventory/Outlet/FormReturGudangModal';
import StockOpnameOutletTable from '@/Components/Admin/Inventory/Outlet/StockOpnameOutletTable';
import FormOpnameOutletModal from '@/Components/Admin/Inventory/Outlet/FormOpnameOutletModal';
import LihatMutasiModal from '@/Components/Admin/Inventory/Gudang/LihatMutasiModal';
import ConfirmDialog from '@/Components/Admin/ConfirmDialog';

export default function InventoryOutletView({
  outletSlug,
  outletName,
  outletStok = {},
  outletStatsAll = {},
  penerimaanList = {},
  transferList = [],
  returList = {},
  opnameList = {},
  mutasiLog = [],
  outlets = [],
  activeTab: controlledTab,
  onTabChange,
}) {
  const [localTab, setLocalTab] = useState('stock');
  const activeTab = controlledTab || localTab;
  const setActiveTab = onTabChange || setLocalTab;

  const [isTerimaOpen, setIsTerimaOpen] = useState(false);
  const [activeTerimaDo, setActiveTerimaDo] = useState(null);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isReturOpen, setIsReturOpen] = useState(false);
  const [isOpnameOpen, setIsOpnameOpen] = useState(false);
  const [lihatMutasi, setLihatMutasi] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);

  const selectedOutlet = outletSlug;
  const currentOutlet = useMemo(() => outlets.find(o => o.slug === selectedOutlet || o.id === selectedOutlet), [selectedOutlet, outlets]);
  const headerColor = currentOutlet?.warna || 'emerald';

  const showToast = (message, type = 'success') => {
    if (type === 'error') toast.error(message);
    else toast.success(message);
  };

  const formatIDR = (num) => new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(num || 0);

  const pendingTerimaCount = useMemo(
    () => (penerimaanList[selectedOutlet] || []).filter(p => p?.status === 'menunggu').length,
    [selectedOutlet, penerimaanList]
  );

  const pendingTransferCount = useMemo(
    () => (transferList || []).filter(t => t.status === 'menunggu_konfirmasi' && (t.outlet_asal_id === selectedOutlet || t.outlet_tujuan_id === selectedOutlet)).length,
    [selectedOutlet, transferList]
  );

  const stats = useMemo(() => {
    const s = outletStatsAll[selectedOutlet] || {};
    const pendingCount = (penerimaanList[selectedOutlet] || []).filter(p => p?.status === 'menunggu').length;
    return [
      { title: 'Total SKU Produk', value: `${s.total_sku || 0} item`, color: headerColor, icon: Layers },
      { title: 'Total Stok Fisik', value: `${(s.total_stok || 0).toLocaleString()} pcs`, color: headerColor, icon: ArrowUpDown, sub: `Est. Nilai: ${formatIDR(s.nilai_stok || 0)}` },
      { title: 'Stok Menipis / Habis', value: `${(s.menipis || 0) + (s.habis || 0)} SKU`, color: ((s.menipis || 0) + (s.habis || 0)) > 0 ? 'amber' : headerColor, icon: AlertTriangle, sub: `${s.habis || 0} SKU kosong` },
      { title: 'DO Menunggu Terima', value: `${pendingCount} dokumen`, color: pendingCount > 0 ? 'blue' : headerColor, icon: Inbox },
    ];
  }, [selectedOutlet, outletStatsAll, penerimaanList, headerColor]);

  const handleOpenTerimaModal = (doRow) => { setActiveTerimaDo(doRow); setIsTerimaOpen(true); };

  const handleConfirmReceive = (confirmedData) => {
    if (processing) return;
    setProcessing(true);
    router.post(route('pos.penerimaan.konfirmasi', { distributionOrder: confirmedData.id }), {
      items: confirmedData.items.map(it => ({ id: it.id || it.produk_id, qty_terima: it.qty_terima, kondisi: it.kondisi || 'baik', catatan: it.catatan || '' })),
      penerima: 'Kasir',
    }, {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => { setIsTerimaOpen(false); setActiveTerimaDo(null); showToast('Penerimaan berhasil dikonfirmasi'); },
      onError: (errors) => showToast('Gagal konfirmasi: ' + Object.values(errors).join(', '), 'error'),
      onFinish: () => setProcessing(false),
    });
  };

  const handleCreateTransfer = (newTransfer) => {
    if (processing) return;
    setProcessing(true);
    router.post(route('pos.inventory.transfer'), {
      outlet_asal_id: newTransfer.outlet_asal_id,
      outlet_tujuan_id: newTransfer.outlet_tujuan_id,
      tgl_transfer: newTransfer.tgl_transfer,
      alasan: newTransfer.alasan,
      catatan: newTransfer.catatan || '',
      items: newTransfer.items.map(it => ({ product_id: it.product_id, product_variant_id: it.product_variant_id, nama: it.nama, ukuran: it.ukuran, warna: it.warna, qty: it.qty })),
    }, {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => { setIsTransferOpen(false); showToast('Transfer berhasil diajukan'); },
      onError: (errors) => showToast('Gagal membuat transfer: ' + Object.values(errors).join(', '), 'error'),
      onFinish: () => setProcessing(false),
    });
  };

  const handleCancelTransfer = (id) => { if (processing) return; setConfirmAction({ type: 'batal-transfer', id }); };
  const handleConfirmReceiveTransfer = (id) => { if (processing) return; setConfirmAction({ type: 'terima-transfer', id }); };
  const handleCancelRetur = (id) => { if (processing) return; setConfirmAction({ type: 'batal-retur', id }); };

  const confirmMeta = {
    'batal-transfer': { variant: 'danger', title: 'Batalkan Transfer', message: 'Apakah Anda yakin ingin membatalkan pengajuan transfer ini?', confirmLabel: 'Ya, Batalkan' },
    'terima-transfer': { variant: 'primary', title: 'Terima Transfer', message: 'Konfirmasi bahwa barang transfer telah diterima dengan baik di outlet?', confirmLabel: 'Ya, Terima' },
    'batal-retur': { variant: 'danger', title: 'Batalkan Retur', message: 'Apakah Anda yakin ingin membatalkan pengajuan retur ke gudang ini?', confirmLabel: 'Ya, Batalkan' },
  };

  const runConfirmAction = () => {
    if (!confirmAction) return;
    const { type, id } = confirmAction;
    setProcessing(true);
    setConfirmAction(null);
    const fail = () => (errors) => showToast('Gagal: ' + Object.values(errors).join(', '), 'error');
    const finish = () => setProcessing(false);
    if (type === 'batal-transfer') {
      router.delete(route('pos.inventory.transfer.cancel', { id }), { preserveScroll: true, onSuccess: () => showToast('Pengajuan transfer dibatalkan'), onError: fail(), onFinish: finish });
    } else if (type === 'terima-transfer') {
      router.patch(route('pos.inventory.transfer.terima', { id }), {}, { preserveScroll: true, onSuccess: () => showToast('Barang transfer diterima'), onError: fail(), onFinish: finish });
    } else if (type === 'batal-retur') {
      router.delete(route('pos.inventory.retur.cancel', { id }), { preserveScroll: true, onSuccess: () => showToast('Pengajuan retur dibatalkan'), onError: fail(), onFinish: finish });
    }
  };

  const handleCreateRetur = (newRetur) => {
    if (processing) return;
    setProcessing(true);
    router.post(route('pos.inventory.retur.store'), {
      tgl_retur: newRetur.tgl_retur,
      alasan: newRetur.alasan,
      catatan: newRetur.catatan || '',
      items: newRetur.items.map(it => ({ product_id: it.produk_id, product_variant_id: it.product_variant_id || null, nama: it.nama, ukuran: it.ukuran, warna: it.warna, qty: it.qty, catatan: it.catatan || '' })),
    }, {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => { setIsReturOpen(false); showToast('Retur berhasil diajukan'); },
      onError: (errors) => showToast('Gagal membuat retur: ' + Object.values(errors).join(', '), 'error'),
      onFinish: () => setProcessing(false),
    });
  };

  const handleCreateOpname = (data) => {
    if (processing) return;
    setProcessing(true);
    router.post(route('pos.inventory.opname.store'), data, {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => { setIsOpnameOpen(false); showToast('Stock opname berhasil disimpan'); },
      onError: (errors) => showToast('Gagal: ' + Object.values(errors).join(', '), 'error'),
      onFinish: () => setProcessing(false),
    });
  };

  const handleTableItemAction = (action, item) => {
    if (action === 'transfer') setIsTransferOpen(true);
    else if (action === 'history') setLihatMutasi(item);
    else if (action === 'detail') alert(`Detail Produk: ${item.nama_produk}\nKode: ${item.kode_produk}\nStok: ${item.total_stok} pcs`);
  };

  const activeMutasiLogs = useMemo(() => {
    if (!lihatMutasi) return [];
    return mutasiLog.filter(log => log.produk_id === lihatMutasi.id).slice(0, 20);
  }, [lihatMutasi, mutasiLog]);

  const activeTerimaQtys = useMemo(() => {
    if (!activeTerimaDo) return {};
    const map = {};
    activeTerimaDo.items.forEach(it => { map[it.produk_id] = it.qty_terima; });
    return map;
  }, [activeTerimaDo]);

  const opnameProducts = (outletStok[selectedOutlet] || []).map(p => ({
    id: p.id,
    kode_produk: p.kode_produk,
    nama_produk: p.nama_produk,
    total_stok: p.total_stok,
    varian: (p.varian || []).map(v => ({ ukuran: v.ukuran, warna: v.warna, warna_hex: v.warna_hex || '#6b7280', stok: v.stok })),
  }));

  if (!selectedOutlet) {
    return <div className="flex-1 bg-[#f7f8fa] p-6 text-sm text-slate-500">Outlet kasir tidak ditemukan.</div>;
  }

  return (
    <div className="flex-1 bg-[#F8FAFC] p-6 overflow-y-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800">Inventory {outletName || currentOutlet?.nama || 'Outlet'}</h1>
          <p className="text-xs text-gray-400 mt-0.5">Kelola stok, terima DO, transfer, retur, dan opname outlet ini.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => alert('Fitur Export data stok dalam format spreadsheet (.csv/.xlsx) sedang disiapkan.')} className="px-4 py-2 border border-gray-200 hover:bg-gray-50 rounded-xl text-xs font-bold text-gray-600 flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer">
            <Download className="w-4 h-4 text-gray-400" /> Export
          </button>
          <button onClick={() => setIsTransferOpen(true)} className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer">
            <Plus className="w-4 h-4" /> Transfer
          </button>
          <button onClick={() => setIsReturOpen(true)} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer">
            <Plus className="w-4 h-4" /> Retur Gudang
          </button>
          <button onClick={() => setIsOpnameOpen(true)} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-all cursor-pointer">
            <Plus className="w-4 h-4" /> Opname
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((c, idx) => (
          <OutletStatCard key={idx} title={c.title} value={c.value} color={c.color} icon={c.icon} subtext={c.sub} />
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <div className="border-b border-gray-100 px-5">
          <nav className="-mb-px flex gap-1" aria-label="Tabs">
            <button onClick={() => setActiveTab('stock')} className={`relative px-4 py-3 text-xs font-semibold transition-colors cursor-pointer ${activeTab === 'stock' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}>Stok Outlet</button>
            <button onClick={() => setActiveTab('receive')} className={`relative px-4 py-3 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${activeTab === 'receive' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}>
              Terima dari Gudang
              {pendingTerimaCount > 0 && <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${activeTab === 'receive' ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-400'}`}>{pendingTerimaCount}</span>}
            </button>
            <button onClick={() => setActiveTab('transfer')} className={`relative px-4 py-3 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${activeTab === 'transfer' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}>
              Transfer Outlet
              {pendingTransferCount > 0 && <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${activeTab === 'transfer' ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-100 text-gray-400'}`}>{pendingTransferCount}</span>}
            </button>
            <button onClick={() => setActiveTab('retur')} className={`relative px-4 py-3 text-xs font-semibold transition-colors cursor-pointer ${activeTab === 'retur' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}>Retur ke Gudang</button>
            <button onClick={() => setActiveTab('opname')} className={`relative px-4 py-3 text-xs font-semibold transition-colors cursor-pointer ${activeTab === 'opname' ? 'text-emerald-600 border-b-2 border-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}>Opname Fisik</button>
          </nav>
        </div>

        <div className="p-5 animate-in fade-in slide-in-from-top-1 duration-200">
          {activeTab === 'stock' && <StokOutletTable selectedOutlet={selectedOutlet} onAction={handleTableItemAction} outletStok={outletStok} outlets={outlets} />}
          {activeTab === 'receive' && <PenerimaanGudangTable selectedOutlet={selectedOutlet} onConfirmClick={handleOpenTerimaModal} penerimaanList={penerimaanList} />}
          {activeTab === 'transfer' && <TransferOutletTable selectedOutlet={selectedOutlet} onCancelTransfer={handleCancelTransfer} onConfirmReceive={handleConfirmReceiveTransfer} transferList={transferList} outletList={outlets.map(o => ({ id: o.id, name: o.nama }))} />}
          {activeTab === 'retur' && <ReturGudangTable selectedOutlet={selectedOutlet} onCancelRetur={handleCancelRetur} returList={returList} />}
          {activeTab === 'opname' && <StockOpnameOutletTable selectedOutlet={selectedOutlet} opnameList={opnameList} />}
        </div>
      </div>

      <KonfirmasiTerimaModal isOpen={isTerimaOpen} onClose={() => { setIsTerimaOpen(false); setActiveTerimaDo(null); }} data={activeTerimaDo} onConfirm={handleConfirmReceive} processing={processing} />
      <FormTransferModal isOpen={isTransferOpen} onClose={() => setIsTransferOpen(false)} selectedOutlet={selectedOutlet} onSubmit={handleCreateTransfer} outlets={outlets} outletStok={outletStok} processing={processing} />
      <FormReturGudangModal isOpen={isReturOpen} onClose={() => setIsReturOpen(false)} selectedOutlet={selectedOutlet} onSubmit={handleCreateRetur} outlets={outlets} outletStok={outletStok} processing={processing} />
      <FormOpnameOutletModal open={isOpnameOpen} onClose={() => setIsOpnameOpen(false)} onSubmit={handleCreateOpname} products={opnameProducts} processing={processing} />
      <LihatMutasiModal data={lihatMutasi} onClose={() => setLihatMutasi(null)} mutasiLog={activeMutasiLogs} />
      <ConfirmDialog isOpen={!!confirmAction} onClose={() => setConfirmAction(null)} onConfirm={runConfirmAction} variant={confirmMeta[confirmAction?.type]?.variant} title={confirmMeta[confirmAction?.type]?.title || ''} message={confirmMeta[confirmAction?.type]?.message || ''} confirmLabel={confirmMeta[confirmAction?.type]?.confirmLabel} loading={processing} />
    </div>
  );
}
