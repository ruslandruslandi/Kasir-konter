/* ============================================================================
   MINI STORE POS (CSOSDP) — SCRIPT.JS LENGKAP & TERVERIFIKASI

   PATOKAN BLOK:
   - [DB]        : Helper format angka & akses localStorage
   - [NAV]       : Navigasi halaman, menu sidebar, & History API back guard
   - [KATALOG]   : Filter kategori, pencarian, list produk, form produk, & produk kilat
   - [KERANJANG] : Direct counter, input qty, hapus item, subtotal, quick-cart, nav-cart-count, scanner, dadakan, checkout
   - [KALKULATOR]: Hitung manual (+ modal opsional) & tambah ke keranjang
   - [DIGITAL]   : Pulsa, PLN, tarik/setor tunai, e-wallet (+ tujuan opsional & estimasi untung akurat)
   - [UTANG]     : Render utang di dasbor & halaman utang
   - [LAPORAN]   : Filter tanggal global, dasbor, riwayat (list ringkas + warna laba), laporan katalog + CSV + laba bersih, laba rugi, stok
   - [STRUK]     : Struk 58mm, cetak, preview sukses, share WA (JPG + Teks), edit harga, & event delegation
   - [BACKUP]    : Profil toko, backup/restore JSON, reset, & boot
============================================================================ */

/* --- [DB] --- */
function formatRupiah(angka) {
  const n = parseInt(angka, 10);
  return isNaN(n) ? '0' : n.toLocaleString('id-ID');
}

function elById(id) {
  return document.getElementById(id);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bacaAngka(el) {
  const raw = String(el?.value ?? '').replace(/[^\d-]/g, '');
  const n = parseInt(raw, 10);
  return Number.isNaN(n) ? 0 : n;
}

let daftarProduk = JSON.parse(localStorage.getItem('dataProduk')) || [];
daftarProduk = daftarProduk.map(p => ({ ...p, stok: p.stok !== undefined ? p.stok : 10 }));
localStorage.setItem('dataProduk', JSON.stringify(daftarProduk));

let keranjangBelanja = [];
let transaksiTerakhir = null;
let editIndex = -1;
let produkBarcodeAktif = null;
let modeTambahKilat = 'permanen';
let kataKunciKasir = '';
let kategoriAktifKasir = 'Semua';
let metodeRiwayatAktif = 'SEMUA';

let waktuFilterAktif = 'HARI_INI';
let tanggalMulaiFilter = new Date().toISOString().split('T')[0];
let tanggalSelesaiFilter = new Date().toISOString().split('T')[0];

function simpanProdukDb() { localStorage.setItem('dataProduk', JSON.stringify(daftarProduk)); }
function ambilRiwayat() { return JSON.parse(localStorage.getItem('dataRiwayat')) || []; }
function simpanRiwayat(list) { localStorage.setItem('dataRiwayat', JSON.stringify(list)); }
function ambilUtang() { return JSON.parse(localStorage.getItem('dataUtang')) || []; }
function simpanUtang(list) { localStorage.setItem('dataUtang', JSON.stringify(list)); }
function waktuSekarangLabel() {
  return new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/* --- [NAV] --- */
let sedangSinkronHistori = false;

function ambilStateNavigasiSekarang() {
  const aktif = document.querySelector('.halaman.active');
  const modalAktif = document.querySelector('.modal-overlay.show');
  const sidebarTerbuka = Boolean(elById('sidebar-toggle')?.checked);

  return {
    pos: 'app',
    halaman: aktif ? aktif.id : 'halaman-kasir',
    modalId: modalAktif ? modalAktif.id : null,
    sidebar: sidebarTerbuka
  };
}

function dorongStateHistori() {
  if (sedangSinkronHistori) return;
  const state = ambilStateNavigasiSekarang();
  try {
    history.pushState(state, '', '#app');
  } catch (_) {}
}

function tutupModalTeratas() {
  const modals = Array.from(document.querySelectorAll('.modal-overlay.show'));
  const topModal = modals[modals.length - 1];
  if (!topModal) return false;
  topModal.classList.remove('show');
  return true;
}

function bukaHalaman(targetId, navDipilih = null, skipPush = false) {
  document.querySelectorAll('.halaman').forEach(h => h.classList.remove('active'));
  document.querySelectorAll('.bottom-nav .nav-item').forEach(n => n.classList.remove('active'));

  const targetEl = elById(targetId);
  if (targetEl) targetEl.classList.add('active');

  if (navDipilih) {
    navDipilih.classList.add('active');
  } else {
    const defaultNav = document.querySelector(`.bottom-nav .nav-item[data-target="${targetId}"]`);
    if (defaultNav) defaultNav.classList.add('active');
  }

  updateVisibilitasFloatingCart();

  if (targetId === 'halaman-riwayat') {
    pastikanElemenFilterTanggal('filter-waktu-riwayat');
    renderRiwayatTransaksi();
  } else if (targetId === 'halaman-dasbor') {
    pastikanElemenFilterTanggal('dasbor-section-filter');
    renderDasbor();
    renderDaftarUtang();
  } else if (targetId === 'halaman-utang') {
    renderDaftarUtang();
  } else if (targetId === 'halaman-laba-rugi') {
    pastikanElemenFilterTanggal('lr-section-filter');
    hitungLaporanLabaRugi();
  } else if (targetId === 'halaman-laporan-penjualan') {
    pastikanElemenFilterTanggal('laporan-section-filter');
    renderLaporanPenjualan();
  } else if (targetId === 'halaman-produk' || targetId === 'halaman-kasir') {
    renderDaftarProduk();
  }

  if (!skipPush) dorongStateHistori();
}

function initNavigasiHistory() {
  const awal = ambilStateNavigasiSekarang();
  try {
    history.replaceState({ ...awal, guardRoot: true }, '', '#app');
    history.pushState(awal, '', '#app');
  } catch (_) {}

  elById('sidebar-toggle')?.addEventListener('change', () => {
    dorongStateHistori();
  });

  window.addEventListener('popstate', (event) => {
    sedangSinkronHistori = true;

    const toggle = elById('sidebar-toggle');
    if (toggle?.checked) {
      toggle.checked = false;
      try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {}
      sedangSinkronHistori = false;
      return;
    }

    if (tutupModalTeratas()) {
      try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {}
      sedangSinkronHistori = false;
      return;
    }

    const halAktif = document.querySelector('.halaman.active')?.id;
    if (halAktif && halAktif !== 'halaman-kasir') {
      bukaHalaman('halaman-kasir', null, true);
      try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {}
      sedangSinkronHistori = false;
      return;
    }

    if (!event.state?.allowExit) {
      try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {}
    }

    sedangSinkronHistori = false;
  });
}

window.bukaMenuSidebar = function(targetId) {
  const toggle = elById('sidebar-toggle');
  if (toggle) toggle.checked = false;
  bukaHalaman(targetId);

  if (targetId === 'halaman-laba-rugi') hitungLaporanLabaRugi();
  else if (targetId === 'halaman-stok-masuk') renderManajemenStok();
  else if (targetId === 'halaman-laporan-penjualan') renderLaporanPenjualan();
  else if (targetId === 'halaman-utang') renderDaftarUtang();
};

/* --- [KATALOG] --- */
function renderFilterKategoriKasir() {
  const wadah = elById('filter-kategori-kasir');
  if (!wadah) return;

  const setKat = new Set(['Semua']);
  daftarProduk.forEach(p => setKat.add((p.kategori || 'Umum').trim()));
  if (!setKat.has(kategoriAktifKasir)) kategoriAktifKasir = 'Semua';

  wadah.innerHTML = Array.from(setKat).map(kat => {
    const aktif = kat === kategoriAktifKasir ? 'active' : '';
    return `<button type="button" class="chip-kategori ${aktif}" data-kategori="${escapeHtml(kat)}">${escapeHtml(kat)}</button>`;
  }).join('');
}

function renderDaftarProduk() {
  const wadahList = elById('daftar-produk-container');
  const wadahKatalog = elById('grid-katalog-kasir');
  renderFilterKategoriKasir();

  if (daftarProduk.length === 0) {
    if (wadahList) wadahList.innerHTML = '<p style="text-align:center; color:#888;">Inventaris kosong.</p>';
    if (wadahKatalog) wadahKatalog.innerHTML = '<p style="text-align:center; color:#888; padding:20px 0;">Katalog Kosong</p>';
    return;
  }

  let htmlList = '';
  let htmlKatalog = '';
  const q = kataKunciKasir.trim().toLowerCase();

  daftarProduk.forEach((p, i) => {
    const kat = (p.kategori || 'Umum').trim();

    if (wadahList) {
      htmlList += `
        <div class="item-produk-list">
          <div>
            <span class="badge-kategori">${escapeHtml(kat)}</span>
            <h4 style="margin:4px 0;">${escapeHtml(p.nama)}</h4>
            <p style="margin:0; font-size:0.85rem;">SKU: ${escapeHtml(p.kode)} | Stok: <b>${p.stok}</b></p>
            <p style="margin:4px 0 0; color:#27ae60; font-weight:700;">Rp ${formatRupiah(p.jual)}</p>
          </div>
          <div class="grup-tombol-aksi">
            <button type="button" class="btn-cetak-produk" data-aksi="barcode" data-index="${i}"><i class="fa-solid fa-print"></i></button>
            <button type="button" class="btn-edit-produk" data-aksi="edit" data-index="${i}"><i class="fa-solid fa-pen"></i></button>
            <button type="button" class="btn-hapus-produk" data-aksi="hapus" data-index="${i}"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>`;
    }

    const cocokKat = kategoriAktifKasir === 'Semua' || kat === kategoriAktifKasir;
    const cocokQ = !q || String(p.nama).toLowerCase().includes(q) || String(p.kode).toLowerCase().includes(q);

    if (wadahKatalog && cocokKat && cocokQ) {
      const itemDiKeranjang = keranjangBelanja.find(x => x.kode === p.kode);
      const qty = itemDiKeranjang ? itemDiKeranjang.qty : 0;
      const isSelected = qty > 0 ? 'selected' : '';

      htmlKatalog += `
        <div class="product-list-item ${isSelected}" data-index="${i}">
          <div class="product-item-info">
            <div class="product-item-meta">
              <span class="badge-kategori-mini">${escapeHtml(kat)}</span>
              <span class="badge-sku-mini">${escapeHtml(p.kode)}</span>
            </div>
            <h4 class="product-item-title">${escapeHtml(p.nama)}</h4>
            <div class="product-item-price-row">
              <span class="product-item-price">Rp ${formatRupiah(p.jual)}</span>
              <span class="product-item-stock">• Stok: ${p.stok}</span>
            </div>
          </div>
          <div class="product-item-action">
            ${qty > 0 ? `
              <div class="list-direct-counter">
                <button type="button" class="list-counter-btn" data-counter-min="${i}"><i class="fa-solid fa-minus"></i></button>
                <input type="number" class="list-counter-input" data-counter-input="${i}" value="${qty}" min="0" max="${p.stok}">
                <button type="button" class="list-counter-btn" data-counter-plus="${i}"><i class="fa-solid fa-plus"></i></button>
              </div>
            ` : `
              <button type="button" class="btn-add-list" data-add-first="${i}">
                <i class="fa-solid fa-plus"></i> Tambah
              </button>
            `}
          </div>
        </div>`;
    }
  });

  if (wadahList) wadahList.innerHTML = htmlList;
  if (wadahKatalog) wadahKatalog.innerHTML = htmlKatalog || '<p style="text-align:center; color:#888; padding:20px 0;">Produk tidak ditemukan.</p>';
}

elById('form-produk')?.addEventListener('submit', e => {
  e.preventDefault();
  const data = {
    nama: elById('input-nama').value.trim(),
    kategori: elById('input-kategori').value.trim() || 'Umum',
    beli: parseInt(elById('input-beli').value, 10) || 0,
    jual: parseInt(elById('input-jual').value, 10) || 0,
    stok: parseInt(elById('input-stok').value, 10) || 0,
    kode: elById('input-barcode').value.trim()
  };
  if (editIndex > -1) daftarProduk[editIndex] = data;
  else daftarProduk.push(data);
  simpanProdukDb();
  bukaHalaman('halaman-produk');
  renderDaftarProduk();
});

elById('btn-buat-barcode')?.addEventListener('click', () => {
  elById('input-barcode').value = 'SKU-' + Math.floor(1000000000 + Math.random() * 9000000000);
});

/* --- [PRODUK KILAT] --- */
function bukaFormKilat(mode) {
  modeTambahKilat = mode === 'sementara' ? 'sementara' : 'permanen';

  elById('modal-pilihan-kilat')?.classList.remove('show');

  const modalForm = elById('modal-form-kilat');
  const form = elById('form-kilat-input');
  if (!modalForm || !form) return;

  form.reset();

  const judul = elById('judul-modal-kilat');
  if (judul) {
    judul.innerText = modeTambahKilat === 'permanen'
      ? 'Tambah Kilat (Simpan Katalog)'
      : 'Tambah Kilat (Sementara ke Keranjang)';
  }

  const grupBeli = elById('grup-kilat-beli');
  const grupStok = elById('grup-kilat-stok');
  if (grupBeli) grupBeli.style.display = 'block';
  if (grupStok) grupStok.style.display = modeTambahKilat === 'permanen' ? 'block' : 'none';

  const inpBeli = elById('kilat-beli');
  const inpStok = elById('kilat-stok');
  if (inpBeli) inpBeli.value = '0';
  if (inpStok) inpStok.value = '10';

  modalForm.classList.add('show');
  dorongStateHistori();
}

elById('form-kilat-input')?.addEventListener('submit', function(e) {
  e.preventDefault();

  const nama = (elById('kilat-nama')?.value || '').trim();
  const beli = Math.max(0, parseInt(elById('kilat-beli')?.value, 10) || 0);
  const jual = Math.max(0, parseInt(elById('kilat-jual')?.value, 10) || 0);
  const stok = Math.max(1, parseInt(elById('kilat-stok')?.value, 10) || 10);

  if (!nama || jual <= 0) {
    return alert('❌ Lengkapi nama produk dan harga jual.');
  }

  if (modeTambahKilat === 'permanen') {
    const skuFinal = 'SKU-' + Math.floor(1000000000 + Math.random() * 9000000000);
    daftarProduk.unshift({
      nama,
      kategori: 'Umum',
      beli,
      jual,
      stok,
      kode: skuFinal
    });
    simpanProdukDb();
    renderDaftarProduk();

    keranjangBelanja.push({
      nama,
      kode: skuFinal,
      harga: jual,
      beli,
      qty: 1
    });
  } else {
    keranjangBelanja.push({
      nama,
      kode: 'TMP-' + Date.now(),
      harga: jual,
      beli,
      qty: 1
    });
  }

  perbaruiTampilanKeranjang();
  elById('modal-form-kilat')?.classList.remove('show');
});

/* --- [KERANJANG] --- */
function tambahKeKeranjangByIndeks(idx) {
  const p = daftarProduk[idx];
  if (!p) return;
  if (p.stok <= 0) return alert('❌ Stok barang ini sudah habis!');
  const ada = keranjangBelanja.find(x => x.kode === p.kode);
  if (ada) {
    if (ada.qty + 1 > p.stok) return alert('❌ Stok maksimal di keranjang tercapai!');
    ada.qty += 1;
  } else {
    keranjangBelanja.push({ nama: p.nama, kode: p.kode, harga: p.jual, beli: p.beli || 0, qty: 1 });
  }
  perbaruiTampilanKeranjang();
  renderDaftarProduk();
}

function ubahQty(idx, delta) {
  const item = keranjangBelanja[idx];
  if (!item) return;
  const db = daftarProduk.find(p => p.kode === item.kode);
  if (delta > 0 && db && item.qty + 1 > db.stok) return alert('❌ Stok maksimum tercapai!');
  item.qty += delta;
  if (item.qty <= 0) keranjangBelanja.splice(idx, 1);
  perbaruiTampilanKeranjang();
  renderDaftarProduk();
}

function updateVisibilitasFloatingCart() {
  const cartBar = elById('floating-quick-cart');
  const halKasir = elById('halaman-kasir');
  if (!cartBar) return;

  const totalItem = keranjangBelanja.reduce((s, x) => s + (x.qty || 0), 0);
  const isHalamanKasirActive = halKasir?.classList.contains('active');

  if (totalItem > 0 && isHalamanKasirActive) {
    cartBar.classList.add('show');
    halKasir.classList.add('has-quick-cart');
  } else {
    cartBar.classList.remove('show');
    halKasir?.classList.remove('has-quick-cart');
  }
}

function updateRingkasanKeranjangSaja() {
  const totalItem = keranjangBelanja.reduce((s, x) => s + (x.qty || 1), 0);
  const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0);

  if (elById('quick-cart-count')) elById('quick-cart-count').innerText = totalItem;
  if (elById('nav-cart-count')) elById('nav-cart-count').innerText = totalItem;
  if (elById('quick-cart-total-rp')) elById('quick-cart-total-rp').innerText = 'Rp ' + formatRupiah(totalHarga);
  if (elById('total-harga-keranjang')) elById('total-harga-keranjang').innerText = 'Rp ' + formatRupiah(totalHarga);

  hitungKembalianOtomatis();
}

function perbaruiTampilanKeranjang() {
  let html = '';
  const wadahIsi = elById('isi-keranjang');

  keranjangBelanja.forEach((item, i) => {
    const qty = item.qty || 1;
    const harga = item.harga || 0;
    const subtotal = qty * harga;

    html += `
      <div class="item-keranjang-row" data-cart-index="${i}">
        <div class="item-keranjang-info">
          <div class="item-keranjang-top">
            <div class="item-keranjang-title-wrap">
              <h4 class="item-keranjang-title">${escapeHtml(item.nama)}</h4>
              <button type="button" class="btn-cart-remove-inline" data-cart-remove="${i}" title="Hapus item" aria-label="Hapus item">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </div>
          <div class="item-keranjang-meta">
            <div class="cart-price-input-wrapper">
              <span class="cart-price-label">Rp</span>
              <input
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                class="cart-price-input"
                data-cart-price="${i}"
                value="${harga}"
              >
            </div>
            <span class="item-keranjang-subtotal">Sub: <b>Rp ${formatRupiah(subtotal)}</b></span>
          </div>
        </div>
        <div class="cart-counter-group">
          <button type="button" class="btn-cart-qty" data-cart-min="${i}"><i class="fa-solid fa-minus"></i></button>
          <input type="number" class="input-cart-qty" data-cart-qty-input="${i}" value="${qty}" min="0" inputmode="numeric">
          <button type="button" class="btn-cart-qty" data-cart-plus="${i}"><i class="fa-solid fa-plus"></i></button>
        </div>
      </div>`;
  });

  if (wadahIsi) {
    wadahIsi.innerHTML = html || '<p style="text-align:center; color:#888; padding: 20px 0;">Keranjang kosong.</p>';
  }

  updateRingkasanKeranjangSaja();
  updateVisibilitasFloatingCart();
}

function hitungKembalianOtomatis() {
  const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0);
  const mBayar = elById('select-metode-bayar')?.value || 'TUNAI';
  const inpUang = elById('input-uang-diterima');
  const teksKembalian = elById('teks-kembalian');
  const boxKembalian = elById('box-kembalian');
  const boxQuickCash = elById('quick-cash-row');
  const boxUangDiterima = elById('grup-uang-diterima');

  if (mBayar !== 'TUNAI') {
    if (boxUangDiterima) boxUangDiterima.style.display = 'none';
    if (boxQuickCash) boxQuickCash.style.display = 'none';
    if (boxKembalian) boxKembalian.style.display = 'none';
    return;
  }

  if (boxUangDiterima) boxUangDiterima.style.display = 'block';
  if (boxQuickCash) boxQuickCash.style.display = 'flex';
  if (boxKembalian) boxKembalian.style.display = 'flex';

  const rawVal = String(inpUang?.value ?? '').trim();
  const uangDiterima = parseInt(rawVal, 10) || 0;
  const selisih = uangDiterima - totalHarga;

  if (!teksKembalian) return;
  if (totalHarga === 0 || rawVal === '') {
    teksKembalian.innerText = 'Rp 0';
    teksKembalian.style.color = '#166534';
  } else if (selisih < 0) {
    teksKembalian.innerText = 'Kurang Rp ' + formatRupiah(Math.abs(selisih));
    teksKembalian.style.color = '#dc2626';
  } else {
    teksKembalian.innerText = 'Rp ' + formatRupiah(selisih);
    teksKembalian.style.color = '#166534';
  }
}

