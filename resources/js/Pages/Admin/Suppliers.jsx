import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Head, router } from '@inertiajs/react';
import toast from 'react-hot-toast';
import AdminLayout from '@/Layouts/AdminLayout';
import DataTable from '@/Components/Admin/DataTable';
import { Truck, Plus, Edit, Trash, X } from 'lucide-react';

export default function Suppliers({ suppliers = [] }) {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [form, setForm] = useState({ nama: '', kota: '', telepon: '', alamat: '' });

    const showToast = (message, type = 'success') => {
        if (type === 'success') toast.success(message);
        else toast.error(message);
    };

    const openAddModal = () => {
        setEditing(null);
        setForm({ nama: '', kota: '', telepon: '', alamat: '' });
        setIsModalOpen(true);
    };

    const openEditModal = (row) => {
        setEditing(row);
        setForm({
            nama: String(row.nama || '').toUpperCase(),
            kota: row.kota || '',
            telepon: row.telepon || '',
            alamat: row.alamat || '',
        });
        setIsModalOpen(true);
    };

    const handleSave = () => {
        const isEdit = !!editing;
        const url = isEdit ? `/admin/suppliers/${editing.id}` : '/admin/suppliers';
        const method = isEdit ? 'patch' : 'post';
        const payload = { ...form, nama: String(form.nama || '').toUpperCase() };

        router[method](url, payload, {
            preserveScroll: true,
            onSuccess: () => {
                setIsModalOpen(false);
                setEditing(null);
                showToast(isEdit ? 'Supplier berhasil diperbarui' : 'Supplier berhasil ditambahkan');
            },
            onError: (errors) => showToast('Gagal menyimpan: ' + Object.values(errors).join(', '), 'error'),
        });
    };

    const handleDelete = () => {
        if (!deleteTarget) return;
        router.delete(`/admin/suppliers/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => { setDeleteTarget(null); showToast('Supplier berhasil dihapus'); },
            onError: (errors) => showToast(Object.values(errors).join(', ') || 'Gagal menghapus supplier', 'error'),
        });
    };

    const headers = [
        { key: 'nama', label: 'Nama Supplier', render: (row) => <span className="font-semibold text-gray-900">{String(row.nama || '').toUpperCase()}</span> },
        { key: 'kota', label: 'Kota', render: (row) => row.kota || <span className="text-gray-400">-</span> },
        { key: 'telepon', label: 'Telepon', render: (row) => row.telepon || <span className="text-gray-400">-</span> },
        { key: 'alamat', label: 'Alamat', render: (row) => <span className="text-gray-600">{row.alamat || '-'}</span> },
        {
            key: 'purchase_orders_count',
            label: 'PO / Retur',
            align: 'center',
            render: (row) => (
                <span className="text-xs font-semibold text-gray-700">
                    {row.purchase_orders_count || 0} / {row.supplier_returns_count || 0}
                </span>
            ),
        },
        {
            key: 'id',
            label: 'Aksi',
            align: 'center',
            render: (row) => (
                <div className="flex items-center justify-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
                    <button
                        onClick={() => openEditModal(row)}
                        className="p-1.5 rounded-lg border border-gray-100 bg-white hover:bg-blue-50 hover:text-blue-600 transition-colors shadow-sm cursor-pointer"
                        title="Edit Supplier"
                    >
                        <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                        onClick={() => setDeleteTarget(row)}
                        className="p-1.5 rounded-lg border border-gray-100 bg-white hover:bg-red-50 hover:text-red-600 transition-colors shadow-sm cursor-pointer"
                        title="Hapus Supplier"
                    >
                        <Trash className="w-3.5 h-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6 w-full min-h-screen pb-12 box-border">
            <Head title="Supplier" />

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <div className="text-[10px] md:text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                        <span>Dashboard</span>
                        <span>&rsaquo;</span>
                        <span className="text-emerald-600 font-bold">Suppliers</span>
                    </div>
                    <h1 className="text-xl md:text-2xl font-black text-gray-900 tracking-tight leading-none">Supplier</h1>
                    <p className="text-xs font-semibold text-gray-400 mt-1.5">Kelola informasi supplier/pemasok barang</p>
                </div>
                <button
                    onClick={openAddModal}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/10 hover:shadow-lg transition-all cursor-pointer"
                >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Supplier</span>
                </button>
            </div>

            <DataTable headers={headers} data={suppliers} emptyMessage="Belum ada supplier" />

            {isModalOpen && createPortal(
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-2xl max-w-md w-full space-y-5 animate-in zoom-in-95 duration-150">
                        <div className="flex items-center justify-between">
                            <h4 className="font-extrabold text-sm text-gray-950">{editing ? 'Edit Supplier' : 'Tambah Supplier'}</h4>
                            <button onClick={() => setIsModalOpen(false)} className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer">
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Nama Supplier</label>
                                <input type="text" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value.toUpperCase() })} className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 transition-all" placeholder="Nama supplier" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Kota</label>
                                <input type="text" value={form.kota} onChange={(e) => setForm({ ...form, kota: e.target.value })} className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 transition-all" placeholder="Kota (opsional)" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Telepon</label>
                                <input type="text" value={form.telepon} onChange={(e) => setForm({ ...form, telepon: e.target.value })} className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 transition-all" placeholder="Nomor telepon (opsional)" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Alamat</label>
                                <textarea value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 transition-all resize-none" rows={3} placeholder="Alamat (opsional)" />
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button onClick={() => setIsModalOpen(false)} className="px-3.5 py-2 border border-gray-200 text-gray-700 rounded-xl text-[11px] font-bold hover:bg-slate-100 transition-colors cursor-pointer">Batal</button>
                            <button onClick={handleSave} className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-bold shadow-md transition-colors cursor-pointer">{editing ? 'Simpan Perubahan' : 'Tambah'}</button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {deleteTarget && createPortal(
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-2xl max-w-sm w-full space-y-4 animate-in zoom-in-95 duration-150">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                                <Truck className="w-5 h-5 text-red-500" />
                            </div>
                            <div>
                                <h4 className="font-extrabold text-sm text-gray-950">Hapus Supplier</h4>
                                <p className="text-xs text-gray-600 mt-1">
                                    Yakin ingin menghapus <span className="font-bold">{deleteTarget.nama}</span>? Supplier yang sudah punya transaksi tidak bisa dihapus.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button onClick={() => setDeleteTarget(null)} className="px-3.5 py-2 border border-gray-200 text-gray-700 rounded-xl text-[11px] font-bold hover:bg-slate-100 transition-colors cursor-pointer">Batal</button>
                            <button onClick={handleDelete} className="px-3.5 py-2 bg-red-500 hover:bg-red-600 text-white rounded-xl text-[11px] font-bold shadow-md transition-colors cursor-pointer">Hapus</button>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
}

Suppliers.layout = (page) => <AdminLayout children={page} />;
