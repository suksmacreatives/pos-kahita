import React, { useState, useEffect, useRef } from 'react';
import { Barcode } from 'lucide-react';
import BarcodeScannerModal from '../BarcodeScannerModal';


export default function KasirPosView({
    promos = [],
    selectedPromo,
    setSelectedPromo,
    filteredProducts,
    allProducts = [],
    searchQuery,
    setSearchQuery,
    addToCart,
    cart,
    setCart,
    outlet_name,
    outletKey = 'default',
    savedBills,
    setSavedBills,
    customerName,
    setCustomerName,
    isCheckoutView,
    setIsCheckoutView,
    selectedPayment,
    setSelectedPayment,
    inputUangDiterima,
    setInputUangDiterima,
    subtotal,
    nilaiDiskon,
    totalSetelahDiskon,
    uangKembalian,
    handleProsesBayarFinal,
    formatRupiah,
    isSidebarOpen,
}) {
    
    // --- STATE MANAGEMENT VIEW KIRI ---
    // 'grid' = menampilkan produk, 'saved_list' = menampilkan tabel daftar belanja full-screen
    const [leftContentView, setLeftContentView] = useState('grid');
    const [isBarcodeScannerOpen, setIsBarcodeScannerOpen] = useState(false);
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [showPromoModal, setShowPromoModal] = useState(false);
    

    // --- STATE POP-UP MULTI-VARIASI ---
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedColor, setSelectedColor] = useState(null);
    const [selectedSize, setSelectedSize] = useState(null);
    
    // Menyimpan kombinasi pesanan dalam pop-up. Struktur: { "Warna-Ukuran": quantity }
    const [variantSelection, setVariantSelection] = useState({});
    
    // --- STATE CUSTOM DIALOG SYSTEM ---
    const [customAlert, setCustomAlert] = useState({ isOpen: false, message: '' });
    const [customConfirm, setCustomConfirm] = useState({ isOpen: false, message: '', onConfirm: null });
    const [modalType, setModalType] = useState('default');

    // Helper untuk mengelompokkan varian berdasarkan warna (color kosong -> 'Default')
    const getColorName = (color) => {
        if (!color) return 'Default';
        if (typeof color === 'string') return color;
        return color.nama || 'Default';
    };

    // Normalisasi nilai varian agar string "undefined"/"null"/"-" tidak bocor ke backend
    const normalizeVariantValue = (value) => {
        if (!value) return null;
        const v = String(value).trim().toLowerCase();
        if (v === '' || v === 'undefined' || v === 'null' || v === '-' || v === 'default') return null;
        return String(value).trim();
    };

    // --- BARCODE SCANNER ---
    // Scanner barcode berperilaku seperti keyboard (ketik cepat + Enter).
    const allProductsRef = useRef(allProducts);
    allProductsRef.current = allProducts;
    const scanBufferRef = useRef('');
    const lastKeyTimeRef = useRef(0);
    const isScanSequenceRef = useRef(false);
    const scanHandlerRef = useRef(null);
    const scannerModalOpenRef = useRef(isBarcodeScannerOpen);
    scannerModalOpenRef.current = isBarcodeScannerOpen;
    const scanInFlightRef = useRef(false);
    const setSearchQueryRef = useRef(setSearchQuery);
    setSearchQueryRef.current = setSearchQuery;
    const [isResolvingScan, setIsResolvingScan] = useState(false);

    const buildCartItem = (product, v, qty = 1) => ({
        cart_id: `${product.id}-${normalizeVariantValue(v?.color)}-${normalizeVariantValue(v?.size)}-${Date.now()}-${Math.random()}`,
        product_id: product.id,
        variant_color: normalizeVariantValue(v?.color),
        variant_size: normalizeVariantValue(v?.size),
        id: product.id,
        name: product.name,
        price: Number(v?.price || product.price || 0),
        varianWarna: normalizeVariantValue(v?.color),
        varianUkuran: normalizeVariantValue(v?.size),
        quantity: qty,
    });

    const normalizeScanCode = (raw) =>
        String(raw || '')
            .replace(/[^A-Za-z0-9 .\-\/]/g, '')
            .trim()
            .toUpperCase();

    // Pencocokan cepat di list produk yang sudah ada di memory.
    const matchInMemory = (c) => {
        const products = allProductsRef.current;
        let matched = null;

        // 1. Cocokkan barcode_code varian (paling presisi)
        for (const p of products) {
            for (const v of p.variants || []) {
                if (v.barcode_code && String(v.barcode_code).toUpperCase() === c) {
                    matched = { product: p, variant: v };
                    break;
                }
            }
            if (matched) break;
        }

        // 2. Cocokkan barcode_code produk
        if (!matched) {
            const p = products.find(
                (pp) =>
                    pp.barcode_code &&
                    String(pp.barcode_code).toUpperCase() === c
            );

            matched = p
                ? { product: p, variant: null }
                : null;
        }

        // 3. Cocokkan SKU varian (kompatibilitas label lama berbasis SKU)
        for (const p of products) {
            for (const v of p.variants || []) {
                if (v.sku && String(v.sku).toUpperCase() === c) {
                    matched = { product: p, variant: v };
                    break;
                }
            }
            if (matched) break;
        }

        // 4. Cocokkan SKU produk (kompatibilitas label lama berbasis SKU)
        if (!matched) {
            const p = products.find(
                (pp) =>
                    pp.sku &&
                    String(pp.sku).toUpperCase() === c
            );

            matched = p
                ? { product: p, variant: null }
                : null;
        }

        return matched;
    };

    /*
     * List produk POS adalah snapshot saat halaman dibuka, jadi produk /
     * variant yang baru dibuat tidak akan pernah muncul di sana. Fallback
     * ke server memastikan barcode yang sah tetap ketemu tanpa refresh.
     * Outlet kasir dipakai sebagai scope di backend, hasilnya sama dengan
     * list produk yang tampil.
     */
    const matchViaServer = async (rawCode) => {
        const url = `${route('pos.scan-lookup')}?q=${encodeURIComponent(rawCode)}`;

        const response = await fetch(url, {
            headers: { Accept: 'application/json' },
        });

        if (!response.ok) return null;

        const data = await response.json();

        if (!data?.found || !data?.product) return null;

        const product = data.product;
        const variant = data.variant_id
            ? (product.variants || []).find((v) => v.id === data.variant_id) || null
            : null;

        return { product, variant };
    };

    const processScan = async (code) => {
        const c = normalizeScanCode(code);
        if (!c) return;

        if (scanInFlightRef.current) return;
        scanInFlightRef.current = true;

        try {
            let matched = matchInMemory(c);

            if (!matched) {
                setIsResolvingScan(true);

                try {
                    matched = await matchViaServer(code);
                } catch (err) {
                    console.error('Gagal lookup barcode ke server:', err);
                    matched = null;
                } finally {
                    setIsResolvingScan(false);
                }
            }

            if (!matched) {
                showAlert(`Barcode "${code}" tidak ditemukan. Pastikan produk sudah terdaftar di outlet ini.`);
                return;
            }

            setSearchQuery('');
            const { product, variant } = matched;

            // Tutup modal varian lama jika masih terbuka (hindari konflik)
            if (isModalOpen) {
                setIsModalOpen(false);
                setVariantSelection({});
            }

            // Scan barcode varian → langsung masuk keranjang ke varian tersebut
            if (variant) {
                addToCart(buildCartItem(product, variant));
                return;
            }

            // Produk non-varian atau 1 varian → langsung tambah
            const variants = product.variants || [];
            if (variants.length <= 1) {
                addToCart(buildCartItem(product, variants[0] || {}));
                return;
            }

            // Produk multi-varian → buka modal pemilihan warna/ukuran
            handleCardClick(product);
        } finally {
            scanInFlightRef.current = false;
        }
    };

    useEffect(() => {
        scanHandlerRef.current = processScan;
    });

    useEffect(() => {
        const isEditableTarget = (target) =>
            target instanceof HTMLElement &&
            (target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.isContentEditable);

        const handleKeyDown = (e) => {
            if (e.key === 'Enter') {
                const code = scanBufferRef.current.trim();
                const isScan =
                    code.length >= 3 &&
                    isScanSequenceRef.current &&
                    !scannerModalOpenRef.current &&
                    scanHandlerRef.current;

                scanBufferRef.current = '';
                isScanSequenceRef.current = false;

                // Enter biasa (cari produk / submit form) tidak boleh dicegat.
                if (!isScan) return;

                e.preventDefault();

                /*
                 * Kode hasil scan tidak boleh bocor ke kotak pencarian yang
                 * sedang fokus. Input-nya controlled, jadi harus lewat state.
                 */
                if (isEditableTarget(e.target)) {
                    setSearchQueryRef.current?.('');
                }

                scanHandlerRef.current(code);
                return;
            }

            if (e.key.length === 1) {
                const now = Date.now();
                const gap = now - lastKeyTimeRef.current;
                lastKeyTimeRef.current = now;

                if (gap > 0 && gap <= 50) {
                    isScanSequenceRef.current = true;
                } else if (gap > 120) {
                    isScanSequenceRef.current = false;
                }

                scanBufferRef.current += e.key;
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, []);

    React.useEffect(() => {
        if (isModalOpen && selectedProduct?.variants?.length > 0) {
            const firstV = selectedProduct.variants[0];
            const colorName = getColorName(firstV.color);
            setSelectedColor(colorName);
            setSelectedSize(firstV.size);
        }
    }, [isModalOpen, selectedProduct]);

    const currentVariant = selectedProduct?.variants?.find(v => {
    const colorName = getColorName(v.color);
    return colorName === selectedColor && v.size === selectedSize;
    });

    // Helper pemicu alert custom
    const showAlert = (msg) => {
        setCustomAlert({ isOpen: true, message: msg });
    };

    // Klik Produk -> Reset & Buka Modal Multi-Variasi
    const handleCardClick = (product) => {
        if (!product) return; 
        setSelectedProduct(product);
    const kategori =
        product.category?.name?.toLowerCase();
    setSelectedProduct(product);
    if (kategori === 'kebaya') {
        setModalType('kebaya');
    }
    else if (kategori === 'kamen') {
        setModalType('kamen');
    }
    else {
        setModalType('default');
    }
    setIsModalOpen(true);
};

    // Handler Tambah/Kurang Kuantitas Variasi di dalam Pop-up (- Angka +)
    const handleUpdateQuantityInModal = (warna, ukuran, delta) => {
        const key = `${warna}-${ukuran}`;
        const currentQty = variantSelection[key] || 0;
        const newQty = currentQty + delta;

        setVariantSelection(prev => {
            const updated = { ...prev };
            if (newQty <= 0) {
                delete updated[key];
            } else {
                updated[key] = newQty;
            }
            return updated;
        });
    };
    
    const handleKonfirmasiMultiVarian = () => {
    const keys = Object.keys(variantSelection);

    if (keys.length === 0) {
        showAlert(
            'Silakan tentukan jumlah pada variasi warna & ukuran terlebih dahulu!'
        );
        return;
    }

    // Buat item cart berdasarkan VARIANT yang benar
    const newItems = keys.map((key) => {
        const [warna, ukuran] = key.split('-');
        const qty = variantSelection[key];
        const variant = selectedProduct?.variants?.find((v) => {
        const colorName = getColorName(v.color);
        const normalizedColor =
            normalizeVariantValue(colorName);
        const normalizedWarna =
            normalizeVariantValue(warna);
        const normalizedSize =
            normalizeVariantValue(v.size);
        const normalizedUkuran =
            normalizeVariantValue(ukuran);

    // Jika produk tidak menggunakan ukuran,
    // cukup cocokkan warna.
    if (
        ukuran === null ||
        ukuran === 'null' ||
        ukuran === ''
    ) {
        return (
            normalizedColor ===
            normalizedWarna
        );
    }

    // Jika menggunakan warna + ukuran,
    // cocokkan keduanya.
    return (
        normalizedColor ===
            normalizedWarna &&
        normalizedSize ===
            normalizedUkuran
    );
});
        console.log('========== VARIANT CART ==========');
        console.log('Warna:', warna);
        console.log('Ukuran:', ukuran);
        console.log('Variant ditemukan:', variant);
        console.log('Harga variant:', variant?.price);
        console.log('Harga product:', selectedProduct?.price);
        console.log('==================================');

        return {
            cart_id: `${selectedProduct.id}-${warna}-${ukuran}-${Date.now()}-${Math.random()}`,
            product_id: selectedProduct.id,
            variant_color: normalizeVariantValue(warna),
            variant_size: normalizeVariantValue(ukuran),
            id: selectedProduct.id,
            name: selectedProduct.name,
            price: Number(variant?.price ?? selectedProduct.price ?? 0),
            varianWarna: normalizeVariantValue(warna),
            varianUkuran: normalizeVariantValue(ukuran),
            quantity: qty
        };
    });

    setCart((prevCart) => {
        const updatedCart = [...prevCart, ...newItems];

        console.log(
            'DEBUG: Berhasil menambahkan ke cart, total item sekarang:',
            updatedCart.length
        );

        console.log(
            'DEBUG: ITEM BARU:',
            newItems
        );

        return updatedCart;
    });

    setVariantSelection({});
    setIsModalOpen(false);
};

    // FUNGSI SIMPAN BILL (Dipicu dari tombol Simpan Bill kanan)
    const handleSimpanBillAction = () => {
        if (cart.length === 0) return;

    const nameForBill = customerName.trim() || `Pelanggan ${savedBills.length + 1}`;
    const newBill = {
            id: Date.now(),
            customerName: nameForBill,
            items: [...cart],
            total: subtotal
        };

        setSavedBills([...savedBills, newBill]);
        setCart([]);
        setCustomerName('');
        showAlert(`Belanjaan "${nameForBill}" dialihkan ke Daftar Belanja.`);
    };
    // FUNGSI RECALL BILL (Mengembalikan baris tabel terklik ke Box Pembayaran)
    const handleRecallBill = (bill) => {
    // 1. Jika keranjang kosong, langsung proses tanpa konfirmasi
    if (cart.length === 0) {
        processRecall(bill);
        return;
    }

    // 2. Jika keranjang ada isinya, munculkan konfirmasi
    setCustomConfirm({
        isOpen: true,
        message: 'Keranjang aktif tidak kosong. Simpan keranjang aktif saat ini ke daftar antrean?',
        onConfirm: (userConfirmed) => {
            if (userConfirmed) {
                // Simpan cart yang sekarang ke savedBills
                const temporaryBill = {
                    id: Date.now(),
                    customerName: customerName.trim() || 'Pelanggan Umum',
                    items: [...cart],
                    total: subtotal
                };
                setSavedBills(prev => [temporaryBill, ...prev]);
            }
            
            // Proses pengambilan bill yang dipilih
            processRecall(bill);
            
            // Tutup konfirmasi
            setCustomConfirm({ isOpen: false, message: '', onConfirm: null });
        }
    });
};

// Helper function untuk menghindari duplikasi kode
const processRecall = (bill) => {
    setCart([...bill.items]); 
    setCustomerName(bill.customerName);
    setSavedBills(prev => prev.filter(b => b.id !== bill.id));
    setLeftContentView('grid');
    setIsCheckoutView(false); 
};
const handleRemoveCartItem = (cartId) => {
    setCart(prev =>
        prev.filter(item => item.cart_id !== cartId)
    );
};
const categoryOptions = React.useMemo(() => {
    const categories = filteredProducts
        .map((product) => product.category?.name)
        .filter(Boolean);

    return ['all', ...new Set(categories)];
}, [filteredProducts]);

// Filter produk berdasarkan kategori
const categoryFilteredProducts = React.useMemo(() => {
    if (selectedCategory === 'all') {
        return filteredProducts;
    }

    return filteredProducts.filter(
        (product) =>
            product.category?.name?.toLowerCase() ===
            selectedCategory.toLowerCase()
    );
}, [filteredProducts, selectedCategory]);
    // --- STATE POPUP PEMBAYARAN ---
const [paymentCategory, setPaymentCategory] = useState(
    selectedPayment === 'Tunai' ? 'TUNAI' : 'NON_TUNAI'
);
const [selectedAccount, setSelectedAccount] = useState('');

const paymentStorageKey = React.useMemo(() => {
    const clean =
        outletKey !== null &&
        outletKey !== undefined &&
        String(outletKey).trim() !== ''
            ? String(outletKey).trim()
            : 'default';
    return `pos_payment_settings_${clean}`;
}, [outletKey]);

const paymentSettings = React.useMemo(() => {
    const defaultConfig = {
        cashPresets: [10000, 20000, 50000, 100000],
        accountsByMethod: {
            Transfer: [
                'BCA - 1234567890 a/n Kahita Busana',
                'Mandiri - 0987654321 a/n Kahita Busana',
            ],
            Debit: ['EDC BCA', 'EDC Mandiri'],
            QRIS: ['QRIS Statis Toko'],
        },
    };

    try {
        const raw = localStorage.getItem(paymentStorageKey);
        if (!raw) return defaultConfig;
        const parsed = JSON.parse(raw);

        return {
            cashPresets:
                Array.isArray(parsed.cashPresets) && parsed.cashPresets.length > 0
                    ? parsed.cashPresets.map((n) => Number(n)).filter((n) => n > 0)
                    : defaultConfig.cashPresets,
            accountsByMethod: {
                ...defaultConfig.accountsByMethod,
                ...(parsed.accountsByMethod || {}),
            },
        };
    } catch {
        return defaultConfig;
    }
}, [isCheckoutView, paymentStorageKey]);

useEffect(() => {
    if (!isCheckoutView) return;
    if (selectedPayment === 'Tunai') {
        setPaymentCategory('TUNAI');
    } else {
        setPaymentCategory('NON_TUNAI');
        const listAcc = paymentSettings.accountsByMethod[selectedPayment] || [];
        if (listAcc.length > 0 && !listAcc.includes(selectedAccount)) {
            setSelectedAccount(listAcc[0]);
        }
    }
}, [isCheckoutView, selectedPayment, paymentSettings]);

const formatRibuanInput = (val) => {
    if (val === '' || val === null || val === undefined) return '';
    const digits = String(val).replace(/\D/g, '');
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const handleSelectCategory = (category) => {
    setPaymentCategory(category);
    if (category === 'TUNAI') {
        setSelectedPayment('Tunai');
        setSelectedAccount('');
    } else {
        const nextMethod = ['QRIS', 'Transfer', 'Debit'].includes(selectedPayment)
            ? selectedPayment
            : 'QRIS';
        setSelectedPayment(nextMethod);
        const listAcc = paymentSettings.accountsByMethod[nextMethod] || [];
        setSelectedAccount(listAcc[0] || '');
    }
};

const handleSelectNonCashMethod = (method) => {
    setSelectedPayment(method);
    const listAcc = paymentSettings.accountsByMethod[method] || [];
    setSelectedAccount(listAcc[0] || '');
};

    return (
        <div className="flex-1 flex h-full overflow-hidden w-full bg-[#f4f6f9]">
            
            {/* =========================================================================
                AREA KIRI: KONDISIONAL SCREEN (GRID PRODUK / TABEL DAFTAR BELANJA FULL)
               ========================================================================= */}
<div className="flex-1 overflow-y-auto pb-4 px-6 pt-6">

    {leftContentView === 'grid' ? (
        <>
        {/* =========================
            SEARCH PRODUK
        ========================== */}
        {/* =========================
    SEARCH + BARCODE + KATEGORI
========================== */}
<div className="mb-6">

    <div className="flex items-center gap-3">

        {/* SEARCH PRODUK */}
        <div className="relative flex-1">

            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <svg
                    className="w-5 h-5 text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M21 21l-4.35-4.35m2.35-5.65a8 8 0 11-16 0 8 8 0 0116 0z"
                    />
                </svg>
            </div>

            <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama produk..."
                className="
                    w-full
                    pl-11
                    pr-10
                    py-3
                    bg-white
                    border
                    border-slate-200
                    rounded-xl
                    text-sm
                    text-slate-700
                    outline-none
                    focus:border-[#009664]
                    focus:ring-2
                    focus:ring-[#009664]/10
                    transition
                "
            />

            {searchQuery && (
                <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="
                        absolute
                        inset-y-0
                        right-0
                        pr-4
                        flex
                        items-center
                        text-slate-400
                        hover:text-slate-700
                    "
                >
                    ✕
                </button>
            )}

        </div>

        {/* SCAN BARCODE */}
        <button
    type="button"
    disabled={isResolvingScan}
    onClick={() => {
        console.log('SCAN BUTTON DIKLIK');
        setIsBarcodeScannerOpen(true);
    }}
    className="
        flex
        items-center
        justify-center
        gap-2
        h-[48px]
        px-5
        bg-white
        border
        border-slate-200
        rounded-xl
        text-slate-600
        hover:border-[#009664]
        hover:text-[#009664]
        hover:bg-emerald-50
        transition
        flex-shrink-0
        disabled:opacity-60
        disabled:pointer-events-none
    "
    title="Scan Barcode"
>
    <Barcode className="w-5 h-5" />

    <span className="text-sm font-semibold">
        {isResolvingScan ? 'Mencari...' : 'Scan'}
    </span>
</button>

        {/* FILTER KATEGORI */}
        <div className="w-48 flex-shrink-0">

            <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="
                    w-full
                    h-[48px]
                    px-3
                    bg-white
                    border
                    border-slate-200
                    rounded-xl
                    text-sm
                    text-slate-700
                    outline-none
                    focus:border-[#009664]
                    focus:ring-2
                    focus:ring-[#009664]/10
                    cursor-pointer
                "
            >
                {categoryOptions.map((category) => (
                    <option
                        key={category}
                        value={category}
                    >
                        {category === 'all'
                            ? 'Semua Kategori'
                            : category.charAt(0).toUpperCase() +
                              category.slice(1)}
                    </option>
                ))}
            </select>

        </div>

    </div>

    {/* INFO HASIL */}
    <div className="mt-2 text-xs text-slate-400">
        {searchQuery ? (
            <>
                Menampilkan{" "}
                <span className="font-bold text-slate-600">
                    {categoryFilteredProducts.length}
                </span>{" "}
                produk untuk "{searchQuery}"
            </>
        ) : (
            <>
                <span className="font-bold text-slate-600">
                    {categoryFilteredProducts.length}
                </span>{" "}
                produk tersedia
            </>
        )}
    </div>

</div>

        <div
    className={`grid gap-4 ${
        isSidebarOpen
            ? 'grid-cols-2'
            : 'grid-cols-3'
    }`}
>
            {categoryFilteredProducts.map((product) => {

                const totalStock =
                    product.variants?.reduce(
                        (sum, v) => sum + (Number(v.stock) || 0),
                        0
                    ) || 0;

                return (
                    <div
                        key={product.id}
                        onClick={() => handleCardClick(product)}
                        className=" bg-white rounded-sm overflow-hidden border border-slate-200 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all cursor-pointer"
                    >
                        <div className="relative aspect-square bg-slate-50 border-b border-slate-200">
                            {product.image ? (
                                <img
                                    src={product.image}
                                    alt={product.name}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-300 text-xs font-bold uppercase">
                                    No Image
                                </div>
                            )}
                        </div>

                        <div className="p-3">
                            <h3
                                className="
                                    font-bold
                                    text-slate-800
                                    text-xs
                                    uppercase
                                    leading-5
                                    line-clamp-2
                                    min-h-[40px]
                                "
                            >
                                {product.name}
                            </h3>

                            <div className="mt-3 flex items-end justify-between">
                                <div>
                                    <div className="text-sm font-black text-[#009664]">
                                        {formatRupiah(product.price)}
                                    </div>

                                    <div
                                        className={`text-[10px] font-bold ${
                                            totalStock > 0
                                                ? 'text-green-600'
                                                : 'text-red-500'
                                        }`}
                                    >
                                        Stock: {totalStock}
                                    </div>
                                </div>

                                <div className="w-9 h-9 border border-[#009664] text-[#009664] flex items-center justify-center font-bold rounded-sm hover:bg-[#009664] hover:text-white transition-all">
                                    +
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
</>
    ) : (

        <div className="bg-white rounded-l border border-slate-200 shadow-sm overflow-hidden">

    {/* HEADER */}
    <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">

        <div>
            <h2 className="text-lg font-black text-slate-800">
                Daftar Belanja Tersimpan
            </h2>

            <p className="text-xs text-slate-500 mt-1">
                Klik salah satu bill untuk memanggil kembali transaksi.
            </p>
        </div>

        <div className="text-right">
            <div className="text-2xl font-black text-[#009664]">
                {savedBills.length}
            </div>

            <div className="text-[11px] text-slate-400">
                Antrean
            </div>
        </div>

    </div>

    {savedBills.length === 0 ? (

        <div className="py-24 text-center">

            <div className="text-5xl mb-4">
                🧾
            </div>

            <h3 className="font-bold text-slate-700">
                Belum Ada Bill Tersimpan
            </h3>

            <p className="text-sm text-slate-400 mt-2">
                Bill yang disimpan akan muncul di sini.
            </p>

            <div className="mt-8">
                <button
                    type="button"
                    onClick={() => setLeftContentView('grid')}
                    className="px-5 py-2.5 rounded-l bg-[#009664] text-white text-xs font-bold hover:bg-emerald-700 transition shadow-sm"
                >
                    ← Kembali ke Produk
                </button>
            </div>

        </div>

    ) : (

        <div className="flex flex-col">

            <div className="overflow-x-auto">

                <table className="w-full">

                    <thead className="bg-slate-50 border-b border-slate-200">

                        <tr className="text-[11px] uppercase tracking-wider text-slate-500">

                            <th className="text-left px-5 py-4">
                                No
                            </th>

                            <th className="text-left px-5 py-4">
                                Pelanggan
                            </th>

                            <th className="text-left px-5 py-4">
                                Ringkasan Produk
                            </th>

                            <th className="text-center px-5 py-4">
                                Qty Item
                            </th>

                            <th className="text-right px-5 py-4">
                                Total
                            </th>

                        </tr>

                    </thead>

                    <tbody>

                        {savedBills.map((bill, index) => (

                            <tr
                                key={bill.id}
                                onClick={() => handleRecallBill(bill)}
                                className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer transition"
                            >

                                <td className="px-5 py-4 font-bold text-slate-500">
                                    {index + 1}
                                </td>

                                <td className="px-5 py-4">
                                    <div className="font-bold text-slate-800">
                                        {bill.customerName}
                                    </div>
                                </td>

                                <td className="px-5 py-4 text-sm text-slate-600">

                                    {bill.items
                                        .slice(0, 2)
                                        .map(item => item.name || item.customName)
                                        .join(', ')}

                                    {bill.items.length > 2 &&
                                        ` +${bill.items.length - 2} lainnya`}

                                </td>

                                <td className="px-5 py-4 text-center font-semibold text-slate-700">
                                    {bill.items.length}
                                </td>

                                <td className="px-5 py-4 text-right font-black text-[#009664]">
                                    {formatRupiah(bill.total)}
                                </td>

                            </tr>

                        ))}

                    </tbody>

                </table>

            </div>

            {/* FOOTER */}
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end">

                <button
                    type="button"
                    onClick={() => setLeftContentView('grid')}
                    className="px-5 py-2.5 rounded-l bg-[#009664] text-white text-xs font-bold hover:bg-emerald-700 transition shadow-sm"
                >
                    ← Kembali ke Produk
                </button>

            </div>

        </div>

    )}

</div>
    )}
</div>

            {/* =========================================================================
                AREA KANAN: BOX PEMBAYARAN UTAMA
               ========================================================================= */}
<div className="w-96 bg-white border-l border-gray-200 h-full min-h-0 flex flex-col flex-shrink-0 shadow-xl z-10">
    {/* BOX TOMBOL TOGGLE DAFTAR BELANJA */}
    <div className="p-2.5 border-b border-gray-200 bg-gray-50 flex flex-col flex-shrink-0">
        <button
            type="button"
            onClick={() =>
                setLeftContentView(
                    leftContentView === 'grid'
                        ? 'saved_list'
                        : 'grid'
                )
            }
            className={`w-full border p-2 rounded-l flex items-center justify-between text-xs font-bold transition shadow-sm ${
                leftContentView === 'saved_list'
                    ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                    : 'bg-white border-gray-200 hover:border-[#009664] text-gray-700'
            }`}
        >
            <div className="flex items-center space-x-2">
                <span>📋 Daftar Belanja</span>
                <span className="text-[11px] font-black">
                    Lihat Antrean
                </span>
            </div>
            <span className="bg-amber-500 text-white font-black px-2 py-0.5 rounded-full text-[10px]">
                {savedBills.length}
            </span>
        </button>
    </div>

    {/* Input Nama Pelanggan */}
    <div className="px-3.5 py-2 border-b border-gray-100 flex-shrink-0 bg-gray-50/30">
        <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">
            Nama Pelanggan
        </label>
        <input
            type="text"
            placeholder="Umum / Tulis nama pelanggan..."
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            className="w-full bg-white border border-gray-200 px-3 py-1.5 rounded-l text-xs font-bold focus:outline-none focus:border-[#009664]"
        />
    </div>

    {/* Keranjang Belanja Aktif */}
    <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2 space-y-2">
        {cart && cart.length > 0 ? (
            cart.map((item, index) => (
                <div
                    key={item.cart_id || index}
                    className="flex justify-between items-center text-xs border-b border-gray-100 pb-2"
                >
                    <div className="flex-1 pr-2">
                        <p className="font-bold leading-snug">{item.name || item.customName}</p>

                        <div className="flex flex-wrap gap-1 mt-0.5">
                            {item.varianWarna && (
                                <span className="bg-gray-100 px-1.5 py-0.5 rounded text-[10px]">
                                    {item.varianWarna}
                                </span>
                            )}

                            {item.varianUkuran &&
                                item.varianUkuran !== 'null' &&
                                item.varianUkuran !== 'NULL' &&
                                item.varianUkuran !== '-' && (
                                    <span className="bg-emerald-50 px-1.5 py-0.5 rounded text-[10px]">
                                        Size: {item.varianUkuran}
                                    </span>
                                )}
                        </div>
                    </div>

                    <div className="text-right mr-2 flex-shrink-0">
                        <p className="font-bold">
                            {formatRupiah(item.price * item.quantity)}
                        </p>

                        <p className="text-[10px] text-gray-400">
                            Qty: {item.quantity}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => handleRemoveCartItem(item.cart_id)}
                        className="w-6 h-6 rounded-full bg-red-50 hover:bg-red-100 text-red-500 font-bold flex items-center justify-center transition flex-shrink-0"
                    >
                        ✕
                    </button>
                </div>
            ))
        ) : (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 text-xs">
                <span>🛒 Keranjang kosong</span>
            </div>
        )}
    </div>

    {/* PANEL ACTIONS */}
    <div className="border-t border-gray-100 p-3 bg-white flex-shrink-0 space-y-2">
        {selectedPromo && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-xs">
                <div className="flex justify-between items-start">
                    <div>
                        <div className="font-bold text-emerald-700">
                            Promo Aktif
                        </div>
                        <div className="mt-0.5">
                            {selectedPromo.nama_promo}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setSelectedPromo(null)}
                        className="w-6 h-6 rounded-full bg-red-100 text-red-600 hover:bg-red-200 flex items-center justify-center font-bold"
                        title="Batalkan Promo"
                    >
                        ✕
                    </button>
                </div>

                <div className="flex justify-between items-center text-xs text-red-500 font-bold mt-1">
                    <span>Potongan Promo</span>
                    <span>- {formatRupiah(nilaiDiskon)}</span>
                </div>
            </div>
        )}

        <div className="flex justify-between items-center text-xs">
            <span className="font-bold text-gray-400 uppercase">Total Tagihan</span>
            <span className="text-base font-black text-gray-800">
                {formatRupiah(totalSetelahDiskon)}
            </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
            <button
                type="button"
                onClick={() => setCart([])}
                disabled={cart.length === 0}
                className="flex flex-col items-center justify-center py-1.5 px-2 rounded-l border border-red-100 bg-red-50/30 text-red-500 hover:bg-red-50 transition disabled:opacity-40"
            >
                <span className="text-sm">🗑️</span>
                <span className="text-[9px] font-bold mt-0.5">Clear</span>
            </button>

            <button
                type="button"
                onClick={() => setShowPromoModal(true)}
                className="flex flex-col items-center justify-center py-1.5 px-2 rounded-l border border-amber-100 bg-amber-50/30 text-amber-600 hover:bg-amber-50 transition"
            >
                <span className="text-sm">🎟️</span>
                <span className="text-[9px] font-bold mt-0.5">
                    Promo
                </span>
            </button>

            <button
                type="button"
                onClick={handleSimpanBillAction}
                disabled={cart.length === 0}
                className="flex flex-col items-center justify-center py-1.5 px-2 rounded-l border border-blue-100 bg-blue-50/30 text-blue-600 hover:bg-blue-50 transition disabled:opacity-40"
            >
                <span className="text-sm">💾</span>
                <span className="text-[9px] font-bold mt-0.5">Simpan Bill</span>
            </button>
        </div>

        <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => setIsCheckoutView(true)}
            className="w-full bg-[#009664] disabled:bg-gray-300 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-xl text-xs transition shadow-md uppercase tracking-wide"
        >
            Lanjutkan Pembayaran
        </button>
    </div>
</div>

{isCheckoutView && (
    <div className="fixed inset-0 z-[110] overflow-y-auto bg-black/50 backdrop-blur-[1px] p-2.5 sm:p-4 flex justify-center">
        <div className="bg-white w-full max-w-5xl my-auto rounded-2xl shadow-2xl border border-gray-100 flex flex-col">

            {/* HEADER POPUP */}
            <div className="px-5 py-2.5 border-b border-gray-100 flex items-center justify-between bg-white rounded-t-2xl">
                <div>
                    <h2 className="text-sm font-black text-gray-800 uppercase tracking-wide">
                        Metode Pembayaran
                    </h2>
                    <p className="text-[11px] text-gray-400">
                        {outlet_name ? `${outlet_name} • ` : ''}
                        {customerName?.trim() || 'Pelanggan Umum'}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => setIsCheckoutView(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition"
                >
                    ← Kembali
                </button>
            </div>

            {/* ISI POPUP 2 KOLOM */}
            <div className="grid grid-cols-1 lg:grid-cols-12">

                {/* KOLOM KIRI: TUNAI / NON TUNAI */}
                <div className="lg:col-span-7 p-4 space-y-3 border-b lg:border-b-0 lg:border-r border-gray-100">

                    {/* 2 MENU UTAMA: TUNAI & NON TUNAI */}
                    <div className="grid grid-cols-2 gap-2.5 bg-gray-100 p-1 rounded-xl">
                        <button
                            type="button"
                            onClick={() => handleSelectCategory('TUNAI')}
                            className={`py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 ${
                                paymentCategory === 'TUNAI'
                                    ? 'bg-[#009664] text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-800'
                            }`}
                        >
                            <span>💵</span>
                            <span>Tunai</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleSelectCategory('NON_TUNAI')}
                            className={`py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 ${
                                paymentCategory === 'NON_TUNAI'
                                    ? 'bg-[#009664] text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-800'
                            }`}
                        >
                            <span>💳</span>
                            <span>Non Tunai</span>
                        </button>
                    </div>

                    {/* MODE TUNAI */}
                    {paymentCategory === 'TUNAI' && (
                        <div className="space-y-3">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                                    Uang yang Diterima (Input Manual)
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="Masukkan jumlah uang..."
                                    value={formatRibuanInput(inputUangDiterima)}
                                    onChange={(e) => {
                                        const rawValue = e.target.value.replace(/\D/g, '');
                                        setInputUangDiterima(rawValue);
                                    }}
                                    className="w-full bg-gray-50 border border-gray-200 px-3.5 py-2 rounded-xl text-sm font-black text-gray-800 focus:outline-none focus:bg-white focus:border-[#009664]"
                                />
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                                        Pilihan Nominal Cepat (Amount)
                                    </label>
                                    <span className="text-[10px] text-gray-400">
                                        Pengaturan → Setting Amount
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInputUangDiterima(String(totalSetelahDiskon || 0))
                                        }
                                        className="py-2 px-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-[#009664] text-[11px] font-black transition truncate"
                                    >
                                        Uang Pas ({formatRupiah(totalSetelahDiskon)})
                                    </button>

                                    {paymentSettings.cashPresets.map((nominal) => {
                                        const isActive =
                                            Number(inputUangDiterima || 0) === Number(nominal);
                                        return (
                                            <button
                                                key={nominal}
                                                type="button"
                                                onClick={() =>
                                                    setInputUangDiterima(String(nominal))
                                                }
                                                className={`py-2 px-2.5 rounded-xl border text-[11px] font-extrabold transition ${
                                                    isActive
                                                        ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                                                        : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                                                }`}
                                            >
                                                {formatRupiah(nominal)}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODE NON TUNAI */}
                    {paymentCategory === 'NON_TUNAI' && (
                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                                    Pilih Metode Non Tunai
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {['QRIS', 'Transfer', 'Debit'].map((method) => {
                                        const active = selectedPayment === method;
                                        return (
                                            <button
                                                key={method}
                                                type="button"
                                                onClick={() => handleSelectNonCashMethod(method)}
                                                className={`py-2 px-2.5 text-xs font-black rounded-xl border text-center transition flex items-center justify-center gap-1.5 ${
                                                    active
                                                        ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                                                        : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-600'
                                                }`}
                                            >
                                                <span>
                                                    {method === 'QRIS'
                                                        ? '📱'
                                                        : method === 'Transfer'
                                                        ? '🏦'
                                                        : '💳'}
                                                </span>
                                                <span>{method}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {(selectedPayment === 'Transfer' || selectedPayment === 'Debit') && (
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                                        Pilih Jenis Rekening ({selectedPayment})
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {(paymentSettings.accountsByMethod[selectedPayment] || []).map(
                                            (acc) => {
                                                const isSelectedAcc = selectedAccount === acc;
                                                return (
                                                    <button
                                                        key={acc}
                                                        type="button"
                                                        onClick={() => setSelectedAccount(acc)}
                                                        className={`py-2 px-3 rounded-xl border text-left text-[11px] font-bold transition ${
                                                            isSelectedAcc
                                                                ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                                                                : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                                                        }`}
                                                    >
                                                        {acc}
                                                    </button>
                                                );
                                            }
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* KOLOM KANAN: RINGKASAN & TOMBOL SELESAIKAN */}
                <div className="lg:col-span-5 p-4 bg-gray-50/70 rounded-b-2xl lg:rounded-bl-none lg:rounded-br-2xl flex flex-col justify-between">
                    <div className="space-y-2.5">
                        <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">
                            Ringkasan Pembayaran
                        </h3>

                        <div className="bg-white p-3 rounded-2xl border border-gray-100 space-y-2 text-xs font-bold">
                            <div className="flex justify-between text-gray-500">
                                <span>Metode Terpilih:</span>
                                <span className="text-gray-800 font-black text-right">
                                    {selectedPayment}
                                    {selectedAccount ? ` (${selectedAccount})` : ''}
                                </span>
                            </div>

                            <div className="flex justify-between text-gray-500">
                                <span>Subtotal:</span>
                                <span>{formatRupiah(subtotal)}</span>
                            </div>

                            {selectedPromo && (
                                <div className="flex justify-between text-red-500">
                                    <span>Diskon:</span>
                                    <span>- {formatRupiah(nilaiDiskon)}</span>
                                </div>
                            )}

                            <div className="pt-1.5 border-t border-dashed border-gray-200 flex justify-between text-sm font-black text-[#009664]">
                                <span>Total Bayar:</span>
                                <span>{formatRupiah(totalSetelahDiskon)}</span>
                            </div>

                            {paymentCategory === 'TUNAI' && (
                                <div className="pt-1.5 border-t border-gray-100 flex justify-between text-sm font-black text-emerald-600">
                                    <span>Kembalian:</span>
                                    <span>{formatRupiah(uangKembalian)}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-3">
                        <button
                            type="button"
                            onClick={handleProsesBayarFinal}
                            className="w-full bg-[#009664] hover:bg-emerald-700 text-white font-black py-2.5 rounded-xl text-xs uppercase tracking-wider transition shadow-md"
                        >
                            Selesaikan Transaksi
                        </button>
                    </div>
                </div>

            </div>
        </div>
    </div>
)}
            {/* =========================================================================
                POP-UP MODAL MULTI-VARIASI (+ ANGKA -)rounded-l
               ========================================================================= */}
{isModalOpen && selectedProduct && (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm">
        {customAlert.isOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-100">
                    <div className="bg-white border border-slate-200 max-w-sm w-full rounded-l p-5 shadow-2xl flex flex-col gap-4 text-xs font-sans tracking-tight animate-in zoom-in-95 duration-100">
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Notifikasi Sistem</span>
                            <p className="text-slate-700 font-semibold text-xs leading-relaxed">{customAlert.message}</p>
                        </div>
                        <button 
                            type="button" 
                            onClick={() => setCustomAlert({ isOpen: false, message: '' })} 
                            className="w-full bg-[#009664] hover:bg-emerald-700 text-white font-bold py-2 rounded-l transition text-center uppercase tracking-wider"
                        >
                            Mengerti
                        </button>
                    </div>
                </div>
            )}
        <div className="bg-white rounded-t-l sm:rounded-l w-full max-w-lg flex flex-col max-h-[90vh] shadow-2xl overflow-hidden">
            <div className="p-4 border-b flex justify-between items-center">
                <h2 className="font-black text-slate-800">Pilih Varian</h2>
                <button onClick={() => setIsModalOpen(false)}>✕</button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-6">
                {/* 1. WARNA */}
                {(() => {
                    const colorGroups = Array.from(new Set(selectedProduct.variants?.map(v => getColorName(v.color))));
                    const hasSizeOnly = colorGroups.length === 1 && colorGroups[0] === 'Default';
                    if (hasSizeOnly) return null;
                    return (
                        <div>
                            <p className="font-bold text-sm mb-2">Warna</p>
                            <div className="flex flex-wrap gap-2">
                                {colorGroups.map(c => (
                                    <button 
                                        key={c} 
                                        onClick={() => { 
                                            setSelectedColor(c);
                                            // Reset ke size pertama yang tersedia untuk warna tersebut
                                            const firstSizeForColor = selectedProduct.variants.find(v => getColorName(v.color) === c)?.size;
                                            setSelectedSize(firstSizeForColor);
                                        }}
                                        className={`px-4 py-2 rounded-l text-xs font-bold border-2 ${selectedColor === c ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'}`}
                                    >{c}</button>
                                ))}
                            </div>
                        </div>
                    );
                })()}

                {/* 2. UKURAN */}
                <div>
                    <p className="font-bold text-sm mb-2">Ukuran</p>
                    <div className="flex flex-wrap gap-2">
                        {selectedProduct.variants
                            .filter(v => getColorName(v.color) === selectedColor)
                            .map(v => (
                                <button 
                                    key={v.id}
                                    onClick={() => setSelectedSize(v.size)}
                                    className={`px-4 py-2 rounded-l text-sm font-bold border-2 ${selectedSize === v.size ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'}`}
                                >{v.size || 'All Size'}</button>
                            ))}
                    </div>
                </div>

                {/* 3. STOK & QTY */}
                {currentVariant && (
                    <div className="pt-4 border-t space-y-4">
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-slate-600">
                                Stok: {currentVariant.stock}
                            </span>
                            <div className="flex items-center gap-4">
                                <button 
                                    onClick={() => handleUpdateQuantityInModal(selectedColor, selectedSize, -1)}
                                    className="w-10 h-10 rounded-full border bg-slate-50 font-black"
                                >-</button>
                                <span className="font-black w-8 text-center">
                                    {variantSelection[`${selectedColor}-${selectedSize}`] || 0}
                                </span>
                                <button 
                                    onClick={() => {
                                        const currentKey = `${selectedColor}-${selectedSize}`;
                                        const currentQty = variantSelection[currentKey] || 0;
                                        if (currentQty < currentVariant.stock) {
                                            handleUpdateQuantityInModal(selectedColor, selectedSize, 1);
                                        } else {
                                            showAlert("Stok tidak mencukupi!");
                                        }
                                    }}
                                    className="w-10 h-10 rounded-full bg-emerald-600 text-white font-black"
                                >+</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="p-4 border-t">
                <button 
                    onClick={handleKonfirmasiMultiVarian} 
                    disabled={!currentVariant || (variantSelection[`${selectedColor}-${selectedSize}`] || 0) === 0}
                    className="w-full py-4 bg-emerald-600 disabled:bg-gray-300 text-white font-black rounded-l"
                >
                    Tambah ke Keranjang
                </button>
            </div>
        </div>
    </div>
)}

            {/* =========================================================================
                CUSTOM SYSTEM COMPONENT: CHROMELESS MINIMALIST DIALOGS (ALERT & CONFIRM)
               ========================================================================= */}

            {customConfirm.isOpen && (
                <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in duration-100">
                    <div className="bg-white border border-slate-200 max-w-sm w-full rounded-l p-5 shadow-2xl flex flex-col gap-4 text-xs font-sans tracking-tight animate-in zoom-in-95 duration-100">
                        <div className="flex flex-col gap-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Konfirmasi Antrean</span>
                            <p className="text-slate-700 font-semibold text-xs leading-relaxed">{customConfirm.message}</p>
                        </div>
                        <div className="flex gap-2">
                            <button 
                                type="button" 
                                onClick={() => customConfirm.onConfirm(false)} 
                                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold py-2 rounded-l transition text-center uppercase tracking-wider"
                            >
                                Abaikan
                            </button>
                            <button 
                                type="button" 
                                onClick={() => customConfirm.onConfirm(true)} 
                                className="flex-1 bg-[#009664] hover:bg-emerald-700 text-white font-bold py-2 rounded-l transition text-center uppercase tracking-wider"
                            >
                                Simpan Dulu
                            </button>
                        </div>
                    </div>
                </div>
            )}
                {showPromoModal && (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center">
        <div className="bg-white rounded-l w-[500px] max-h-[80vh] overflow-hidden shadow-xl">

            <div className="px-5 py-4 border-b flex justify-between items-center">
                <h2 className="font-bold text-lg">
                    Daftar Promo Aktif
                </h2>

                <button
                    onClick={() => setShowPromoModal(false)}
                    className="text-red-500 font-bold"
                >
                    ✕
                </button>
            </div>

            <div className="p-4 max-h-[500px] overflow-y-auto">

                {promos.length === 0 ? (
                    <p className="text-center text-gray-400">
                        Tidak ada promo aktif
                    </p>
                ) : (
                    promos.map((promo) => (
                        <div
                            key={promo.id}
                            className="border rounded-l p-4 mb-3 hover:border-[#009664]"
                        >
                            <div className="font-bold">
                                {promo.nama_promo}
                            </div>

                            <div className="text-xs text-gray-500">
                                Kode: {promo.kode_promo}
                            </div>

                            <div className="text-sm mt-2">
                                {promo.tipe === 'persentase'
                                    ? `${promo.nilai_diskon}%`
                                    : formatRupiah(
                                          promo.nilai_diskon
                                      )}
                            </div>

                            <button
                                className="mt-3 px-3 py-1 rounded-l bg-[#009664] text-white text-xs"
                                onClick={() => {
                                    setSelectedPromo(promo);
                                    setShowPromoModal(false);
                                }}
                            >
                                Gunakan Promo
                            </button>
                        </div>
                    ))
                )}

            </div>
        </div>
    </div>
    
)}
{/* =========================================================================
    POPUP MODAL METODE PEMBAYARAN (TUNAI & NON TUNAI)
   ========================================================================= */}
{isCheckoutView && (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-2.5 md:p-4">
        <div className="bg-white w-full max-w-5xl max-h-[94vh] rounded-2xl shadow-2xl border border-gray-100 flex flex-col overflow-hidden">

            {/* HEADER POPUP */}
            <div className="px-4 py-3 md:px-6 md:py-3.5 border-b border-gray-100 flex items-center justify-between bg-white flex-shrink-0">
                <div>
                    <h2 className="text-sm md:text-base font-black text-gray-800 uppercase tracking-wide">
                        Metode Pembayaran
                    </h2>
                    <p className="text-[11px] md:text-xs text-gray-400">
                        {outlet_name ? `${outlet_name} • ` : ''}
                        {customerName?.trim() || 'Pelanggan Umum'}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => setIsCheckoutView(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition"
                >
                    ← Kembali
                </button>
            </div>

            {/* ISI POPUP 2 KOLOM (AKTIF MULAI MD / TABLET LANDSCAPE) */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-y-auto md:overflow-hidden">

                {/* KOLOM KIRI: TUNAI / NON TUNAI */}
                <div className="md:col-span-7 p-4 md:p-5 md:overflow-y-auto space-y-3.5 xl:space-y-5 border-b md:border-b-0 md:border-r border-gray-100">

                    {/* 2 MENU UTAMA: TUNAI & NON TUNAI */}
                    <div className="grid grid-cols-2 gap-2.5 bg-gray-100 p-1 rounded-xl">
                        <button
                            type="button"
                            onClick={() => handleSelectCategory('TUNAI')}
                            className={`py-2.5 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 ${
                                paymentCategory === 'TUNAI'
                                    ? 'bg-[#009664] text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-800'
                            }`}
                        >
                            <span>💵</span>
                            <span>Tunai</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => handleSelectCategory('NON_TUNAI')}
                            className={`py-2.5 px-3 rounded-lg text-xs font-black uppercase tracking-wider transition flex items-center justify-center gap-2 ${
                                paymentCategory === 'NON_TUNAI'
                                    ? 'bg-[#009664] text-white shadow-sm'
                                    : 'text-gray-600 hover:text-gray-800'
                            }`}
                        >
                            <span>💳</span>
                            <span>Non Tunai</span>
                        </button>
                    </div>

                    {/* MODE TUNAI */}
                    {paymentCategory === 'TUNAI' && (
                        <div className="space-y-3.5 xl:space-y-5">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                                    Uang yang Diterima (Input Manual)
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="Masukkan jumlah uang..."
                                    value={formatRibuanInput(inputUangDiterima)}
                                    onChange={(e) => {
                                        const rawValue = e.target.value.replace(/\D/g, '');
                                        setInputUangDiterima(rawValue);
                                    }}
                                    className="w-full bg-gray-50 border border-gray-200 px-3.5 py-2.5 xl:py-3.5 rounded-xl text-sm xl:text-base font-black text-gray-800 focus:outline-none focus:bg-white focus:border-[#009664]"
                                />
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                                        Pilihan Nominal Cepat (Amount)
                                    </label>
                                    <span className="text-[10px] text-gray-400">
                                        Bisa diatur di Pengaturan → Setting Amount
                                    </span>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setInputUangDiterima(String(totalSetelahDiskon || 0))
                                        }
                                        className="py-2.5 px-2 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-[#009664] text-xs font-black transition truncate"
                                    >
                                        Uang Pas ({formatRupiah(totalSetelahDiskon)})
                                    </button>

                                    {paymentSettings.cashPresets.map((nominal) => {
                                        const isActive =
                                            Number(inputUangDiterima || 0) === Number(nominal);
                                        return (
                                            <button
                                                key={nominal}
                                                type="button"
                                                onClick={() =>
                                                    setInputUangDiterima(String(nominal))
                                                }
                                                className={`py-2.5 px-2 rounded-xl border text-xs font-extrabold transition ${
                                                    isActive
                                                        ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                                                        : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                                                }`}
                                            >
                                                {formatRupiah(nominal)}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODE NON TUNAI */}
                    {paymentCategory === 'NON_TUNAI' && (
                        <div className="space-y-3.5 xl:space-y-5">
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                                    Pilih Metode Non Tunai
                                </label>
                                <div className="grid grid-cols-3 gap-2.5">
                                    {['QRIS', 'Transfer', 'Debit'].map((method) => {
                                        const active = selectedPayment === method;
                                        return (
                                            <button
                                                key={method}
                                                type="button"
                                                onClick={() => handleSelectNonCashMethod(method)}
                                                className={`p-2.5 xl:p-3.5 text-xs font-black rounded-xl border text-center transition ${
                                                    active
                                                        ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                                                        : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-600'
                                                }`}
                                            >
                                                <div className="text-base mb-0.5">
                                                    {method === 'QRIS'
                                                        ? '📱'
                                                        : method === 'Transfer'
                                                        ? '🏦'
                                                        : '💳'}
                                                </div>
                                                <div>{method}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {(selectedPayment === 'Transfer' || selectedPayment === 'Debit') && (
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                                        Pilih Jenis Rekening ({selectedPayment})
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {(paymentSettings.accountsByMethod[selectedPayment] || []).map(
                                            (acc) => {
                                                const isSelectedAcc = selectedAccount === acc;
                                                return (
                                                    <button
                                                        key={acc}
                                                        type="button"
                                                        onClick={() => setSelectedAccount(acc)}
                                                        className={`p-2.5 rounded-xl border text-left text-xs font-bold transition ${
                                                            isSelectedAcc
                                                                ? 'border-[#009664] bg-emerald-50 text-[#009664]'
                                                                : 'border-gray-200 bg-white hover:bg-gray-50 text-gray-700'
                                                        }`}
                                                    >
                                                        {acc}
                                                    </button>
                                                );
                                            }
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* KOLOM KANAN: RINGKASAN & TOMBOL SELESAIKAN */}
                <div className="md:col-span-5 p-4 md:p-5 bg-gray-50/70 flex flex-col justify-between">
                    <div className="space-y-3">
                        <h3 className="text-xs font-black text-gray-800 uppercase tracking-wider">
                            Ringkasan Pembayaran
                        </h3>

                        <div className="bg-white p-3.5 md:p-4 rounded-2xl border border-gray-100 space-y-2.5 text-xs font-bold">
                            <div className="flex justify-between text-gray-500">
                                <span>Metode Terpilih:</span>
                                <span className="text-gray-800 font-black text-right">
                                    {selectedPayment}
                                    {selectedAccount ? ` (${selectedAccount})` : ''}
                                </span>
                            </div>

                            <div className="flex justify-between text-gray-500">
                                <span>Subtotal:</span>
                                <span>{formatRupiah(subtotal)}</span>
                            </div>

                            {selectedPromo && (
                                <div className="flex justify-between text-red-500">
                                    <span>Diskon:</span>
                                    <span>- {formatRupiah(nilaiDiskon)}</span>
                                </div>
                            )}

                            <div className="pt-2 border-t border-dashed border-gray-200 flex justify-between text-sm font-black text-[#009664]">
                                <span>Total Bayar:</span>
                                <span>{formatRupiah(totalSetelahDiskon)}</span>
                            </div>

                            {paymentCategory === 'TUNAI' && (
                                <div className="pt-2 border-t border-gray-100 flex justify-between text-sm font-black text-emerald-600">
                                    <span>Kembalian:</span>
                                    <span>{formatRupiah(uangKembalian)}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="pt-3">
                        <button
                            type="button"
                            onClick={handleProsesBayarFinal}
                            className="w-full bg-[#009664] hover:bg-emerald-700 text-white font-black py-3 rounded-xl text-xs uppercase tracking-wider transition shadow-md"
                        >
                            Selesaikan Transaksi
                        </button>
                    </div>
                </div>

            </div>
        </div>
    </div>
)},
<BarcodeScannerModal
            open={isBarcodeScannerOpen}
            onClose={() => setIsBarcodeScannerOpen(false)}
            onScan={(barcode) => {
                setIsBarcodeScannerOpen(false);
                processScan(barcode);
            }}
        />
        </div>
        
    );

}