elById('input-uang-diterima')?.addEventListener('input', hitungKembalianOtomatis);

const selMetode = elById('select-metode-bayar');
const grupKredit = elById('grup-pelanggan-kredit');
const inpNamaKredit = elById('input-nama-pelanggan-kredit');
const inpDpKredit = elById('input-dp-kredit');

function sinkronFormKredit() {
  if (!grupKredit || !selMetode) return;
  grupKredit.style.display = selMetode.value === 'KREDIT' ? 'block' : 'none';
}
selMetode?.addEventListener('change', () => {
  sinkronFormKredit();
  hitungKembalianOtomatis();
});

elById('btn-tambah-dadakan')?.addEventListener('click', () => {
  const nama = elById('dadakan-nama').value.trim();
  const modal = parseInt(elById('dadakan-modal').value, 10) || 0;
  const jual = parseInt(elById('dadakan-jual').value, 10) || 0;
  if (!nama || jual <= 0) return alert('❌ Lengkapi Nama dan Harga Jual produk tambahan!');

  keranjangBelanja.push({ nama, kode: 'DADAKAN-' + Date.now(), harga: jual, beli: modal, qty: 1 });
  elById('dadakan-nama').value = '';
  elById('dadakan-modal').value = '';
  elById('dadakan-jual').value = '';
  perbaruiTampilanKeranjang();
});

elById('btn-bayar-sekarang')?.addEventListener('click', () => {
  if (!keranjangBelanja.length) return alert('Keranjang kosong!');
  const metode = selMetode?.value || 'TUNAI';
  let namaPelanggan = '', dp = 0, sisaUtang = 0;

  if (metode === 'KREDIT') {
    namaPelanggan = (inpNamaKredit?.value || '').trim();
    if (!namaPelanggan) return alert('Isi nama pelanggan untuk transaksi Kredit / Utang!');
  }

  for (const item of keranjangBelanja) {
    if (String(item.kode).startsWith('TMP-') || String(item.kode).startsWith('MANUAL-') || String(item.kode).startsWith('DADAKAN-')) continue;
    const db = daftarProduk.find(p => p.kode === item.kode);
    if (!db || db.stok < item.qty) return alert(`❌ Stok "${item.nama}" tidak cukup.`);
  }

  const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0);
  const totalModal = keranjangBelanja.reduce((s, x) => s + (x.beli || 0) * (x.qty || 1), 0);
  const totalItem = keranjangBelanja.reduce((s, x) => s + (x.qty || 1), 0);
  const uangDiterimaRaw = parseInt(elById('input-uang-diterima')?.value, 10);
  const uangDiterima = (!isNaN(uangDiterimaRaw) && uangDiterimaRaw > 0) ? uangDiterimaRaw : totalHarga;

  keranjangBelanja.forEach(item => {
    const db = daftarProduk.find(p => p.kode === item.kode);
    if (db) db.stok = Math.max(0, db.stok - item.qty);
  });
  simpanProdukDb();
  renderDaftarProduk();

  const tanggal = waktuSekarangLabel();
  const isoTanggal = new Date().toISOString();
  const rList = ambilRiwayat();
  const noStruk = `No.0-${String((rList.length || 0) + 1).padStart(3, '0')}`;
  const refKode = String(Date.now());

  if (metode === 'KREDIT') {
    dp = Math.max(0, Math.min(totalHarga, parseInt(inpDpKredit?.value, 10) || 0));
    sisaUtang = totalHarga - dp;
    if (sisaUtang > 0) {
      const uList = ambilUtang();
      uList.unshift({
        id: 'UTG-' + Date.now(), tanggal, isoTanggal, pelanggan: namaPelanggan,
        totalHarga, dp, sisa: sisaUtang, lunas: false,
        ringkasan: keranjangBelanja.map(x => `${x.nama} (${x.qty}x)`).join(', ')
      });
      simpanUtang(uList);
    }
  }

  transaksiTerakhir = {
    tanggal, isoTanggal, noStruk, refKode, metodeBayar: metode,
    pelanggan: namaPelanggan || undefined,
    dp: metode === 'KREDIT' ? dp : totalHarga,
    uangDiterima: metode === 'TUNAI' ? uangDiterima : totalHarga,
    sisaUtang: metode === 'KREDIT' ? sisaUtang : 0,
    status: metode === 'KREDIT' && sisaUtang > 0 ? 'Belum Lunas' : 'Lunas',
    items: [...keranjangBelanja], totalItem, totalHarga, totalModal
  };

  rList.unshift(transaksiTerakhir);
  simpanRiwayat(rList);

  keranjangBelanja = [];
  if (inpNamaKredit) inpNamaKredit.value = '';
  if (inpDpKredit) inpDpKredit.value = '0';
  if (selMetode) selMetode.value = 'TUNAI';
  if (elById('input-uang-diterima')) elById('input-uang-diterima').value = '';
  sinkronFormKredit();

  perbaruiTampilanKeranjang();
  elById('modal-keranjang')?.classList.remove('show');
  renderDasbor();
  renderDaftarUtang();
  elById('teks-sukses-total').innerText = metode === 'KREDIT'
    ? `Kredit (${namaPelanggan}) | Sisa: Rp ${formatRupiah(sisaUtang)}`
    : `Total (${metode}): Rp ${formatRupiah(totalHarga)}`;
  renderPreviewStrukSukses(transaksiTerakhir);
  elById('modal-sukses')?.classList.add('show');
  dorongStateHistori();
});

/* --- [KALKULATOR] --- */
let angkaSekarang = '0', angkaSebelumnya = '', operatorAktif = null, tungguAngkaBaru = false;
window.tekanKalkulator = function(btn) {
  const layar = document.querySelector('.angka-total');
  const label = document.querySelector('.label-total');
  if (!layar || !label) return;
  if (!isNaN(btn) && btn !== '') {
    angkaSekarang = (angkaSekarang === '0' || tungguAngkaBaru) ? btn : angkaSekarang + btn;
    tungguAngkaBaru = false;
  } else if (btn === 'AC') { angkaSekarang = '0'; angkaSebelumnya = ''; operatorAktif = null; label.innerText = 'Hitung Manual (Rp)'; }
  else if (btn === 'BACK') { angkaSekarang = angkaSekarang.length === 1 ? '0' : angkaSekarang.slice(0, -1); }
  else if (btn === '.') { if (!angkaSekarang.includes('.')) angkaSekarang += '.'; }
  else if (btn === '%') { angkaSekarang = (parseFloat(angkaSekarang) / 100).toString(); }
  else if (['+', '−', '-', '×', '*', '÷', '/'].includes(btn)) {
    angkaSebelumnya = angkaSekarang; operatorAktif = btn; tungguAngkaBaru = true;
    label.innerText = formatRupiah(angkaSebelumnya) + ' ' + btn;
  } else if (btn === '=' && operatorAktif) {
    const a = parseFloat(angkaSebelumnya), b = parseFloat(angkaSekarang);
    if (operatorAktif === '+') angkaSekarang = String(a + b);
    else if (operatorAktif === '−' || operatorAktif === '-') angkaSekarang = String(a - b);
    else if (operatorAktif === '×' || operatorAktif === '*') angkaSekarang = String(a * b);
    else if (operatorAktif === '÷' || operatorAktif === '/') angkaSekarang = String(b === 0 ? 0 : a / b);
    operatorAktif = null; tungguAngkaBaru = true; label.innerText = 'Hitung Manual (Rp)';
  }
  layar.innerText = formatRupiah(angkaSekarang);
};

elById('btn-tambah-manual-keranjang')?.addEventListener('click', () => {
  const nama = elById('input-nama-manual').value.trim();
  const harga = parseFloat(angkaSekarang);
  const modal = Math.max(0, parseInt(elById('input-modal-manual')?.value, 10) || 0);
  if (!nama || isNaN(harga) || harga <= 0) return alert('Isi nama dan harga manual!');

  keranjangBelanja.push({ nama, kode: 'MANUAL-' + Date.now(), harga, beli: modal, qty: 1 });
  perbaruiTampilanKeranjang();
  elById('input-nama-manual').value = '';
  if (elById('input-modal-manual')) elById('input-modal-manual').value = '';
  tekanKalkulator('AC');
});

/* --- [DIGITAL] --- */
const selJenis = elById('digital-jenis');
const inpTujuan = elById('digital-tujuan');
const inpNominal = elById('digital-nominal');
const selStatus = elById('digital-status');
const inpModal = elById('digital-modal') || elById('digital-harga-modal');
const inpBayar = elById('digital-bayar') || elById('digital-harga-jual');
const inpCatatan = elById('digital-catatan');

function deteksiOperator(no) {
  const b = String(no || '').replace(/\D/g, '');
  if (!b) return 'Deteksi otomatis aktif jika nomor HP diisi.';
  if (/^(0814|0815|0816|0855|0856|0857|0858)/.test(b)) return 'Operator: Indosat / IM3';
  if (/^(0811|0812|0813|0821|0822|0823|0851|0852|0853)/.test(b)) return 'Operator: Telkomsel / by.U';
  if (/^(0817|0818|0819|0859|0877|0878)/.test(b)) return 'Operator: XL';
  if (/^(0831|0832|0833|0838)/.test(b)) return 'Operator: Axis';
  if (/^(0895|0896|0897|0898|0899)/.test(b)) return 'Operator: Tri';
  if (/^(0881|0882|0883|0884|0885|0886|0887|0888|0889)/.test(b)) return 'Operator: Smartfren';
  return 'Cek kembali awalan nomor.';
}

function sinkronDigital() {
  const j = selJenis?.value || 'PULSA';
  const isTunai = j === 'TARIK_TUNAI' || j === 'SETOR_TUNAI';
  const tujuan = (inpTujuan?.value || '').trim();

  const elLabelTujuan = elById('label-digital-tujuan');
  const elLabelBayar = elById('label-digital-bayar');
  const elHint = elById('hint-digital-operator');
  const elEstimasi = elById('digital-estimasi-untung');

  if (elLabelTujuan) {
    elLabelTujuan.innerText = j === 'PLN'
      ? 'ID Pelanggan / Meter PLN (Opsional)'
      : isTunai
        ? 'No. Rekening / HP / Nasabah (Opsional)'
        : 'Nomor HP Tujuan (Opsional)';
  }

  if (elLabelBayar) {
    elLabelBayar.innerText = isTunai ? 'Total Diterima / Harga Jual (Rp)' : 'Harga Jual (Rp)';
  }

  if (elHint) {
    if (j === 'PLN') {
      elHint.innerText = 'Opsional — masukkan 11–12 digit ID PLN jika perlu.';
    } else if (isTunai) {
      elHint.innerText = 'Opsional — isi Harga Modal & Harga Jual agar selisih admin terhitung.';
    } else {
      elHint.innerText = tujuan
        ? deteksiOperator(tujuan)
        : 'Deteksi otomatis aktif jika nomor HP diisi.';
    }
  }

  const bayar = bacaAngka(inpBayar);
  const modal = bacaAngka(inpModal);
  const estimasi = bayar - modal;

  if (elEstimasi) {
    elEstimasi.innerText = (estimasi < 0 ? '-Rp ' : 'Rp ') + formatRupiah(Math.abs(estimasi));
  }
}

['input', 'change'].forEach(evt => {
  inpModal?.addEventListener(evt, sinkronDigital);
  inpBayar?.addEventListener(evt, sinkronDigital);
  inpTujuan?.addEventListener(evt, sinkronDigital);
  selJenis?.addEventListener(evt, sinkronDigital);
});

elById('form-digital')?.addEventListener('submit', e => {
  e.preventDefault();
  const j = selJenis?.value || 'PULSA';
  const tujuan = (inpTujuan?.value || '').trim();
  const nominal = (inpNominal?.value || '').trim();
  const bayar = bacaAngka(inpBayar);
  const modal = bacaAngka(inpModal);
  const status = selStatus?.value || 'Sukses';
  const catatan = (inpCatatan?.value || '').trim();
  const mapLabel = {
    PULSA: 'Pulsa/Data',
    PLN: 'Token PLN',
    TARIK_TUNAI: 'Tarik Tunai',
    SETOR_TUNAI: 'Setor Tunai',
    EWALET: 'Top Up E-Wallet'
  };

  const bagianTarget = tujuan || nominal || 'Tanpa Tujuan';
  const infoNominal = tujuan && nominal ? ` (${nominal})` : '';
  const infoCatatan = catatan ? ` [${catatan}]` : '';
  const isGagal = status === 'Gagal';

  const trx = {
    tanggal: waktuSekarangLabel(),
    isoTanggal: new Date().toISOString(),
    noStruk: `No.0-${String((ambilRiwayat().length || 0) + 1).padStart(3, '0')}`,
    refKode: String(Date.now()),
    metodeBayar: 'DIGITAL',
    status,
    items: [{
      nama: `${mapLabel[j] || 'Digital'} - ${bagianTarget}${infoNominal}${infoCatatan} [${status}]`,
      kode: 'DIG-' + Date.now(),
      harga: bayar,
      beli: modal,
      qty: 1
    }],
    totalItem: isGagal ? 0 : 1,
    totalHarga: isGagal ? 0 : bayar,
    totalModal: isGagal ? 0 : modal
  };

  const rList = ambilRiwayat();
  rList.unshift(trx);
  simpanRiwayat(rList);

  transaksiTerakhir = trx;
  renderDasbor();
  elById('form-digital').reset();
  if (inpModal) inpModal.value = '0';
  sinkronDigital();
  elById('teks-sukses-total').innerText = `Status: ${status} | Total: Rp ${formatRupiah(trx.totalHarga)}`;
  renderPreviewStrukSukses(transaksiTerakhir);
  elById('modal-sukses')?.classList.add('show');
  dorongStateHistori();
});

/* --- [UTANG] --- */
function renderDaftarUtang() {
  const uList = ambilUtang();
  const totalSisa = uList.filter(u => !u.lunas).reduce((s, u) => s + (u.sisa || 0), 0);

  const halUtang = elById('halaman-utang');
  const wadahPenuh = halUtang?.querySelector('#daftar-utang-container');
  const totalPenuh = halUtang?.querySelector('#total-sisa-utang');

  const halDasbor = elById('halaman-dasbor');
  const wadahDasbor = halDasbor?.querySelector('#dasbor-utang-container');
  const totalDasbor = halDasbor?.querySelector('#dasbor-sisa-utang');

  if (totalPenuh) totalPenuh.innerText = 'Sisa: Rp ' + formatRupiah(totalSisa);
  if (totalDasbor) totalDasbor.innerText = 'Sisa: Rp ' + formatRupiah(totalSisa);

  const buatCard = (u, idx) => `
    <div class="item-utang-card">
      <div>
        <b>${escapeHtml(u.pelanggan)}</b> <span class="${u.lunas ? 'badge-lunas' : 'badge-utang'}">${u.lunas ? 'Lunas' : 'Belum Lunas'}</span><br>
        <small style="color:#64748b;">${escapeHtml(u.tanggal)} • ${escapeHtml(u.ringkasan)}</small><br>
        <span style="font-size:0.85rem;">Sisa: <b style="color:${u.lunas ? '#16a34a' : '#d63031'};">Rp ${formatRupiah(u.sisa)}</b></span>
      </div>
      ${u.lunas ? '' : `<button type="button" class="btn-lunasi-utang" data-aksi-utang="bayar" data-idx="${idx}">Bayar</button>`}
    </div>`;

  if (wadahPenuh) {
    wadahPenuh.innerHTML = uList.length
      ? uList.map((u, idx) => buatCard(u, idx)).join('')
      : '<p style="text-align:center; color:#888;">Belum ada catatan utang/kredit.</p>';
  }
  if (wadahDasbor) {
    const aktif = uList.filter(u => !u.lunas).slice(0, 3);
    wadahDasbor.innerHTML = aktif.length
      ? aktif.map(u => buatCard(u, uList.findIndex(item => item.id === u.id))).join('')
      : '<p style="text-align:center; color:#888;">Tidak ada utang aktif.</p>';
  }
}

/* --- [LAPORAN] --- */
function ambilDateTransaksi(trx) {
  if (trx?.isoTanggal) {
    const d = new Date(trx.isoTanggal);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

function cocokFilterWaktu(trx, mode) {
  if (mode === 'SEMUA_WAKTU') return true;
  const d = ambilDateTransaksi(trx);
  if (!d) return true;

  const now = new Date();
  const awalHari = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const awalBesok = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const awalKemarin = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  if (mode === 'HARI_INI') return d >= awalHari && d < awalBesok;
  if (mode === 'KEMARIN') return d >= awalKemarin && d < awalHari;
  if (mode === 'MINGGU_INI') {
    const offsetSenin = (now.getDay() + 6) % 7;
    const awalMinggu = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetSenin);
    return d >= awalMinggu && d < awalBesok;
  }
  if (mode === 'BULAN_INI') {
    const awalBulan = new Date(now.getFullYear(), now.getMonth(), 1);
    return d >= awalBulan && d < awalBesok;
  }
  if (mode === 'PILIH_TANGGAL') {
    const start = new Date(tanggalMulaiFilter + 'T00:00:00');
    const end = new Date(tanggalSelesaiFilter + 'T23:59:59');
    return d >= start && d <= end;
  }
  return true;
}

function formatKolomWaktuKP(trx) {
  const d = ambilDateTransaksi(trx);
  if (!d) return { jam: '--:--:--', hari: '--', bulan: '', tahun: trx?.tanggal || '-' };
  const pad = n => String(n).padStart(2, '0');
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
  return {
    jam: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`,
    hari: String(d.getDate()),
    bulan: bln[d.getMonth()],
    tahun: String(d.getFullYear())
  };
}

function pastikanElemenFilterTanggal(containerId) {
  const target = elById(containerId);
  if (!target) return;

  let listFilter = target.querySelector('.filter-kategori-list-waktu');
  if (!listFilter) {
    listFilter = document.createElement('div');
    listFilter.className = 'filter-kategori-list filter-kategori-list-waktu';
    target.prepend(listFilter);
  }

  const modes = [
    { id: 'HARI_INI', label: 'Hari Ini', icon: '<i class="fa-solid fa-calendar-day"></i>' },
    { id: 'KEMARIN', label: 'Kemarin', icon: '<i class="fa-solid fa-calendar-minus"></i>' },
    { id: 'MINGGU_INI', label: 'Minggu Ini', icon: '<i class="fa-solid fa-calendar-week"></i>' },
    { id: 'BULAN_INI', label: 'Bulan Ini', icon: '<i class="fa-solid fa-calendar-days"></i>' },
    { id: 'PILIH_TANGGAL', label: 'Pilih Tanggal', icon: '<i class="fa-regular fa-calendar-check"></i>' },
    { id: 'SEMUA_WAKTU', label: 'Semua Waktu', icon: '<i class="fa-solid fa-infinity"></i>' }
  ];

  listFilter.innerHTML = modes.map(m => {
    const aktif = m.id === waktuFilterAktif ? 'active' : '';
    return `<button type="button" class="chip-kategori ${aktif}" data-global-waktu="${m.id}">${m.icon} ${m.label}</button>`;
  }).join('');

  let rangeBox = target.querySelector('.date-picker-range-box');
  if (!rangeBox) {
    rangeBox = document.createElement('div');
    rangeBox.className = 'date-picker-range-box';
    rangeBox.style.cssText = 'background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; margin-bottom:12px; display:none; flex-wrap:wrap; gap:10px; align-items:center;';
    rangeBox.innerHTML = `
      <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:130px;">
        <small style="font-weight:700; color:#475569;">Mulai:</small>
        <input type="date" class="input-tgl-mulai" style="padding:6px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; flex:1;" value="${tanggalMulaiFilter}">
      </div>
      <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:130px;">
        <small style="font-weight:700; color:#475569;">Sampai:</small>
        <input type="date" class="input-tgl-selesai" style="padding:6px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; flex:1;" value="${tanggalSelesaiFilter}">
      </div>
      <button type="button" class="btn-terapkan-tgl" style="background:#007bff; color:#fff; border:0; border-radius:8px; padding:7px 12px; font-size:0.82rem; font-weight:700; cursor:pointer;">Terapkan</button>
    `;
    listFilter.after(rangeBox);
  }

  rangeBox.style.display = waktuFilterAktif === 'PILIH_TANGGAL' ? 'flex' : 'none';
}

function perbaruiSemuaModulFilter() {
  pastikanElemenFilterTanggal('dasbor-section-filter');
  pastikanElemenFilterTanggal('filter-waktu-riwayat');
  pastikanElemenFilterTanggal('lr-section-filter');
  pastikanElemenFilterTanggal('laporan-section-filter');
  renderDasbor();
  renderRiwayatTransaksi();
  renderLaporanPenjualan();
  hitungLaporanLabaRugi();
}

function hitungRekapMetode(rList) {
  const map = { TUNAI: 0, QRIS: 0, TRANSFER: 0, KREDIT_DP: 0, DIGITAL: 0, PELUNASAN_KREDIT: 0 };
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    const m = t.metodeBayar || 'TUNAI';
    if (m === 'KREDIT') map.KREDIT_DP += (t.dp || 0);
    else if (map[m] !== undefined) map[m] += (t.totalHarga || 0);
  });
  return map;
}

function renderDasbor() {
  const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  let omset = 0, qty = 0;
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    omset += t.metodeBayar === 'KREDIT' ? (t.dp || 0) : (t.totalHarga || 0);
    qty += (t.totalItem || 0);
  });
  if (elById('dasbor-pendapatan')) elById('dasbor-pendapatan').innerText = 'Rp ' + formatRupiah(omset);
  if (elById('dasbor-transaksi')) elById('dasbor-transaksi').innerText = rList.length;
  if (elById('dasbor-terjual')) elById('dasbor-terjual').innerText = qty + ' Pcs';

  const wr = elById('dasbor-riwayat-container');
  if (!wr) return;
  const utama = rList.filter(t => t.metodeBayar !== 'PELUNASAN_KREDIT').slice(0, 3);
  wr.innerHTML = utama.length ? utama.map(t => `
    <div class="item-riwayat-mini">
      <div><b>${escapeHtml(t.tanggal)}</b><br><small>${t.totalItem} Item${t.metodeBayar ? ' • ' + escapeHtml(t.metodeBayar) : ''}</small></div>
      <b style="color:#27ae60;">Rp ${formatRupiah(t.totalHarga)}</b>
    </div>`).join('') : '<p style="text-align:center; color:#888;">Tidak ada transaksi pada periode ini.</p>';
}

function renderRiwayatTransaksi() {
  const wr = elById('daftar-riwayat-container');
  if (!wr) return;
  const rList = ambilRiwayat();

  const listWaktu = rList.filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  const ringkas = elById('ringkasan-metode-riwayat');
  if (ringkas) {
    const rekap = hitungRekapMetode(listWaktu);
    ringkas.innerHTML = `
      <div class="pill-metode">Tunai: <b>Rp ${formatRupiah(rekap.TUNAI)}</b></div>
      <div class="pill-metode">QRIS: <b>Rp ${formatRupiah(rekap.QRIS)}</b></div>
      <div class="pill-metode">Transfer: <b>Rp ${formatRupiah(rekap.TRANSFER)}</b></div>
      <div class="pill-metode">DP Kredit: <b>Rp ${formatRupiah(rekap.KREDIT_DP)}</b></div>
      <div class="pill-metode">Digital: <b>Rp ${formatRupiah(rekap.DIGITAL)}</b></div>
      <div class="pill-metode">Pelunasan: <b>Rp ${formatRupiah(rekap.PELUNASAN_KREDIT)}</b></div>
    `;
  }

  const hasil = rList
    .map((t, idxAsli) => ({ t, idxAsli }))
    .filter(({ t }) =>
      cocokFilterWaktu(t, waktuFilterAktif) &&
      (metodeRiwayatAktif === 'SEMUA' || (t.metodeBayar || 'TUNAI') === metodeRiwayatAktif)
    );

  wr.innerHTML = hasil.length
    ? `<div class="riwayat-kp-list">${hasil.map(({ t, idxAsli }) => {
        const w = formatKolomWaktuKP(t);
        const pendapatan = t.status === 'Gagal' ? 0 : (t.totalHarga || 0);
        const keuntungan = t.status === 'Gagal' ? 0 : ((t.totalHarga || 0) - (t.totalModal || 0));
        const labelKeuntungan = keuntungan < 0
          ? `-Rp ${formatRupiah(Math.abs(keuntungan))}`
          : `Rp ${formatRupiah(keuntungan)}`;

        return `
          <div class="item-riwayat-card kp-row" data-index="${idxAsli}">
            <div class="kp-waktu-col">
              <span class="kp-jam">${w.jam}</span>
              <div class="kp-tgl-wrap">
                <span class="kp-tgl-hari">${w.hari}</span>
                <span class="kp-tgl-meta"><b>${w.bulan}</b><span>${w.tahun}</span></span>
              </div>
            </div>
            <div class="kp-nilai-col">
              <div class="kp-label">Pendapatan</div>
              <div class="kp-nominal">Rp ${formatRupiah(pendapatan)}</div>
              <div class="kp-label">Keuntungan</div>
              <div class="kp-nominal laba ${keuntungan < 0 ? 'negatif' : ''}">${labelKeuntungan}</div>
            </div>
            <div class="kp-aksi-col">
              <button type="button" class="kp-btn-hapus" data-hapus-riwayat="${idxAsli}" title="Hapus" aria-label="Hapus transaksi">
                <i class="fa-regular fa-trash-can"></i>
              </button>
              <i class="fa-solid fa-arrow-right kp-panah"></i>
            </div>
          </div>`;
      }).join('')}</div>`
    : '<p style="text-align:center; color:#888;">Tidak ada transaksi pada periode/filter ini.</p>';
}

elById('btn-hapus-riwayat')?.addEventListener('click', () => {
  if (confirm('Hapus seluruh riwayat?')) {
    localStorage.removeItem('dataRiwayat');
    renderRiwayatTransaksi();
    renderDasbor();
  }
});

function hitungDataLaporanKatalog() {
  const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  const mapJual = {};
  let totalTrx = 0;

  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    totalTrx += 1;
    (t.items || []).forEach(i => {
      const key = i.kode || i.nama;
      if (!mapJual[key]) mapJual[key] = { qty: 0, omset: 0, modal: 0 };
      const qty = parseInt(i.qty, 10) || 0;
      const harga = parseInt(i.harga, 10) || 0;
      const beli = parseInt(i.beli, 10) || 0;
      mapJual[key].qty += qty;
      mapJual[key].omset += qty * harga;
      mapJual[key].modal += qty * beli;
    });
  });

  const rows = daftarProduk.map(p => {
    const stat = mapJual[p.kode] || mapJual[p.nama] || { qty: 0, omset: 0, modal: 0 };
    const stokAkhir = parseInt(p.stok, 10) || 0;
    const terjual = stat.qty;
    const stokAwal = stokAkhir + terjual;
    const totalModal = stat.modal;
    const totalPenjualan = stat.omset;
    const labaBersih = totalPenjualan - totalModal;

    return {
      nama: p.nama,
      kode: p.kode,
      stokAwal,
      stokAkhir,
      terjual,
      totalModal,
      totalPenjualan,
      labaBersih
    };
  });

  return { totalTrx, rows };
}

function renderLaporanPenjualan() {
  pastikanElemenFilterTanggal('laporan-section-filter');
  const { totalTrx, rows } = hitungDataLaporanKatalog();

  const totalStokAwal = rows.reduce((s, r) => s + r.stokAwal, 0);
  const totalStokAkhir = rows.reduce((s, r) => s + r.stokAkhir, 0);
  const totalQty = rows.reduce((s, r) => s + r.terjual, 0);
  const totalOmset = rows.reduce((s, r) => s + r.totalPenjualan, 0);
  const totalLaba = rows.reduce((s, r) => s + r.labaBersih, 0);

  if (elById('rep-total-trx')) elById('rep-total-trx').innerText = totalTrx;
  if (elById('rep-total-qty')) elById('rep-total-qty').innerText = totalQty + ' Pcs';
  if (elById('rep-total-omset')) elById('rep-total-omset').innerText = 'Rp ' + formatRupiah(totalOmset);
  if (elById('rep-total-laba')) elById('rep-total-laba').innerText = 'Rp ' + formatRupiah(totalLaba);

  const wadah = elById('ringkasan-produk-terjual');
  if (!wadah) return;

  if (!rows.length) {
    wadah.innerHTML = '<p style="text-align:center; color:#888; padding:16px;">Belum ada produk di katalog.</p>';
    return;
  }

  wadah.innerHTML = `
    <table class="tabel-laporan">
      <thead>
        <tr>
          <th>Produk</th>
          <th class="num">Stok Awal</th>
          <th class="num">Stok Akhir</th>
          <th class="num">Terjual</th>
          <th class="num">Total Penjualan</th>
          <th class="num">Laba Bersih</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(r => `
          <tr>
            <td><b>${escapeHtml(r.nama)}</b><br><small style="color:#64748b;">${escapeHtml(r.kode)}</small></td>
            <td class="num">${r.stokAwal}</td>
            <td class="num">${r.stokAkhir}</td>
            <td class="num">${r.terjual}</td>
            <td class="num">Rp ${formatRupiah(r.totalPenjualan)}</td>
            <td class="num teks-laba">Rp ${formatRupiah(r.labaBersih)}</td>
          </tr>
        `).join('')}
      </tbody>
      <tfoot>
        <tr>
          <td>TOTAL</td>
          <td class="num">${totalStokAwal}</td>
          <td class="num">${totalStokAkhir}</td>
          <td class="num">${totalQty}</td>
          <td class="num">Rp ${formatRupiah(totalOmset)}</td>
          <td class="num teks-laba">Rp ${formatRupiah(totalLaba)}</td>
        </tr>
      </tfoot>
    </table>
  `;
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

elById('btn-export-csv-laporan')?.addEventListener('click', () => {
  const { rows } = hitungDataLaporanKatalog();
  if (!rows.length) return alert('Belum ada produk katalog untuk di-download.');

  const header = ['Nama Produk', 'SKU', 'Stok Awal', 'Stok Akhir', 'Produk Terjual', 'Total Penjualan (Rp)', 'Laba Bersih (Rp)'];
  const lines = [header.map(escapeCsvCell).join(',')];

  rows.forEach(r => {
    lines.push([
      r.nama,
      r.kode,
      r.stokAwal,
      r.stokAkhir,
      r.terjual,
      r.totalPenjualan,
      r.labaBersih
    ].map(escapeCsvCell).join(','));
  });

  const totalStokAwal = rows.reduce((s, r) => s + r.stokAwal, 0);
  const totalStokAkhir = rows.reduce((s, r) => s + r.stokAkhir, 0);
  const totalQty = rows.reduce((s, r) => s + r.terjual, 0);
  const totalOmset = rows.reduce((s, r) => s + r.totalPenjualan, 0);
  const totalLaba = rows.reduce((s, r) => s + r.labaBersih, 0);

  lines.push(['TOTAL', '', totalStokAwal, totalStokAkhir, totalQty, totalOmset, totalLaba].map(escapeCsvCell).join(','));

  const csvBlob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(csvBlob);
  const a = document.createElement('a');
  const tgl = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `laporan-produk-katalog-${tgl}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

function hitungLaporanLabaRugi() {
  const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  let omset = 0, modal = 0;
  rList.forEach(t => {
    if (t.status === 'Gagal') return;
    omset += t.totalHarga || 0;
    modal += t.totalModal || 0;
  });
  if (elById('lr-omset')) elById('lr-omset').innerText = 'Rp ' + formatRupiah(omset);
  if (elById('lr-modal')) elById('lr-modal').innerText = 'Rp ' + formatRupiah(modal);
  if (elById('lr-laba')) elById('lr-laba').innerText = 'Rp ' + formatRupiah(omset - modal);
}

function renderManajemenStok() {
  const wr = elById('daftar-stok-container');
  if (!wr) return;
  wr.innerHTML = daftarProduk.map((p, i) => `
    <div class="item-stok-card">
      <div><b>${escapeHtml(p.nama)}</b><br><small>SKU: ${escapeHtml(p.kode)} | Stok: <b>${p.stok}</b></small></div>
      <button type="button" class="btn-tambah-stok" data-aksi="tambah-stok" data-index="${i}">+ Stok</button>
    </div>`).join('') || '<p style="text-align:center; color:#888;">Belum ada produk.</p>';
}

/* --- [STRUK] --- */
let aktifRiwayatIdx = -1;

function formatTanggalJamStruk(trx) {
  const d = ambilDateTransaksi(trx) || new Date();
  const pad = n => String(n).padStart(2, '0');
  return {
    tgl: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    jam: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  };
}

function ambilMetaPembayaranStruk(trx) {
  const rList = ambilRiwayat();
  const noUrut = aktifRiwayatIdx > -1 ? (rList.length - aktifRiwayatIdx) : (rList.length || 1);
  const noStruk = trx.noStruk || `No.0-${String(Math.max(1, noUrut)).padStart(3, '0')}`;
  const refKode = trx.refKode || String(Date.now());
  const metode = trx.metodeBayar || 'TUNAI';
  const labelBayar = metode === 'TUNAI' ? 'Bayar (Cash)' : `Bayar (${metode})`;
  const total = trx.totalHarga || 0;
  const uangBayar = metode === 'KREDIT'
    ? (trx.dp || 0)
    : (trx.uangDiterima !== undefined ? trx.uangDiterima : total);
  const kembali = metode === 'KREDIT' ? 0 : Math.max(0, uangBayar - total);

  return { noStruk, refKode, metode, labelBayar, total, uangBayar, kembali };
}

function formatTeksStrukWA(trx) {
  const profil = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'MINI STORE', alamat: 'Jl. Raya Perdagangan No. 88', footer: ''
  };
  const { tgl, jam } = formatTanggalJamStruk(trx);
  const { noStruk, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx);

  let t = `*${profil.nama}*\n`;
  if (profil.alamat) t += `${profil.alamat}\n`;
  t += `No: ${noStruk} | ${tgl} ${jam}\n`;
  t += `--------------------------------\n`;
  (trx.items || []).forEach(i => {
    const qty = i.qty || 1;
    const harga = i.harga || 0;
    t += `${i.nama} x${qty} - Rp ${formatRupiah(qty * harga)}\n`;
  });
  t += `--------------------------------\n`;
  t += `Total: *Rp ${formatRupiah(total)}*\n`;
  t += `${labelBayar}: Rp ${formatRupiah(uangBayar)}\n`;
  t += `Kembali: Rp ${formatRupiah(kembali)}`;
  if (profil.footer) t += `\n${profil.footer}`;
  return t;
}

function renderPreviewStrukSukses(trx) {
  const box = elById('preview-struk-sukses');
  if (!box || !trx) return;

  const profil = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'MINI STORE', alamat: '', footer: ''
  };
  const { tgl, jam } = formatTanggalJamStruk(trx);
  const { noStruk, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx);

  box.innerHTML = `
    <div class="struk-preview-head">
      <b>${escapeHtml(profil.nama)}</b>
      <small>No. TRX: ${escapeHtml(noStruk)}</small>
      <small>Tanggal: ${tgl}, ${jam.slice(0, 5)}</small>
    </div>
    ${(trx.items || []).map(i => {
      const qty = i.qty || 1;
      const sub = qty * (i.harga || 0);
      return `
        <div class="struk-preview-item">
          <span>${escapeHtml(i.nama)}</span>
          <span>x${qty}</span>
          <span>Rp ${formatRupiah(sub)}</span>
        </div>`;
    }).join('')}
    <hr class="struk-preview-divider">
    <div class="struk-preview-row total"><span>Total:</span><span>Rp ${formatRupiah(total)}</span></div>
    <div class="struk-preview-row"><span>${labelBayar}:</span><span>Rp ${formatRupiah(uangBayar)}</span></div>
    <div class="struk-preview-row kembali"><span>Kembali:</span><b>Rp ${formatRupiah(kembali)}</b></div>
  `;
}

function buatBlobStrukJPG(trx) {
  return new Promise(resolve => {
    const profil = JSON.parse(localStorage.getItem('profilToko')) || {
      nama: 'MINI STORE', alamat: '', footer: ''
    };
    const { tgl, jam } = formatTanggalJamStruk(trx);
    const { noStruk, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx);
    const items = trx.items || [];

    const width = 540;
    const height = 310 + items.length * 42;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(profil.nama, width / 2, 48);

    ctx.fillStyle = '#64748b';
    ctx.font = '17px sans-serif';
    ctx.fillText(`No. TRX: ${noStruk}`, width / 2, 80);
    ctx.fillText(`Tanggal: ${tgl}, ${jam.slice(0, 5)}`, width / 2, 106);

    ctx.strokeStyle = '#cbd5e1';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(32, 128);
    ctx.lineTo(width - 32, 128);
    ctx.stroke();
    ctx.setLineDash([]);

    let y = 164;
    items.forEach(i => {
      const qty = i.qty || 1;
      const sub = qty * (i.harga || 0);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '20px sans-serif';
      ctx.fillText(i.nama, 32, y);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748b';
      ctx.fillText(`x${qty}`, width - 190, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`Rp ${formatRupiah(sub)}`, width - 32, y);
      y += 40;
    });

    ctx.strokeStyle = '#cbd5e1';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(32, y - 10);
    ctx.lineTo(width - 32, y - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawRow = (label, val, bold = false, color = '#0f172a') => {
      ctx.textAlign = 'left';
      ctx.fillStyle = color;
      ctx.font = `${bold ? 'bold ' : ''}21px sans-serif`;
      ctx.fillText(label, 32, y + 22);
      ctx.textAlign = 'right';
      ctx.fillText(val, width - 32, y + 22);
      y += 34;
    };

    drawRow('Total:', `Rp ${formatRupiah(total)}`, true, '#0f172a');
    drawRow(`${labelBayar}:`, `Rp ${formatRupiah(uangBayar)}`, false, '#475569');
    drawRow('Kembali:', `Rp ${formatRupiah(kembali)}`, true, '#16a34a');

    canvas.toBlob(blob => resolve(blob), 'image/jpeg', 0.92);
  });
}

async function bagikanStrukWAJpgDanTeks(trx) {
  if (!trx) return;
  const teks = formatTeksStrukWA(trx);
  const blob = await buatBlobStrukJPG(trx);

  if (blob && navigator.canShare) {
    const file = new File([blob], `struk-${trx.refKode || Date.now()}.jpg`, { type: 'image/jpeg' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: 'Struk Transaksi',
          text: teks,
          files: [file]
        });
        return;
      } catch (_) {}
    }
  }

  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `struk-${trx.refKode || Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(teks), '_blank');
}

function prosesCetakStrukObj(trx) {
  if (!trx) return;
  const profil = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'CSOSDP1201',
    alamat: 'jl.raya cidaun',
    footer: ''
  };
  const { tgl, jam } = formatTanggalJamStruk(trx);
  const { noStruk, refKode, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx);
  const area = elById('struk-print-area');
  if (!area) return;

  area.innerHTML = `
    <div class="struk-58-header">
      <div class="struk-58-title">${escapeHtml(profil.nama)}</div>
      <div>${escapeHtml(profil.alamat || '')}</div>
      <div class="struk-58-ref">${escapeHtml(refKode)}</div>
    </div>
    <hr class="struk-58-hr">
    <div class="struk-58-meta">
      <div>
        <div>${tgl}</div>
        <div>${jam}</div>
        <div>${noStruk}</div>
      </div>
      <div class="struk-58-right">${escapeHtml(trx.pelanggan || '')}</div>
    </div>
    <hr class="struk-58-hr">
    <div class="struk-58-items">
      ${(trx.items || []).map(i => {
        const qty = i.qty || 1;
        const harga = i.harga || 0;
        const sub = qty * harga;
        return `
          <div class="struk-58-item">
            <div class="struk-58-item-nama">${escapeHtml(i.nama)}</div>
            <div class="struk-58-item-sub">
              <span>${qty} x ${formatRupiah(harga)}</span>
              <span>Rp ${formatRupiah(sub)}</span>
            </div>
          </div>`;
      }).join('')}
    </div>
    <hr class="struk-58-hr">
    <div class="struk-58-sum">
      <div class="struk-58-row"><span>Total</span><span>Rp ${formatRupiah(total)}</span></div>
      <div class="struk-58-row"><span>${labelBayar}</span><span>Rp ${formatRupiah(uangBayar)}</span></div>
      <div class="struk-58-row"><span>Kembali</span><span>Rp ${formatRupiah(kembali)}</span></div>
    </div>
    ${profil.footer ? `<div class="struk-58-footer">${escapeHtml(profil.footer)}</div>` : ''}
  `;
  window.print();
}

function prosesBagikanStrukShare(trx) {
  bagikanStrukWAJpgDanTeks(trx);
}

function hitungUlangTotalTransaksi(trx) {
  const items = Array.isArray(trx.items) ? trx.items : [];
  trx.totalHarga = items.reduce((s, x) => s + ((x.harga || 0) * (x.qty || 1)), 0);
  trx.totalModal = items.reduce((s, x) => s + ((x.beli || 0) * (x.qty || 1)), 0);
  trx.totalItem = items.reduce((s, x) => s + (x.qty || 1), 0);
  if (trx.metodeBayar === 'KREDIT') {
    const dp = Math.max(0, trx.dp || 0);
    trx.sisaUtang = Math.max(0, trx.totalHarga - dp);
    trx.status = trx.sisaUtang === 0 ? 'Lunas' : 'Belum Lunas';
  }
}

function refreshSemuaLaporan() {
  renderRiwayatTransaksi();
  renderDasbor();
  renderLaporanPenjualan();
  hitungLaporanLabaRugi();
}

function renderPreviewStruk() {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  const box = elById('isi-preview-struk');
  if (!trx || !box) return;

  const profil = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'CSOSDP1201', alamat: 'jl.raya cidaun', footer: ''
  };
  const { tgl, jam } = formatTanggalJamStruk(trx);
  const { noStruk, refKode, metode, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx);
  const items = Array.isArray(trx.items) ? trx.items : [];

  box.innerHTML = `
    <div class="struk-ui-header">
      <h4>${escapeHtml(profil.nama)}</h4>
      <small style="color:#64748b;">${escapeHtml(profil.alamat || '')}</small><br>
      <small style="color:#64748b;">${escapeHtml(refKode)}</small>
    </div>
    <div class="struk-58-meta" style="margin-bottom:8px;">
      <div>
        <div>${tgl}</div>
        <div>${jam}</div>
        <div>${noStruk}</div>
      </div>
      <div class="struk-58-right">${escapeHtml(trx.pelanggan || metode)}</div>
    </div>
    <div>
      ${items.map((it, i) => {
        const qty = it.qty || 1, harga = it.harga || 0;
        return `
          <div class="struk-item-row">
            <div>
              <b>${escapeHtml(it.nama)}</b><br>
              <small style="color:#64748b;">${qty} x ${formatRupiah(harga)} = <b>Rp ${formatRupiah(qty * harga)}</b></small>
            </div>
            <div class="struk-edit-harga-grup">
              <input type="number" min="0" class="struk-input-harga" id="struk-harga-${i}" value="${harga}">
              <button type="button" class="btn-simpan-harga-struk" data-save-harga="${i}">Simpan</button>
            </div>
          </div>`;
      }).join('') || '<p style="text-align:center; color:#888;">Tidak ada item.</p>'}
    </div>
    <div class="struk-ui-total">
      <span>Total</span>
      <span style="color:#16a34a;">Rp ${formatRupiah(total)}</span>
    </div>
    <div class="detail-riwayat-row">
      <span>${labelBayar}</span>
      <b>Rp ${formatRupiah(uangBayar)}</b>
    </div>
    <div class="detail-riwayat-row">
      <span>Kembali</span>
      <b>Rp ${formatRupiah(kembali)}</b>
    </div>
    ${metode === 'KREDIT' ? `
      <div class="struk-kredit-meta">
        <span>DP: <b>Rp ${formatRupiah(trx.dp || 0)}</b></span>
        <span style="color:#dc2626;">Sisa Utang: <b>Rp ${formatRupiah(trx.sisaUtang || 0)}</b></span>
      </div>` : ''}
    ${profil.footer ? `<p style="text-align:center; margin:10px 0 0; font-size:0.8rem; color:#64748b;">${escapeHtml(profil.footer)}</p>` : ''}
  `;
}

const inpCari = elById('cari-produk-kasir');
const btnClearCari = elById('btn-clear-cari-kasir');
inpCari?.addEventListener('input', function() {
  kataKunciKasir = this.value;
  btnClearCari?.classList.toggle('show', kataKunciKasir.trim().length > 0);
  renderDaftarProduk();
});
btnClearCari?.addEventListener('click', () => {
  if (!inpCari) return;
  inpCari.value = '';
  kataKunciKasir = '';
  btnClearCari.classList.remove('show');
  renderDaftarProduk();
});

document.addEventListener('click', function(e) {
  if (e.target.closest('#btn-nav-keranjang')) {
    e.preventDefault();
    elById('modal-keranjang')?.classList.add('show');
    dorongStateHistori();
    return;
  }
  if (e.target.closest('#btn-buka-scanner-kasir')) {
    e.preventDefault();
    if (typeof bukaScannerKasir === 'function') {
      bukaScannerKasir();
      dorongStateHistori();
    } else {
      alert('Scanner kamera belum aktif di halaman ini.');
    }
    return;
  }
  if (e.target.closest('#btn-buka-pilihan-kilat')) {
    e.preventDefault();
    const modalKilat = elById('modal-pilihan-kilat');
    if (!modalKilat) return alert('Modal pilihan kilat (#modal-pilihan-kilat) belum ada di HTML.');
    modalKilat.classList.add('show');
    dorongStateHistori();
    return;
  }

  const btnAddFirst = e.target.closest('[data-add-first]');
  if (btnAddFirst) return tambahKeKeranjangByIndeks(parseInt(btnAddFirst.dataset.addFirst, 10));

  const btnMin = e.target.closest('[data-counter-min]');
  if (btnMin) {
    const p = daftarProduk[parseInt(btnMin.dataset.counterMin, 10)];
    if (p) {
      const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode);
      if (kIdx > -1) ubahQty(kIdx, -1);
    }
    return;
  }

  const btnPlus = e.target.closest('[data-counter-plus]');
  if (btnPlus) return tambahKeKeranjangByIndeks(parseInt(btnPlus.dataset.counterPlus, 10));

  if (e.target.closest('#floating-quick-cart') || e.target.closest('#btn-quick-cart-buka')) {
    elById('modal-keranjang')?.classList.add('show');
    dorongStateHistori();
    return;
  }

  if (e.target.closest('#btn-bersihkan-keranjang')) {
    if (!keranjangBelanja.length) return;
    if (!confirm('Bersihkan semua item di keranjang?')) return;
    keranjangBelanja = [];
    perbaruiTampilanKeranjang();
    renderDaftarProduk();
    return;
  }

  const btnCartRemove = e.target.closest('[data-cart-remove]');
  if (btnCartRemove) {
    const idx = parseInt(btnCartRemove.dataset.cartRemove, 10);
    if (idx > -1) {
      keranjangBelanja.splice(idx, 1);
      perbaruiTampilanKeranjang();
      renderDaftarProduk();
    }
    return;
  }

  const btnCartMin = e.target.closest('[data-cart-min]');
  if (btnCartMin) return ubahQty(parseInt(btnCartMin.dataset.cartMin, 10), -1);

  const btnCartPlus = e.target.closest('[data-cart-plus]');
  if (btnCartPlus) return ubahQty(parseInt(btnCartPlus.dataset.cartPlus, 10), 1);

  const btnCash = e.target.closest('[data-cash]');
  if (btnCash) {
    const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0);
    const val = btnCash.dataset.cash;
    const inp = elById('input-uang-diterima');
    if (inp) {
      inp.value = val === 'PAS' ? totalHarga : parseInt(val, 10);
      hitungKembalianOtomatis();
    }
    return;
  }

  const chipWaktu = e.target.closest('[data-global-waktu]');
  if (chipWaktu) {
    waktuFilterAktif = chipWaktu.dataset.globalWaktu || 'HARI_INI';
    return perbaruiSemuaModulFilter();
  }

  const btnTerapkanTgl = e.target.closest('.btn-terapkan-tgl');
  if (btnTerapkanTgl) {
    const parent = btnTerapkanTgl.parentElement;
    const inpM = parent.querySelector('.input-tgl-mulai');
    const inpS = parent.querySelector('.input-tgl-selesai');
    if (inpM && inpS) {
      tanggalMulaiFilter = inpM.value;
      tanggalSelesaiFilter = inpS.value;
      perbaruiSemuaModulFilter();
      alert(`Rentang tanggal diterapkan: ${tanggalMulaiFilter} s/d ${tanggalSelesaiFilter}`);
    }
    return;
  }

  const chipMetode = e.target.closest('#filter-metode-riwayat [data-filter-metode]');
  if (chipMetode) {
    metodeRiwayatAktif = chipMetode.dataset.filterMetode || 'SEMUA';
    document.querySelectorAll('#filter-metode-riwayat .chip-kategori').forEach(c => c.classList.remove('active'));
    chipMetode.classList.add('active');
    return renderRiwayatTransaksi();
  }

  const btnHapusRow = e.target.closest('[data-hapus-riwayat]');
  if (btnHapusRow) {
    e.stopPropagation();
    const idx = parseInt(btnHapusRow.dataset.hapusRiwayat, 10);
    const rList = ambilRiwayat();
    const trx = rList[idx];
    if (!trx || !confirm(`Hapus transaksi "${trx.tanggal}"?`)) return;
    rList.splice(idx, 1);
    simpanRiwayat(rList);
    return refreshSemuaLaporan();
  }

  const saveHargaBtn = e.target.closest('[data-save-harga]');
  if (saveHargaBtn) {
    const itemIdx = parseInt(saveHargaBtn.dataset.saveHarga, 10);
    const inp = elById(`struk-harga-${itemIdx}`);
    const rList = ambilRiwayat();
    const trx = rList[aktifRiwayatIdx];
    if (!trx || !trx.items?.[itemIdx]) return;
    trx.items[itemIdx].harga = Math.max(0, parseInt(inp?.value, 10) || 0);
    hitungUlangTotalTransaksi(trx);
    rList[aktifRiwayatIdx] = trx;
    simpanRiwayat(rList);
    renderPreviewStruk();
    refreshSemuaLaporan();
    return alert('✔️ Harga produk di struk & laporan diperbarui.');
  }

  const cardRiwayat = e.target.closest('#daftar-riwayat-container .item-riwayat-card');
  if (cardRiwayat) {
    const idx = parseInt(cardRiwayat.dataset.index, 10);
    const trx = ambilRiwayat()[idx];
    if (!trx) return;
    aktifRiwayatIdx = idx;
    elById('aksi-riwayat-judul').innerText = `Rp ${formatRupiah(trx.totalHarga || 0)}`;
    elById('aksi-riwayat-sub').innerText = `${trx.tanggal || '-'} • ${trx.metodeBayar || 'TUNAI'}`;
    elById('modal-aksi-riwayat')?.classList.add('show');
    dorongStateHistori();
    return;
  }

  const btnUtang = e.target.closest('[data-aksi-utang="bayar"]');
  if (btnUtang) {
    const idx = parseInt(btnUtang.dataset.idx, 10);
    const uList = ambilUtang();
    const u = uList[idx];
    if (!u || u.lunas) return;
    const input = prompt(`Nominal pembayaran utang ${u.pelanggan} (Sisa Rp ${formatRupiah(u.sisa)}):`, String(u.sisa));
    if (input === null) return;
    const bayar = parseInt(input, 10);
    if (isNaN(bayar) || bayar <= 0) return alert('Nominal tidak valid.');
    const dibayar = Math.min(u.sisa, bayar);
    u.sisa -= dibayar;
    if (u.sisa <= 0) { u.sisa = 0; u.lunas = true; }
    simpanUtang(uList);

    const rList = ambilRiwayat();
    rList.unshift({
      tanggal: waktuSekarangLabel(),
      isoTanggal: new Date().toISOString(),
      metodeBayar: 'PELUNASAN_KREDIT',
      status: 'Lunas',
      items: [{ nama: `Pelunasan Utang - ${u.pelanggan}`, kode: u.id, harga: dibayar, beli: 0, qty: 1 }],
      totalItem: 1, totalHarga: dibayar, totalModal: 0
    });
    simpanRiwayat(rList);
    renderDaftarUtang();
    refreshSemuaLaporan();
    return alert(`✔️ Pembayaran Rp ${formatRupiah(dibayar)} tercatat.`);
  }

  const tabBtn = e.target.closest('#btn-katalog, #btn-kalkulator, #btn-digital');
  if (tabBtn) {
    const map = { 'btn-katalog': 'konten-katalog', 'btn-kalkulator': 'konten-kalkulator', 'btn-digital': 'konten-digital' };
    document.querySelectorAll('#halaman-kasir .tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('#halaman-kasir .content-section').forEach(k => k.classList.remove('active'));
    tabBtn.classList.add('active');
    elById(map[tabBtn.id])?.classList.add('active');
    return;
  }

  const navBtn = e.target.closest('.bottom-nav .nav-item[data-target]');
  if (navBtn) { e.preventDefault(); bukaHalaman(navBtn.dataset.target, navBtn); return; }

  if (e.target.closest('#btn-opsi-permanen')) { e.preventDefault(); return bukaFormKilat('permanen'); }
  if (e.target.closest('#btn-opsi-sementara')) { e.preventDefault(); return bukaFormKilat('sementara'); }
  if (e.target.closest('#btn-buka-tambah')) {
    editIndex = -1; elById('form-produk')?.reset();
    elById('judul-form-produk').innerText = 'Tambah Produk Baru';
    elById('btn-simpan-form').innerText = 'Simpan Produk';
    return bukaHalaman('halaman-tambah-produk');
  }
  if (e.target.closest('#btn-kembali-produk')) return bukaHalaman('halaman-produk');

  const closeBtn = e.target.closest(
    '#btn-tutup-keranjang, #btn-tutup-pilihan-kilat, #btn-tutup-form-kilat, #btn-tutup-modal-sukses, ' +
    '#btn-modal-tutup-saja, #btn-tutup-stiker, #btn-tutup-aksi-riwayat, #btn-tutup-preview-struk, ' +
    '#btn-tutup-detail-riwayat, #btn-tutup-edit-riwayat'
  );
  if (closeBtn) return closeBtn.closest('.modal-overlay')?.classList.remove('show');

  const chip = e.target.closest('.chip-kategori:not([data-filter-metode]):not([data-global-waktu])');
  if (chip) { kategoriAktifKasir = chip.dataset.kategori || 'Semua'; return renderDaftarProduk(); }

  const aksiEl = e.target.closest('[data-aksi]');
  if (!aksiEl) return;
  const aksi = aksiEl.dataset.aksi, idx = parseInt(aksiEl.dataset.index, 10);

  if (aksi === 'hapus' && confirm('Hapus produk?')) { daftarProduk.splice(idx, 1); simpanProdukDb(); renderDaftarProduk(); }
  else if (aksi === 'edit') {
    const p = daftarProduk[idx]; if (!p) return;
    editIndex = idx;
    elById('input-nama').value = p.nama; elById('input-kategori').value = p.kategori || 'Umum';
    elById('input-beli').value = p.beli; elById('input-jual').value = p.jual;
    elById('input-stok').value = p.stok; elById('input-barcode').value = p.kode;
    elById('judul-form-produk').innerText = 'Edit Produk'; elById('btn-simpan-form').innerText = 'Update Produk';
    bukaHalaman('halaman-tambah-produk');
  } else if (aksi === 'barcode') {
    const p = daftarProduk[idx]; if (!p) return;
    produkBarcodeAktif = p;
    elById('stiker-nama').innerText = p.nama;
    elById('stiker-harga').innerText = 'Rp ' + formatRupiah(p.jual);
    if (typeof JsBarcode === 'function') JsBarcode('#stiker-barcode', p.kode, { format: 'CODE128', width: 1.4, height: 38, displayValue: true });
    elById('modal-stiker')?.classList.add('show');
    dorongStateHistori();
  } else if (aksi === 'qty') ubahQty(idx, parseInt(aksiEl.dataset.delta, 10));
  else if (aksi === 'tambah-stok') {
    const t = parseInt(prompt('Jumlah stok masuk:', '10'), 10);
    if (!isNaN(t) && t > 0) { daftarProduk[idx].stok += t; simpanProdukDb(); renderManajemenStok(); renderDaftarProduk(); }
  }
});

document.addEventListener('input', function(e) {
  const inpPrice = e.target.closest('[data-cart-price]');
  if (!inpPrice) return;

  const idx = parseInt(inpPrice.dataset.cartPrice, 10);
  const item = keranjangBelanja[idx];
  if (!item) return;

  const hanyaAngka = inpPrice.value.replace(/\D/g, '');
  const hargaBaru = hanyaAngka === '' ? 0 : parseInt(hanyaAngka, 10);
  item.harga = hargaBaru;

  const row = inpPrice.closest('.item-keranjang-row');
  const subEl = row?.querySelector('.item-keranjang-subtotal b');
  if (subEl) subEl.textContent = 'Rp ' + formatRupiah(hargaBaru * (item.qty || 1));

  updateRingkasanKeranjangSaja();
});

document.addEventListener('blur', function(e) {
  const inpPrice = e.target.closest('[data-cart-price]');
  if (!inpPrice) return;

  const idx = parseInt(inpPrice.dataset.cartPrice, 10);
  const item = keranjangBelanja[idx];
  if (!item) return;

  const hanyaAngka = inpPrice.value.replace(/\D/g, '');
  const bersih = hanyaAngka === '' ? 0 : parseInt(hanyaAngka, 10);
  item.harga = bersih;
  inpPrice.value = String(bersih);

  updateRingkasanKeranjangSaja();
}, true);

document.addEventListener('focusin', function(e) {
  const inp = e.target.closest('[data-counter-input], [data-cart-qty-input]');
  if (inp) inp.select();
});

document.addEventListener('keydown', function(e) {
  const inp = e.target.closest('[data-counter-input], [data-cart-qty-input], [data-cart-price]');
  if (inp && e.key === 'Enter') inp.blur();
});

document.addEventListener('change', function(e) {
  if (e.target.closest('[data-cart-price]')) return;

  const inpCounter = e.target.closest('[data-counter-input]');
  if (inpCounter) {
    const idx = parseInt(inpCounter.dataset.counterInput, 10);
    const p = daftarProduk[idx];
    if (!p) return;
    let val = parseInt(inpCounter.value, 10);
    if (isNaN(val) || val <= 0) {
      const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode);
      if (kIdx > -1) keranjangBelanja.splice(kIdx, 1);
    } else {
      if (val > p.stok) { alert(`❌ Stok maksimal hanya ${p.stok}!`); val = p.stok; }
      const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode);
      if (kIdx > -1) keranjangBelanja[kIdx].qty = val;
      else keranjangBelanja.push({ nama: p.nama, kode: p.kode, harga: p.jual, beli: p.beli || 0, qty: val });
    }
    perbaruiTampilanKeranjang();
    renderDaftarProduk();
    return;
  }

  const inpQty = e.target.closest('[data-cart-qty-input]');
  if (inpQty) {
    const idx = parseInt(inpQty.dataset.cartQtyInput, 10);
    const item = keranjangBelanja[idx];
    if (!item) return;
    let val = parseInt(inpQty.value, 10);
    if (isNaN(val) || val <= 0) keranjangBelanja.splice(idx, 1);
    else {
      const db = daftarProduk.find(p => p.kode === item.kode);
      if (db && val > db.stok) { alert(`❌ Stok maksimal ${db.nama} hanya ${db.stok}!`); val = db.stok; }
      item.qty = val;
    }
    perbaruiTampilanKeranjang();
    renderDaftarProduk();
  }
});

elById('btn-aksi-print')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  prosesCetakStrukObj(trx);
});
elById('btn-aksi-tampil-struk')?.addEventListener('click', () => {
  elById('modal-aksi-riwayat')?.classList.remove('show');
  renderPreviewStruk();
  elById('modal-preview-struk')?.classList.add('show');
  dorongStateHistori();
});
elById('btn-aksi-detail')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  if (!trx) return;
  const laba = (trx.totalHarga || 0) - (trx.totalModal || 0);
  elById('isi-detail-riwayat').innerHTML = `
    <div class="detail-riwayat-row"><span>Tanggal</span><b>${escapeHtml(trx.tanggal || '-')}</b></div>
    <div class="detail-riwayat-row"><span>Metode Bayar</span><b>${escapeHtml(trx.metodeBayar || 'TUNAI')}</b></div>
    <div class="detail-riwayat-row"><span>Status</span><b>${escapeHtml(trx.status || 'Lunas')}</b></div>
    ${trx.pelanggan ? `<div class="detail-riwayat-row"><span>Pelanggan</span><b>${escapeHtml(trx.pelanggan)}</b></div>` : ''}
    ${trx.metodeBayar === 'KREDIT' ? `
      <div class="detail-riwayat-row"><span>DP</span><b>Rp ${formatRupiah(trx.dp || 0)}</b></div>
      <div class="detail-riwayat-row"><span>Sisa Utang</span><b style="color:#dc2626;">Rp ${formatRupiah(trx.sisaUtang || 0)}</b></div>` : ''}
    ${(trx.items || []).map(x => `<div class="detail-riwayat-row"><span>${escapeHtml(x.nama)} (${x.qty || 1}x @ Rp ${formatRupiah(x.harga || 0)})</span><b>Rp ${formatRupiah((x.harga || 0) * (x.qty || 1))}</b></div>`).join('')}
    <div class="detail-riwayat-row"><span>Modal</span><b>Rp ${formatRupiah(trx.totalModal || 0)}</b></div>
    <div class="detail-riwayat-row"><span>Estimasi Laba</span><b style="color:#16a34a;">Rp ${formatRupiah(laba)}</b></div>
    <div class="detail-riwayat-row"><span>Total</span><b style="color:#007bff;">Rp ${formatRupiah(trx.totalHarga || 0)}</b></div>
  `;
  elById('modal-detail-riwayat')?.classList.add('show');
  dorongStateHistori();
});
elById('btn-aksi-edit')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  if (!trx) return;
  elById('edit-trx-metode').value = trx.metodeBayar || 'TUNAI';
  elById('edit-trx-status').value = trx.status || 'Lunas';
  elById('edit-trx-pelanggan').value = trx.pelanggan || '';
  elById('edit-trx-dp').value = trx.dp ?? 0;
  elById('edit-trx-sisa').value = trx.sisaUtang ?? 0;
  elById('edit-trx-total').value = trx.totalHarga ?? 0;
  elById('modal-edit-riwayat')?.classList.add('show');
  dorongStateHistori();
});
elById('form-edit-riwayat')?.addEventListener('submit', e => {
  e.preventDefault();
  const rList = ambilRiwayat();
  const trx = rList[aktifRiwayatIdx];
  if (!trx) return;
  trx.metodeBayar = elById('edit-trx-metode').value;
  trx.status = elById('edit-trx-status').value;
  const plg = (elById('edit-trx-pelanggan').value || '').trim();
  if (plg) trx.pelanggan = plg; else delete trx.pelanggan;
  trx.dp = Math.max(0, parseInt(elById('edit-trx-dp').value, 10) || 0);
  trx.sisaUtang = Math.max(0, parseInt(elById('edit-trx-sisa').value, 10) || 0);
  trx.totalHarga = Math.max(0, parseInt(elById('edit-trx-total').value, 10) || 0);
  rList[aktifRiwayatIdx] = trx;
  simpanRiwayat(rList);
  elById('modal-edit-riwayat')?.classList.remove('show');
  refreshSemuaLaporan();
  alert('✔️ Transaksi diperbarui.');
});
elById('btn-aksi-share')?.addEventListener('click', () => {
  const trx = ambilRiwayat()[aktifRiwayatIdx];
  elById('modal-aksi-riwayat')?.classList.remove('show');
  prosesBagikanStrukShare(trx);
});
elById('btn-aksi-hapus')?.addEventListener('click', () => {
  const rList = ambilRiwayat();
  const trx = rList[aktifRiwayatIdx];
  if (!trx || !confirm(`Hapus transaksi "${trx.tanggal}"?`)) return;
  rList.splice(aktifRiwayatIdx, 1);
  simpanRiwayat(rList);
  aktifRiwayatIdx = -1;
  elById('modal-aksi-riwayat')?.classList.remove('show');
  refreshSemuaLaporan();
});

elById('btn-print-action')?.addEventListener('click', () => window.print());
elById('btn-modal-cetak-struk')?.addEventListener('click', () => prosesCetakStrukObj(transaksiTerakhir));
elById('btn-modal-bagikan-struk')?.addEventListener('click', () => bagikanStrukWAJpgDanTeks(transaksiTerakhir));
elById('btn-preview-cetak')?.addEventListener('click', () => prosesCetakStrukObj(ambilRiwayat()[aktifRiwayatIdx]));
elById('btn-preview-share')?.addEventListener('click', () => prosesBagikanStrukShare(ambilRiwayat()[aktifRiwayatIdx]));

elById('btn-share-action')?.addEventListener('click', () => {
  if (!produkBarcodeAktif) return;
  const p = produkBarcodeAktif;
  const csvContent = "data:text/csv;charset=utf-8,Nama,SKU,Harga\n" + `"${p.nama}","${p.kode}","${p.jual}"`;
  const a = document.createElement("a");
  a.setAttribute("href", encodeURI(csvContent));
  a.setAttribute("download", `barcode-${p.nama.replace(/\s+/g, '_')}.csv`);
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
});

/* --- [BACKUP] --- */
function muatProfilToko() {
  const p = JSON.parse(localStorage.getItem('profilToko')) || {
    nama: 'MINI STORE', alamat: 'Jl. Raya Perdagangan No. 88', footer: 'Terima Kasih Atas Kunjungan Anda!'
  };
  if (elById('set-nama-toko')) elById('set-nama-toko').value = p.nama;
  if (elById('set-alamat-toko')) elById('set-alamat-toko').value = p.alamat;
  if (elById('set-footer-struk')) elById('set-footer-struk').value = p.footer;
  const h = document.querySelector('.nama-toko h2');
  if (h) h.innerText = p.nama;
}

elById('form-pengaturan-toko')?.addEventListener('submit', e => {
  e.preventDefault();
  localStorage.setItem('profilToko', JSON.stringify({
    nama: elById('set-nama-toko').value,
    alamat: elById('set-alamat-toko').value,
    footer: elById('set-footer-struk').value
  }));
  muatProfilToko();
  alert('✔️ Profil toko tersimpan!');
});

elById('btn-backup-json')?.addEventListener('click', () => {
  const payload = {
    app: 'MINI_STORE_POS',
    waktuBackup: new Date().toISOString(),
    dataProduk: daftarProduk,
    dataRiwayat: ambilRiwayat(),
    dataUtang: ambilUtang(),
    profilToko: JSON.parse(localStorage.getItem('profilToko')) || null
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup-mini-store-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
});

const inpRestore = elById('input-restore-json');
elById('btn-restore-json')?.addEventListener('click', () => { if (inpRestore) { inpRestore.value = ''; inpRestore.click(); } });
inpRestore?.addEventListener('change', function() {
  const f = this.files && this.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    try {
      const d = JSON.parse(ev.target.result);
      if (!Array.isArray(d.dataProduk) && !Array.isArray(d.dataRiwayat) && !Array.isArray(d.dataUtang)) {
        return alert('❌ Format JSON tidak sesuai.');
      }
      if (!confirm('Pulihkan data dari file JSON? Data saat ini akan diganti.')) return;
      if (Array.isArray(d.dataProduk)) localStorage.setItem('dataProduk', JSON.stringify(d.dataProduk));
      if (Array.isArray(d.dataRiwayat)) localStorage.setItem('dataRiwayat', JSON.stringify(d.dataRiwayat));
      if (Array.isArray(d.dataUtang)) localStorage.setItem('dataUtang', JSON.stringify(d.dataUtang));
      if (d.profilToko) localStorage.setItem('profilToko', JSON.stringify(d.profilToko));
      alert('✔️ Data berhasil dipulihkan!'); location.reload();
    } catch (_) { alert('❌ File JSON rusak.'); }
  };
  r.readAsText(f);
});

elById('btn-reset-pabrik')?.addEventListener('click', () => {
  if (confirm('HAPUS SEMUA DATA?') && prompt('Ketik "HAPUS":') === 'HAPUS') {
    localStorage.clear();
    location.reload();
  }
});

/* --- [BOOT] --- */
muatProfilToko();
renderDaftarProduk();
perbaruiTampilanKeranjang();
pastikanElemenFilterTanggal('dasbor-section-filter');
renderDasbor();
renderDaftarUtang();
sinkronFormKredit();
sinkronDigital();
initNavigasiHistory();
