/* ============================================================================
   MINI STORE POS (CSOSDP) — SCRIPT.JS LENGKAP
============================================================================ */

/* --- [BLOK: DB] --- */
function formatRupiah(angka) { const n = parseInt(angka, 10); return isNaN(n) ? '0' : n.toLocaleString('id-ID'); }
function elById(id) { return document.getElementById(id); }
function escapeHtml(str) { return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function bacaAngka(el) { const raw = String(el?.value ?? '').replace(/[^\d-]/g, ''); const n = parseInt(raw, 10); return Number.isNaN(n) ? 0 : n; }

let daftarProduk = JSON.parse(localStorage.getItem('dataProduk')) || [];
daftarProduk = daftarProduk.map(p => ({ ...p, stok: p.stok !== undefined ? p.stok : 10 }));
localStorage.setItem('dataProduk', JSON.stringify(daftarProduk));

let keranjangBelanja = [], transaksiTerakhir = null, editIndex = -1, produkBarcodeAktif = null, modeTambahKilat = 'permanen', modeKonfirmasiBayar = false;
let kataKunciKasir = '', kategoriAktifKasir = 'Semua', metodeRiwayatAktif = 'SEMUA';
let waktuFilterAktif = 'HARI_INI', tanggalMulaiFilter = new Date().toISOString().split('T')[0], tanggalSelesaiFilter = new Date().toISOString().split('T')[0];

function simpanProdukDb() { localStorage.setItem('dataProduk', JSON.stringify(daftarProduk)); }
function ambilRiwayat() { return JSON.parse(localStorage.getItem('dataRiwayat')) || []; }
function simpanRiwayat(list) { localStorage.setItem('dataRiwayat', JSON.stringify(list)); }
function ambilUtang() { return JSON.parse(localStorage.getItem('dataUtang')) || []; }
function simpanUtang(list) { localStorage.setItem('dataUtang', JSON.stringify(list)); }
function waktuSekarangLabel() { return new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }); }

/* --- [BLOK: NAV] --- */
let sedangSinkronHistori = false;
function ambilStateNavigasiSekarang() { const aktif = document.querySelector('.halaman.active'), modalAktif = document.querySelector('.modal-overlay.show'), sidebarTerbuka = Boolean(elById('sidebar-toggle')?.checked); return { pos: 'app', halaman: aktif ? aktif.id : 'halaman-kasir', modalId: modalAktif ? modalAktif.id : null, sidebar: sidebarTerbuka }; }
function dorongStateHistori() { if (sedangSinkronHistori) return; try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {} }
function tutupModalTeratas() { const modals = Array.from(document.querySelectorAll('.modal-overlay.show')), topModal = modals[modals.length - 1]; if (!topModal) return false; topModal.classList.remove('show'); return true; }

function bukaHalaman(targetId, navDipilih = null, skipPush = false) {
  tutupSemuaDropdownFilter();
  document.querySelectorAll('.halaman').forEach(h => h.classList.remove('active'));
  document.querySelectorAll('.bottom-nav .nav-item').forEach(n => n.classList.remove('active'));
  const targetEl = elById(targetId); if (targetEl) targetEl.classList.add('active');
  if (navDipilih) navDipilih.classList.add('active'); else document.querySelector(`.bottom-nav .nav-item[data-target="${targetId}"]`)?.classList.add('active');
  updateVisibilitasFloatingCart();
  if (targetId === 'halaman-riwayat') { pastikanElemenFilterTanggal('filter-waktu-riwayat'); renderRiwayatTransaksi(); }
  else if (targetId === 'halaman-dasbor') { pastikanElemenFilterTanggal('dasbor-section-filter'); renderDasbor(); renderDaftarUtang(); }
  else if (targetId === 'halaman-utang') renderDaftarUtang();
  else if (targetId === 'halaman-laba-rugi') { pastikanElemenFilterTanggal('lr-section-filter'); hitungLaporanLabaRugi(); }
  else if (targetId === 'halaman-laporan-penjualan') { pastikanElemenFilterTanggal('laporan-section-filter'); renderLaporanPenjualan(); }
  else if (targetId === 'halaman-produk' || targetId === 'halaman-kasir') renderDaftarProduk();
  if (!skipPush) dorongStateHistori();
}

function initNavigasiHistory() {
  const awal = ambilStateNavigasiSekarang();
  try { history.replaceState({ ...awal, guardRoot: true }, '', '#app'); history.pushState(awal, '', '#app'); } catch (_) {}
  elById('sidebar-toggle')?.addEventListener('change', dorongStateHistori);
  window.addEventListener('popstate', (event) => {
    sedangSinkronHistori = true; tutupSemuaDropdownFilter();
    const toggle = elById('sidebar-toggle');
    if (toggle?.checked) { toggle.checked = false; try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {} sedangSinkronHistori = false; return; }
    if (tutupModalTeratas()) { try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {} sedangSinkronHistori = false; return; }
    const halAktif = document.querySelector('.halaman.active')?.id;
    if (halAktif && halAktif !== 'halaman-kasir') { bukaHalaman('halaman-kasir', null, true); try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {} sedangSinkronHistori = false; return; }
    if (!event.state?.allowExit) { try { history.pushState(ambilStateNavigasiSekarang(), '', '#app'); } catch (_) {} }
    sedangSinkronHistori = false;
  });
}

window.bukaMenuSidebar = function(targetId) {
  const toggle = elById('sidebar-toggle'); if (toggle) toggle.checked = false;
  bukaHalaman(targetId);
  if (targetId === 'halaman-laba-rugi') hitungLaporanLabaRugi();
  else if (targetId === 'halaman-stok-masuk') renderManajemenStok();
  else if (targetId === 'halaman-laporan-penjualan') renderLaporanPenjualan();
  else if (targetId === 'halaman-utang') renderDaftarUtang();
};

/* --- [BLOK: FILTER-DROPDOWN] --- */
const OPSI_WAKTU_FILTER = [{ id: 'HARI_INI', label: 'Hari Ini' }, { id: 'KEMARIN', label: 'Kemarin' }, { id: 'MINGGU_INI', label: 'Minggu Ini' }, { id: 'BULAN_INI', label: 'Bulan Ini' }, { id: 'PILIH_TANGGAL', label: 'Pilih Tanggal' }, { id: 'SEMUA_WAKTU', label: 'Semua Waktu' }];
const OPSI_METODE_FILTER = [{ id: 'SEMUA', label: 'Semua' }, { id: 'TUNAI', label: 'Tunai' }, { id: 'QRIS', label: 'QRIS' }, { id: 'TRANSFER', label: 'Transfer' }, { id: 'KREDIT', label: 'Kredit' }, { id: 'DIGITAL', label: 'Digital' }, { id: 'PELUNASAN_KREDIT', label: 'Pelunasan' }];
function labelWaktuAktif() { return OPSI_WAKTU_FILTER.find(m => m.id === waktuFilterAktif)?.label || 'Hari Ini'; }
function labelMetodeAktif() { return OPSI_METODE_FILTER.find(m => m.id === metodeRiwayatAktif)?.label || 'Semua'; }
function tutupSemuaDropdownFilter() { document.querySelectorAll('.filter-dd-menu.open').forEach(menu => menu.classList.remove('open')); }

function pastikanBarFilterContainer(containerId) {
  const target = elById(containerId); if (!target) return null;
  let bar = target.querySelector('.filter-bar-compact'); if (!bar) { bar = document.createElement('div'); bar.className = 'filter-bar-compact'; target.prepend(bar); }
  let wrapWaktu = bar.querySelector('.filter-dd-waktu');
  if (!wrapWaktu) { wrapWaktu = document.createElement('div'); wrapWaktu.className = 'filter-dd filter-dd-waktu'; wrapWaktu.innerHTML = `<button type="button" class="filter-dd-btn active" data-dd-toggle="waktu"><span class="dd-label-waktu">${labelWaktuAktif()}</span><i class="fa-solid fa-chevron-down"></i></button><div class="filter-dd-menu" data-dd-menu="waktu"></div>`; bar.appendChild(wrapWaktu); }
  else wrapWaktu.querySelector('.dd-label-waktu').textContent = labelWaktuAktif();
  wrapWaktu.querySelector('[data-dd-menu="waktu"]').innerHTML = OPSI_WAKTU_FILTER.map(m => `<button type="button" class="filter-dd-item ${m.id === waktuFilterAktif ? 'active' : ''}" data-global-waktu="${m.id}"><span>${m.label}</span>${m.id === waktuFilterAktif ? '<i class="fa-solid fa-check"></i>' : ''}</button>`).join('');
  let rangeBox = target.querySelector('.date-picker-range-box');
  if (!rangeBox) { rangeBox = document.createElement('div'); rangeBox.className = 'date-picker-range-box'; rangeBox.innerHTML = `<input type="date" class="input-tgl-mulai" value="${tanggalMulaiFilter}"><input type="date" class="input-tgl-selesai" value="${tanggalSelesaiFilter}"><button type="button" class="btn-primary-sm btn-terapkan-tgl">Terapkan</button>`; bar.after(rangeBox); }
  rangeBox.classList.toggle('show', waktuFilterAktif === 'PILIH_TANGGAL');
  return bar;
}
function pastikanFilterPembayaranRiwayat() {
  const bar = pastikanBarFilterContainer('filter-waktu-riwayat'); if (!bar) return;
  let wrapMetode = bar.querySelector('.filter-dd-metode');
  if (!wrapMetode) { wrapMetode = document.createElement('div'); wrapMetode.className = 'filter-dd filter-dd-metode'; wrapMetode.innerHTML = `<button type="button" class="filter-dd-btn" data-dd-toggle="metode"><span class="dd-label-metode">${labelMetodeAktif()}</span><i class="fa-solid fa-chevron-down"></i></button><div class="filter-dd-menu" data-dd-menu="metode"></div>`; bar.appendChild(wrapMetode); }
  else wrapMetode.querySelector('.dd-label-metode').textContent = labelMetodeAktif();
  wrapMetode.querySelector('[data-dd-toggle="metode"]').classList.toggle('active', metodeRiwayatAktif !== 'SEMUA');
  wrapMetode.querySelector('[data-dd-menu="metode"]').innerHTML = OPSI_METODE_FILTER.map(m => `<button type="button" class="filter-dd-item ${m.id === metodeRiwayatAktif ? 'active' : ''}" data-select-metode="${m.id}"><span>${m.label}</span>${m.id === metodeRiwayatAktif ? '<i class="fa-solid fa-check"></i>' : ''}</button>`).join('');
}
function pastikanElemenFilterTanggal(containerId) { pastikanBarFilterContainer(containerId); if (containerId === 'filter-waktu-riwayat') pastikanFilterPembayaranRiwayat(); }
function perbaruiSemuaModulFilter() { ['dasbor-section-filter', 'filter-waktu-riwayat', 'lr-section-filter', 'laporan-section-filter'].forEach(pastikanElemenFilterTanggal); renderDasbor(); renderRiwayatTransaksi(); renderLaporanPenjualan(); hitungLaporanLabaRugi(); }

/* --- [BLOK: KATALOG] --- */
function renderFilterKategoriKasir() {
  const wadah = elById('filter-kategori-kasir'); if (!wadah) return;
  const setKat = new Set(['Semua']); daftarProduk.forEach(p => setKat.add((p.kategori || 'Umum').trim()));
  if (!setKat.has(kategoriAktifKasir)) kategoriAktifKasir = 'Semua';
  wadah.innerHTML = Array.from(setKat).map(kat => `<button type="button" class="chip-kategori ${kat === kategoriAktifKasir ? 'active' : ''}" data-kategori="${escapeHtml(kat)}">${escapeHtml(kat)}</button>`).join('');
}
function renderDaftarProduk() {
  const wadahList = elById('daftar-produk-container'), wadahKatalog = elById('grid-katalog-kasir');
  renderFilterKategoriKasir();
  if (!daftarProduk.length) { if (wadahList) wadahList.innerHTML = '<p style="text-align:center; color:#888;">Inventaris kosong.</p>'; if (wadahKatalog) wadahKatalog.innerHTML = '<p style="text-align:center; color:#888; padding:20px 0;">Katalog Kosong</p>'; return; }
  let htmlList = '', htmlKatalog = ''; const q = kataKunciKasir.trim().toLowerCase();
  daftarProduk.forEach((p, i) => {
    const kat = (p.kategori || 'Umum').trim();
    if (wadahList) htmlList += `<div class="item-produk-list"><div><span class="badge-kategori">${escapeHtml(kat)}</span><h4 style="margin:4px 0;">${escapeHtml(p.nama)}</h4><p style="margin:0; font-size:0.85rem;">SKU: ${escapeHtml(p.kode)} | Stok: <b>${p.stok}</b></p><p style="margin:4px 0 0; color:#16a34a; font-weight:700;">Rp ${formatRupiah(p.jual)}</p></div><div class="grup-tombol-aksi"><button type="button" class="btn-secondary-sm" data-aksi="barcode" data-index="${i}"><i class="fa-solid fa-print"></i></button><button type="button" class="btn-primary-sm" data-aksi="edit" data-index="${i}"><i class="fa-solid fa-pen"></i></button><button type="button" class="btn-danger-sm" data-aksi="hapus" data-index="${i}"><i class="fa-solid fa-trash"></i></button></div></div>`;
    if (wadahKatalog && (kategoriAktifKasir === 'Semua' || kat === kategoriAktifKasir) && (!q || String(p.nama).toLowerCase().includes(q) || String(p.kode).toLowerCase().includes(q))) {
      const qty = keranjangBelanja.find(x => x.kode === p.kode)?.qty || 0;
      htmlKatalog += `<div class="product-list-item ${qty > 0 ? 'selected' : ''}" data-index="${i}"><div class="product-item-info"><span class="badge-kategori-mini">${escapeHtml(kat)}</span><span class="badge-sku-mini">${escapeHtml(p.kode)}</span><h4 class="product-item-title">${escapeHtml(p.nama)}</h4><div><span class="product-item-price">Rp ${formatRupiah(p.jual)}</span><span class="product-item-stock">• Stok: ${p.stok}</span></div></div><div>${qty > 0 ? `<div class="list-direct-counter"><button type="button" class="list-counter-btn" data-counter-min="${i}"><i class="fa-solid fa-minus"></i></button><input type="number" class="list-counter-input" data-counter-input="${i}" value="${qty}" min="0" max="${p.stok}"><button type="button" class="list-counter-btn" data-counter-plus="${i}"><i class="fa-solid fa-plus"></i></button></div>` : `<button type="button" class="btn-add-list" data-add-first="${i}"><i class="fa-solid fa-plus"></i> Tambah</button>`}</div></div>`;
    }
  });
  if (wadahList) wadahList.innerHTML = htmlList;
  if (wadahKatalog) wadahKatalog.innerHTML = htmlKatalog || '<p style="text-align:center; color:#888; padding:20px 0;">Produk tidak ditemukan.</p>';
}
elById('form-produk')?.addEventListener('submit', e => {
  e.preventDefault();
  const data = { nama: elById('input-nama').value.trim(), kategori: elById('input-kategori').value.trim() || 'Umum', beli: parseInt(elById('input-beli').value, 10) || 0, jual: parseInt(elById('input-jual').value, 10) || 0, stok: parseInt(elById('input-stok').value, 10) || 0, kode: elById('input-barcode').value.trim() };
  if (editIndex > -1) daftarProduk[editIndex] = data; else daftarProduk.push(data);
  simpanProdukDb(); bukaHalaman('halaman-produk'); renderDaftarProduk();
});
elById('btn-buat-barcode')?.addEventListener('click', () => { elById('input-barcode').value = 'SKU-' + Math.floor(1000000000 + Math.random() * 9000000000); });

function bukaFormKilat(mode) {
  modeTambahKilat = mode === 'sementara' ? 'sementara' : 'permanen';
  elById('modal-pilihan-kilat')?.classList.remove('show');
  const modalForm = elById('modal-form-kilat'), form = elById('form-kilat-input'); if (!modalForm || !form) return;
  form.reset();
  if (elById('judul-modal-kilat')) elById('judul-modal-kilat').innerText = modeTambahKilat === 'permanen' ? 'Tambah Kilat (Simpan Katalog)' : 'Tambah Kilat (Sementara ke Keranjang)';
  if (elById('grup-kilat-stok')) elById('grup-kilat-stok').style.display = modeTambahKilat === 'permanen' ? 'block' : 'none';
  if (elById('kilat-beli')) elById('kilat-beli').value = '0';
  if (elById('kilat-stok')) elById('kilat-stok').value = '10';
  modalForm.classList.add('show'); dorongStateHistori();
}
elById('form-kilat-input')?.addEventListener('submit', function(e) {
  e.preventDefault();
  const nama = (elById('kilat-nama')?.value || '').trim(), beli = Math.max(0, parseInt(elById('kilat-beli')?.value, 10) || 0), jual = Math.max(0, parseInt(elById('kilat-jual')?.value, 10) || 0), stok = Math.max(1, parseInt(elById('kilat-stok')?.value, 10) || 10);
  if (!nama || jual <= 0) return alert('Lengkapi nama produk dan harga jual.');
  if (modeTambahKilat === 'permanen') {
    const skuFinal = 'SKU-' + Math.floor(1000000000 + Math.random() * 9000000000);
    daftarProduk.unshift({ nama, kategori: 'Umum', beli, jual, stok, kode: skuFinal }); simpanProdukDb(); renderDaftarProduk();
    keranjangBelanja.push({ nama, kode: skuFinal, harga: jual, beli, qty: 1 });
  } else keranjangBelanja.push({ nama, kode: 'TMP-' + Date.now(), harga: jual, beli, qty: 1 });
  perbaruiTampilanKeranjang(); elById('modal-form-kilat')?.classList.remove('show');
});

/* --- [BLOK: KERANJANG] --- */
function resetPanelPembayaran() { modeKonfirmasiBayar = false; const panel = elById('panel-pembayaran-tunai'); if (panel) panel.style.display = 'none'; }
function tambahKeKeranjangByIndeks(idx) {
  const p = daftarProduk[idx]; if (!p) return; if (p.stok <= 0) return alert('Stok barang ini sudah habis.');
  const ada = keranjangBelanja.find(x => x.kode === p.kode);
  if (ada) { if (ada.qty + 1 > p.stok) return alert('Stok maksimal di keranjang tercapai.'); ada.qty += 1; }
  else keranjangBelanja.push({ nama: p.nama, kode: p.kode, harga: p.jual, beli: p.beli || 0, qty: 1 });
  perbaruiTampilanKeranjang(); renderDaftarProduk();
}
function ubahQty(idx, delta) {
  const item = keranjangBelanja[idx]; if (!item) return; const db = daftarProduk.find(p => p.kode === item.kode);
  if (delta > 0 && db && item.qty + 1 > db.stok) return alert('Stok maksimum tercapai.');
  item.qty += delta; if (item.qty <= 0) keranjangBelanja.splice(idx, 1);
  perbaruiTampilanKeranjang(); renderDaftarProduk();
}
function updateVisibilitasFloatingCart() {
  const cartBar = elById('floating-quick-cart'), halKasir = elById('halaman-kasir'); if (!cartBar) return;
  const totalItem = keranjangBelanja.reduce((s, x) => s + (x.qty || 0), 0), aktif = halKasir?.classList.contains('active');
  cartBar.classList.toggle('show', Boolean(totalItem > 0 && aktif)); halKasir?.classList.toggle('has-quick-cart', Boolean(totalItem > 0 && aktif));
}
function updateRingkasanKeranjangSaja() {
  const totalItem = keranjangBelanja.reduce((s, x) => s + (x.qty || 1), 0), totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0);
  if (elById('quick-cart-count')) elById('quick-cart-count').innerText = totalItem;
  if (elById('nav-cart-count')) elById('nav-cart-count').innerText = totalItem;
  if (elById('quick-cart-total-rp')) elById('quick-cart-total-rp').innerText = 'Rp ' + formatRupiah(totalHarga);
  if (elById('total-harga-keranjang')) elById('total-harga-keranjang').innerText = 'Rp ' + formatRupiah(totalHarga);
  hitungKembalianOtomatis();
}
function perbaruiTampilanKeranjang() {
  const wadahIsi = elById('isi-keranjang');
  const html = keranjangBelanja.map((item, i) => {
    const qty = item.qty || 1, harga = item.harga || 0;
    return `<div class="item-keranjang-row" data-cart-index="${i}"><div class="item-keranjang-top"><h4 class="item-keranjang-title">${escapeHtml(item.nama)}</h4><div class="item-keranjang-aksi-bar"><div class="cart-price-input-wrapper"><span>Rp</span><input type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" class="cart-price-input" data-cart-price="${i}" value="${harga}"></div><div class="cart-counter-group"><button type="button" class="btn-cart-qty" data-cart-min="${i}"><i class="fa-solid fa-minus"></i></button><input type="number" class="input-cart-qty" data-cart-qty-input="${i}" value="${qty}" min="0" inputmode="numeric"><button type="button" class="btn-cart-qty" data-cart-plus="${i}"><i class="fa-solid fa-plus"></i></button><button type="button" class="btn-cart-remove-end" data-cart-remove="${i}"><i class="fa-regular fa-trash-can"></i></button></div></div></div><div class="item-keranjang-sub-row"><span class="item-keranjang-subtotal">Sub: <b>Rp ${formatRupiah(qty * harga)}</b></span></div></div>`;
  }).join('');
  if (wadahIsi) wadahIsi.innerHTML = html || '<p style="text-align:center; color:#888; padding:20px 0;">Keranjang kosong.</p>';
  if (!keranjangBelanja.length) resetPanelPembayaran();
  updateRingkasanKeranjangSaja(); updateVisibilitasFloatingCart();
}
function hitungKembalianOtomatis() {
  const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0), mBayar = elById('select-metode-bayar')?.value || 'TUNAI', inpUang = elById('input-uang-diterima'), teksKembalian = elById('teks-kembalian');
  if (mBayar !== 'TUNAI' || !teksKembalian) return;
  const rawVal = String(inpUang?.value ?? '').trim(), uangDiterima = parseInt(rawVal, 10) || 0, selisih = uangDiterima - totalHarga;
  if (totalHarga === 0 || rawVal === '') { teksKembalian.innerText = 'Rp 0'; teksKembalian.style.color = '#166534'; }
  else if (selisih < 0) { teksKembalian.innerText = 'Kurang Rp ' + formatRupiah(Math.abs(selisih)); teksKembalian.style.color = '#dc2626'; }
  else { teksKembalian.innerText = 'Rp ' + formatRupiah(selisih); teksKembalian.style.color = '#166534'; }
}
elById('input-uang-diterima')?.addEventListener('input', hitungKembalianOtomatis);

const selMetode = elById('select-metode-bayar'), grupKredit = elById('grup-pelanggan-kredit'), inpNamaKredit = elById('input-nama-pelanggan-kredit'), inpDpKredit = elById('input-dp-kredit');
function sinkronFormKredit() { if (grupKredit && selMetode) grupKredit.style.display = selMetode.value === 'KREDIT' ? 'block' : 'none'; }
selMetode?.addEventListener('change', () => { sinkronFormKredit(); resetPanelPembayaran(); });

elById('btn-tambah-dadakan')?.addEventListener('click', () => {
  const nama = elById('dadakan-nama').value.trim(), modal = parseInt(elById('dadakan-modal').value, 10) || 0, jual = parseInt(elById('dadakan-jual').value, 10) || 0;
  if (!nama || jual <= 0) return alert('Lengkapi Nama dan Harga Jual produk dadakan.');
  keranjangBelanja.push({ nama, kode: 'DADAKAN-' + Date.now(), harga: jual, beli: modal, qty: 1 });
  elById('dadakan-nama').value = ''; elById('dadakan-modal').value = ''; elById('dadakan-jual').value = '';
  perbaruiTampilanKeranjang();
});

elById('btn-bayar-sekarang')?.addEventListener('click', () => {
  if (!keranjangBelanja.length) return alert('Keranjang kosong.');
  const metode = selMetode?.value || 'TUNAI';
  if (metode === 'TUNAI' && !modeKonfirmasiBayar) { modeKonfirmasiBayar = true; const panel = elById('panel-pembayaran-tunai'); if (panel) panel.style.display = 'block'; hitungKembalianOtomatis(); elById('input-uang-diterima')?.focus(); return; }
  let namaPelanggan = '', dp = 0, sisaUtang = 0;
  if (metode === 'KREDIT') { namaPelanggan = (inpNamaKredit?.value || '').trim(); if (!namaPelanggan) return alert('Isi nama pelanggan untuk transaksi Kredit / Utang.'); }
  for (const item of keranjangBelanja) { if (/^(TMP-|MANUAL-|DADAKAN-)/.test(String(item.kode))) continue; const db = daftarProduk.find(p => p.kode === item.kode); if (!db || db.stok < item.qty) return alert(`Stok "${item.nama}" tidak cukup.`); }
  const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0), totalModal = keranjangBelanja.reduce((s, x) => s + (x.beli || 0) * (x.qty || 1), 0), totalItem = keranjangBelanja.reduce((s, x) => s + (x.qty || 1), 0);
  const uangDiterimaRaw = parseInt(elById('input-uang-diterima')?.value, 10), uangDiterima = (!isNaN(uangDiterimaRaw) && uangDiterimaRaw > 0) ? uangDiterimaRaw : totalHarga;
  keranjangBelanja.forEach(item => { const db = daftarProduk.find(p => p.kode === item.kode); if (db) db.stok = Math.max(0, db.stok - item.qty); });
  simpanProdukDb(); renderDaftarProduk();
  const tanggal = waktuSekarangLabel(), isoTanggal = new Date().toISOString(), rList = ambilRiwayat(), noStruk = `No.0-${String((rList.length || 0) + 1).padStart(3, '0')}`, refKode = String(Date.now());
  if (metode === 'KREDIT') { dp = Math.max(0, Math.min(totalHarga, parseInt(inpDpKredit?.value, 10) || 0)); sisaUtang = totalHarga - dp; if (sisaUtang > 0) { const uList = ambilUtang(); uList.unshift({ id: 'UTG-' + Date.now(), tanggal, isoTanggal, pelanggan: namaPelanggan, totalHarga, dp, sisa: sisaUtang, lunas: false, ringkasan: keranjangBelanja.map(x => `${x.nama} (${x.qty}x)`).join(', ') }); simpanUtang(uList); } }
  transaksiTerakhir = { tanggal, isoTanggal, noStruk, refKode, metodeBayar: metode, pelanggan: namaPelanggan || undefined, dp: metode === 'KREDIT' ? dp : totalHarga, uangDiterima: metode === 'TUNAI' ? uangDiterima : totalHarga, sisaUtang: metode === 'KREDIT' ? sisaUtang : 0, status: metode === 'KREDIT' && sisaUtang > 0 ? 'Belum Lunas' : 'Lunas', items: [...keranjangBelanja], totalItem, totalHarga, totalModal };
  rList.unshift(transaksiTerakhir); simpanRiwayat(rList);
  keranjangBelanja = []; if (inpNamaKredit) inpNamaKredit.value = ''; if (inpDpKredit) inpDpKredit.value = '0'; if (selMetode) selMetode.value = 'TUNAI'; if (elById('input-uang-diterima')) elById('input-uang-diterima').value = '';
  sinkronFormKredit(); resetPanelPembayaran(); perbaruiTampilanKeranjang(); elById('modal-keranjang')?.classList.remove('show'); renderDasbor(); renderDaftarUtang();
  elById('teks-sukses-total').innerText = metode === 'KREDIT' ? `Kredit (${namaPelanggan}) | Sisa: Rp ${formatRupiah(sisaUtang)}` : `Total (${metode}): Rp ${formatRupiah(totalHarga)}`;
  renderPreviewStrukSukses(transaksiTerakhir); elById('modal-sukses')?.classList.add('show'); dorongStateHistori();
});

/* --- [BLOK: KALKULATOR] --- */
let angkaSekarang = '0', angkaSebelumnya = '', operatorAktif = null, tungguAngkaBaru = false;
window.tekanKalkulator = function(btn) {
  const layar = document.querySelector('.angka-total'), label = document.querySelector('.label-total'); if (!layar || !label) return;
  if (!isNaN(btn) && btn !== '') { angkaSekarang = (angkaSekarang === '0' || tungguAngkaBaru) ? btn : angkaSekarang + btn; tungguAngkaBaru = false; }
  else if (btn === 'AC') { angkaSekarang = '0'; angkaSebelumnya = ''; operatorAktif = null; label.innerText = 'Hitung Manual (Rp)'; }
  else if (btn === 'BACK') angkaSekarang = angkaSekarang.length === 1 ? '0' : angkaSekarang.slice(0, -1);
  else if (btn === '.') { if (!angkaSekarang.includes('.')) angkaSekarang += '.'; }
  else if (btn === '%') angkaSekarang = (parseFloat(angkaSekarang) / 100).toString();
  else if (['+', '−', '-', '×', '*', '÷', '/'].includes(btn)) { angkaSebelumnya = angkaSekarang; operatorAktif = btn; tungguAngkaBaru = true; label.innerText = formatRupiah(angkaSebelumnya) + ' ' + btn; }
  else if (btn === '=' && operatorAktif) { const a = parseFloat(angkaSebelumnya), b = parseFloat(angkaSekarang); if (operatorAktif === '+') angkaSekarang = String(a + b); else if (operatorAktif === '−' || operatorAktif === '-') angkaSekarang = String(a - b); else if (operatorAktif === '×' || operatorAktif === '*') angkaSekarang = String(a * b); else if (operatorAktif === '÷' || operatorAktif === '/') angkaSekarang = String(b === 0 ? 0 : a / b); operatorAktif = null; tungguAngkaBaru = true; label.innerText = 'Hitung Manual (Rp)'; }
  layar.innerText = formatRupiah(angkaSekarang);
};
elById('btn-tambah-manual-keranjang')?.addEventListener('click', () => {
  const nama = elById('input-nama-manual').value.trim(), harga = parseFloat(angkaSekarang), modal = Math.max(0, parseInt(elById('input-modal-manual')?.value, 10) || 0);
  if (!nama || isNaN(harga) || harga <= 0) return alert('Isi nama dan harga manual.');
  keranjangBelanja.push({ nama, kode: 'MANUAL-' + Date.now(), harga, beli: modal, qty: 1 });
  perbaruiTampilanKeranjang(); elById('input-nama-manual').value = ''; if (elById('input-modal-manual')) elById('input-modal-manual').value = ''; tekanKalkulator('AC');
});

/* --- [BLOK: DIGITAL] --- */
const selJenis = elById('digital-jenis'), inpTujuan = elById('digital-tujuan'), inpNominal = elById('digital-nominal'), selStatus = elById('digital-status'), inpModal = elById('digital-modal'), inpBayar = elById('digital-bayar'), inpCatatan = elById('digital-catatan');
function deteksiOperator(no) { const b = String(no || '').replace(/\D/g, ''); if (!b) return 'Deteksi otomatis aktif jika nomor HP diisi.'; if (/^(0814|0815|0816|0855|0856|0857|0858)/.test(b)) return 'Operator: Indosat / IM3'; if (/^(0811|0812|0813|0821|0822|0823|0851|0852|0853)/.test(b)) return 'Operator: Telkomsel / by.U'; if (/^(0817|0818|0819|0859|0877|0878)/.test(b)) return 'Operator: XL'; if (/^(0831|0832|0833|0838)/.test(b)) return 'Operator: Axis'; if (/^(0895|0896|0897|0898|0899)/.test(b)) return 'Operator: Tri'; if (/^(0881|0882|0883|0884|0885|0886|0887|0888|0889)/.test(b)) return 'Operator: Smartfren'; return 'Cek kembali awalan nomor.'; }
function sinkronDigital() {
  const j = selJenis?.value || 'PULSA', isTunai = j === 'TARIK_TUNAI' || j === 'SETOR_TUNAI', tujuan = (inpTujuan?.value || '').trim();
  if (elById('label-digital-tujuan')) elById('label-digital-tujuan').innerText = j === 'PLN' ? 'ID Pelanggan / Meter PLN (Opsional)' : isTunai ? 'No. Rekening / HP / Nasabah (Opsional)' : 'Nomor HP Tujuan (Opsional)';
  if (elById('label-digital-bayar')) elById('label-digital-bayar').innerText = isTunai ? 'Total Diterima / Harga Jual (Rp)' : 'Harga Jual (Rp)';
  if (elById('hint-digital-operator')) elById('hint-digital-operator').innerText = j === 'PLN' ? 'Opsional — masukkan 11–12 digit ID PLN jika perlu.' : isTunai ? 'Opsional — isi Harga Modal & Harga Jual agar selisih admin terhitung.' : deteksiOperator(tujuan);
  const estimasi = bacaAngka(inpBayar) - bacaAngka(inpModal);
  if (elById('digital-estimasi-untung')) elById('digital-estimasi-untung').innerText = (estimasi < 0 ? '-Rp ' : 'Rp ') + formatRupiah(Math.abs(estimasi));
}
['input', 'change'].forEach(evt => { inpModal?.addEventListener(evt, sinkronDigital); inpBayar?.addEventListener(evt, sinkronDigital); inpTujuan?.addEventListener(evt, sinkronDigital); selJenis?.addEventListener(evt, sinkronDigital); });
elById('form-digital')?.addEventListener('submit', e => {
  e.preventDefault();
  const j = selJenis?.value || 'PULSA', tujuan = (inpTujuan?.value || '').trim(), nominal = (inpNominal?.value || '').trim(), bayar = bacaAngka(inpBayar), modal = bacaAngka(inpModal), status = selStatus?.value || 'Sukses', catatan = (inpCatatan?.value || '').trim();
  const mapLabel = { PULSA: 'Pulsa/Data', PLN: 'Token PLN', TARIK_TUNAI: 'Tarik Tunai', SETOR_TUNAI: 'Setor Tunai', EWALET: 'Top Up E-Wallet' }, isGagal = status === 'Gagal';
  const trx = { tanggal: waktuSekarangLabel(), isoTanggal: new Date().toISOString(), noStruk: `No.0-${String((ambilRiwayat().length || 0) + 1).padStart(3, '0')}`, refKode: String(Date.now()), metodeBayar: 'DIGITAL', status, items: [{ nama: `${mapLabel[j] || 'Digital'} - ${tujuan || nominal || 'Tanpa Tujuan'}${tujuan && nominal ? ` (${nominal})` : ''}${catatan ? ` [${catatan}]` : ''} [${status}]`, kode: 'DIG-' + Date.now(), harga: bayar, beli: modal, qty: 1 }], totalItem: isGagal ? 0 : 1, totalHarga: isGagal ? 0 : bayar, totalModal: isGagal ? 0 : modal };
  const rList = ambilRiwayat(); rList.unshift(trx); simpanRiwayat(rList); transaksiTerakhir = trx; renderDasbor(); elById('form-digital').reset(); if (inpModal) inpModal.value = '0'; sinkronDigital();
  elById('teks-sukses-total').innerText = `Status: ${status} | Total: Rp ${formatRupiah(trx.totalHarga)}`;
  renderPreviewStrukSukses(transaksiTerakhir); elById('modal-sukses')?.classList.add('show'); dorongStateHistori();
});

/* --- [BLOK: UTANG] --- */
function renderDaftarUtang() {
  const uList = ambilUtang(), totalSisa = uList.filter(u => !u.lunas).reduce((s, u) => s + (u.sisa || 0), 0);
  const wadahPenuh = elById('halaman-utang')?.querySelector('#daftar-utang-container'), totalPenuh = elById('halaman-utang')?.querySelector('#total-sisa-utang');
  const wadahDasbor = elById('halaman-dasbor')?.querySelector('#dasbor-utang-container'), totalDasbor = elById('halaman-dasbor')?.querySelector('#dasbor-sisa-utang');
  if (totalPenuh) totalPenuh.innerText = 'Sisa: Rp ' + formatRupiah(totalSisa); if (totalDasbor) totalDasbor.innerText = 'Sisa: Rp ' + formatRupiah(totalSisa);
  const buatCard = (u, idx) => `<div class="item-utang-card"><div><b>${escapeHtml(u.pelanggan)}</b> <small>${u.lunas ? 'Lunas' : 'Belum Lunas'}</small><br><small style="color:#64748b;">${escapeHtml(u.tanggal)} • ${escapeHtml(u.ringkasan)}</small><br><span>Sisa: <b style="color:${u.lunas ? '#16a34a' : '#dc2626'};">Rp ${formatRupiah(u.sisa)}</b></span></div>${u.lunas ? '' : `<button type="button" class="btn-primary-sm" data-aksi-utang="bayar" data-idx="${idx}">Bayar</button>`}</div>`;
  if (wadahPenuh) wadahPenuh.innerHTML = uList.length ? uList.map((u, i) => buatCard(u, i)).join('') : '<p style="text-align:center; color:#888;">Belum ada utang.</p>';
  if (wadahDasbor) { const aktif = uList.filter(u => !u.lunas).slice(0, 3); wadahDasbor.innerHTML = aktif.length ? aktif.map(u => buatCard(u, uList.findIndex(item => item.id === u.id))).join('') : '<p style="text-align:center; color:#888;">Tidak ada utang aktif.</p>'; }
}

/* --- [BLOK: LAPORAN] --- */
function ambilDateTransaksi(trx) { if (!trx?.isoTanggal) return null; const d = new Date(trx.isoTanggal); return isNaN(d.getTime()) ? null : d; }
function cocokFilterWaktu(trx, mode) {
  if (mode === 'SEMUA_WAKTU') return true; const d = ambilDateTransaksi(trx); if (!d) return true;
  const now = new Date(), awalHari = new Date(now.getFullYear(), now.getMonth(), now.getDate()), awalBesok = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), awalKemarin = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (mode === 'HARI_INI') return d >= awalHari && d < awalBesok; if (mode === 'KEMARIN') return d >= awalKemarin && d < awalHari;
  if (mode === 'MINGGU_INI') return d >= new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)) && d < awalBesok;
  if (mode === 'BULAN_INI') return d >= new Date(now.getFullYear(), now.getMonth(), 1) && d < awalBesok;
  if (mode === 'PILIH_TANGGAL') return d >= new Date(tanggalMulaiFilter + 'T00:00:00') && d <= new Date(tanggalSelesaiFilter + 'T23:59:59');
  return true;
}
function formatKolomWaktuKP(trx) { const d = ambilDateTransaksi(trx); if (!d) return { jam: '--:--:--', hari: '--', bulan: '', tahun: trx?.tanggal || '-' }; const pad = n => String(n).padStart(2, '0'), bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des']; return { jam: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`, hari: String(d.getDate()), bulan: bln[d.getMonth()], tahun: String(d.getFullYear()) }; }
function hitungRekapMetode(rList) { const map = { TUNAI: 0, QRIS: 0, TRANSFER: 0, KREDIT_DP: 0, DIGITAL: 0, PELUNASAN_KREDIT: 0 }; rList.forEach(t => { if (t.status === 'Gagal') return; const m = t.metodeBayar || 'TUNAI'; if (m === 'KREDIT') map.KREDIT_DP += (t.dp || 0); else if (map[m] !== undefined) map[m] += (t.totalHarga || 0); }); return map; }
function renderDasbor() {
  pastikanElemenFilterTanggal('dasbor-section-filter'); const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif));
  let omset = 0, qty = 0; rList.forEach(t => { if (t.status === 'Gagal') return; omset += t.metodeBayar === 'KREDIT' ? (t.dp || 0) : (t.totalHarga || 0); qty += (t.totalItem || 0); });
  if (elById('dasbor-pendapatan')) elById('dasbor-pendapatan').innerText = 'Rp ' + formatRupiah(omset); if (elById('dasbor-transaksi')) elById('dasbor-transaksi').innerText = rList.length; if (elById('dasbor-terjual')) elById('dasbor-terjual').innerText = qty + ' Pcs';
  const wr = elById('dasbor-riwayat-container'); if (!wr) return; const utama = rList.filter(t => t.metodeBayar !== 'PELUNASAN_KREDIT').slice(0, 3);
  wr.innerHTML = utama.length ? utama.map(t => `<div class="item-riwayat-mini"><div><b>${escapeHtml(t.tanggal)}</b><br><small>${t.totalItem} Item • ${escapeHtml(t.metodeBayar || 'TUNAI')}</small></div><b>Rp ${formatRupiah(t.totalHarga)}</b></div>`).join('') : '<p style="text-align:center; color:#888;">Tidak ada transaksi.</p>';
}
function renderRiwayatTransaksi() {
  pastikanElemenFilterTanggal('filter-waktu-riwayat'); const wr = elById('daftar-riwayat-container'); if (!wr) return;
  const rList = ambilRiwayat(), listWaktu = rList.filter(t => cocokFilterWaktu(t, waktuFilterAktif)), ringkas = elById('ringkasan-metode-riwayat');
  if (ringkas) { const rekap = hitungRekapMetode(listWaktu); ringkas.innerHTML = `<div class="pill-metode">Tunai: <b>Rp ${formatRupiah(rekap.TUNAI)}</b></div><div class="pill-metode">QRIS: <b>Rp ${formatRupiah(rekap.QRIS)}</b></div><div class="pill-metode">Transfer: <b>Rp ${formatRupiah(rekap.TRANSFER)}</b></div><div class="pill-metode">DP Kredit: <b>Rp ${formatRupiah(rekap.KREDIT_DP)}</b></div><div class="pill-metode">Digital: <b>Rp ${formatRupiah(rekap.DIGITAL)}</b></div><div class="pill-metode">Pelunasan: <b>Rp ${formatRupiah(rekap.PELUNASAN_KREDIT)}</b></div>`; }
  const hasil = rList.map((t, idxAsli) => ({ t, idxAsli })).filter(({ t }) => cocokFilterWaktu(t, waktuFilterAktif) && (metodeRiwayatAktif === 'SEMUA' || (t.metodeBayar || 'TUNAI') === metodeRiwayatAktif));
  wr.innerHTML = hasil.length ? `<div class="riwayat-kp-list">${hasil.map(({ t, idxAsli }) => { const w = formatKolomWaktuKP(t), pendapatan = t.status === 'Gagal' ? 0 : (t.totalHarga || 0), keuntungan = t.status === 'Gagal' ? 0 : ((t.totalHarga || 0) - (t.totalModal || 0)); return `<div class="item-riwayat-card kp-row" data-index="${idxAsli}"><div><span class="kp-jam">${w.jam}</span><div class="kp-tgl-wrap"><span class="kp-tgl-hari">${w.hari}</span><span class="kp-tgl-meta"><b>${w.bulan}</b><span>${w.tahun}</span></span></div></div><div><div class="kp-label">Pendapatan</div><div class="kp-nominal">Rp ${formatRupiah(pendapatan)}</div><div class="kp-label">Keuntungan</div><div class="kp-nominal laba ${keuntungan < 0 ? 'negatif' : ''}">${keuntungan < 0 ? '-Rp ' : 'Rp '}${formatRupiah(Math.abs(keuntungan))}</div></div><div class="kp-aksi-col"><button type="button" class="kp-btn-hapus" data-hapus-riwayat="${idxAsli}"><i class="fa-regular fa-trash-can"></i></button><i class="fa-solid fa-arrow-right"></i></div></div>`; }).join('')}</div>` : '<p style="text-align:center; color:#888;">Tidak ada transaksi.</p>';
}
elById('btn-hapus-riwayat')?.addEventListener('click', () => { if (!confirm('Hapus seluruh riwayat?')) return; localStorage.removeItem('dataRiwayat'); renderRiwayatTransaksi(); renderDasbor(); });

/* --- [BLOK: LAPORAN-KATALOG-HARGA] --- */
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
      mapJual[key].qty += qty;
      mapJual[key].omset += qty * (parseInt(i.harga, 10) || 0);
      mapJual[key].modal += qty * (parseInt(i.beli, 10) || 0);
    });
  });

  const rows = daftarProduk.map(p => {
    const stat = mapJual[p.kode] || mapJual[p.nama] || { qty: 0, omset: 0, modal: 0 };
    const stokAkhir = parseInt(p.stok, 10) || 0;
    const hargaSatuan = parseInt(p.jual, 10) || 0;
    return {
      nama: p.nama,
      kode: p.kode,
      stokAwal: stokAkhir + stat.qty,
      stokAkhir,
      terjual: stat.qty,
      harga: hargaSatuan,
      totalPenjualan: stat.omset,
      labaBersih: stat.omset - stat.modal
    };
  });

  return { totalTrx, rows };
}

function renderLaporanPenjualan() {
  pastikanElemenFilterTanggal('laporan-section-filter');
  const { totalTrx, rows } = hitungDataLaporanKatalog();
  const sum = key => rows.reduce((s, r) => s + r[key], 0);

  if (elById('rep-total-trx')) elById('rep-total-trx').innerText = totalTrx;
  if (elById('rep-total-qty')) elById('rep-total-qty').innerText = sum('terjual') + ' Pcs';
  if (elById('rep-total-omset')) elById('rep-total-omset').innerText = 'Rp ' + formatRupiah(sum('totalPenjualan'));
  if (elById('rep-total-laba')) elById('rep-total-laba').innerText = 'Rp ' + formatRupiah(sum('labaBersih'));

  const wadah = elById('ringkasan-produk-terjual');
  if (!wadah) return;
  if (!rows.length) {
    wadah.innerHTML = '<p style="text-align:center; color:#888; padding:16px;">Belum ada produk.</p>';
    return;
  }

  wadah.innerHTML = `
    <div class="tabel-laporan-wrap">
      <table class="tabel-laporan">
        <thead>
          <tr>
            <th>Produk</th>
            <th class="num">Awal</th>
            <th class="num">Akhir</th>
            <th class="num">Jual</th>
            <th class="num">Harga</th>
            <th class="num">Omset</th>
            <th class="num">Laba</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><b>${escapeHtml(r.nama)}</b></td>
              <td class="num">${r.stokAwal}</td>
              <td class="num">${r.stokAkhir}</td>
              <td class="num">${r.terjual}</td>
              <td class="num">Rp ${formatRupiah(r.harga)}</td>
              <td class="num">Rp ${formatRupiah(r.totalPenjualan)}</td>
              <td class="num teks-laba">Rp ${formatRupiah(r.labaBersih)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

elById('btn-export-csv-laporan')?.addEventListener('click', () => {
  const { rows } = hitungDataLaporanKatalog();
  if (!rows.length) return alert('Belum ada data.');
  const csv = [
    'Produk,SKU,Awal,Akhir,Terjual,Harga,Omset,Laba',
    ...rows.map(r => `"${r.nama}","${r.kode}",${r.stokAwal},${r.stokAkhir},${r.terjual},${r.harga},${r.totalPenjualan},${r.labaBersih}`)
  ].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = `laporan-katalog-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
});

function hitungLaporanLabaRugi() { pastikanElemenFilterTanggal('lr-section-filter'); const rList = ambilRiwayat().filter(t => cocokFilterWaktu(t, waktuFilterAktif)); let omset = 0, modal = 0; rList.forEach(t => { if (t.status !== 'Gagal') { omset += t.totalHarga || 0; modal += t.totalModal || 0; } }); if (elById('lr-omset')) elById('lr-omset').innerText = 'Rp ' + formatRupiah(omset); if (elById('lr-modal')) elById('lr-modal').innerText = 'Rp ' + formatRupiah(modal); if (elById('lr-laba')) elById('lr-laba').innerText = 'Rp ' + formatRupiah(omset - modal); }
function renderManajemenStok() { const wr = elById('daftar-stok-container'); if (!wr) return; wr.innerHTML = daftarProduk.map((p, i) => `<div class="item-stok-card"><div><b>${escapeHtml(p.nama)}</b><br><small>Stok: <b>${p.stok}</b></small></div><button type="button" class="btn-primary-sm" data-aksi="tambah-stok" data-index="${i}">+ Stok</button></div>`).join('') || '<p style="text-align:center; color:#888;">Belum ada produk.</p>'; }

/* --- [BLOK: STRUK] --- */
let aktifRiwayatIdx = -1;
function formatTanggalJamStruk(trx) { const d = ambilDateTransaksi(trx) || new Date(), pad = n => String(n).padStart(2, '0'); return { tgl: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, jam: `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` }; }
function ambilMetaPembayaranStruk(trx) { const rList = ambilRiwayat(), noUrut = aktifRiwayatIdx > -1 ? (rList.length - aktifRiwayatIdx) : (rList.length || 1), noStruk = trx.noStruk || `No.0-${String(Math.max(1, noUrut)).padStart(3, '0')}`, refKode = trx.refKode || String(Date.now()), metode = trx.metodeBayar || 'TUNAI', labelBayar = metode === 'TUNAI' ? 'Bayar (Cash)' : `Bayar (${metode})`, total = trx.totalHarga || 0, uangBayar = metode === 'KREDIT' ? (trx.dp || 0) : (trx.uangDiterima !== undefined ? trx.uangDiterima : total), kembali = metode === 'KREDIT' ? 0 : Math.max(0, uangBayar - total); return { noStruk, refKode, metode, labelBayar, total, uangBayar, kembali }; }
function formatTeksStrukWA(trx) { const profil = JSON.parse(localStorage.getItem('profilToko')) || { nama: 'MINI STORE', alamat: '', footer: '' }, { tgl, jam } = formatTanggalJamStruk(trx), { noStruk, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx); let t = `*${profil.nama}*\n${profil.alamat ? profil.alamat + '\n' : ''}No: ${noStruk} | ${tgl} ${jam}\n--------------------------------\n`; (trx.items || []).forEach(i => { const qty = i.qty || 1, harga = i.harga || 0; t += `${i.nama}\n  ${qty} x Rp ${formatRupiah(harga)} = Rp ${formatRupiah(qty * harga)}\n`; }); t += `--------------------------------\nTotal: *Rp ${formatRupiah(total)}*\n${labelBayar}: Rp ${formatRupiah(uangBayar)}\nKembali: Rp ${formatRupiah(kembali)}`; if (profil.footer) t += `\n${profil.footer}`; return t; }
function bungkusTeksCanvas(ctx, teks, maxWidth) { const kata = String(teks || '').split(/\s+/), baris = []; let current = ''; kata.forEach(w => { const test = current ? `${current} ${w}` : w; if (ctx.measureText(test).width <= maxWidth) current = test; else { if (current) baris.push(current); current = w; } }); if (current) baris.push(current); return baris.length ? baris : ['']; }
function buatFileStrukJpg(trx) {
  return new Promise((resolve, reject) => {
    const profil = JSON.parse(localStorage.getItem('profilToko')) || { nama: 'MINI STORE', alamat: '', footer: '' }, { tgl, jam } = formatTanggalJamStruk(trx), { noStruk, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx), items = trx.items || [];
    const width = 576, padX = 28, innerW = width - padX * 2, estHeight = 360 + items.length * 88 + (profil.footer ? 48 : 0);
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = estHeight; const ctx = canvas.getContext('2d'); if (!ctx) return reject(new Error('Canvas tidak tersedia'));
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, width, estHeight); ctx.fillStyle = '#0f172a';
    let y = 38; ctx.textAlign = 'center'; ctx.font = 'bold 28px system-ui, sans-serif'; ctx.fillText(String(profil.nama || 'MINI STORE'), width / 2, y); y += 28;
    ctx.font = '18px system-ui, sans-serif'; ctx.fillStyle = '#475569'; if (profil.alamat) { ctx.fillText(String(profil.alamat), width / 2, y); y += 24; } ctx.fillText(`No: ${noStruk} • ${tgl} ${jam.slice(0, 5)}`, width / 2, y); y += 26;
    const garisPutus = () => { ctx.save(); ctx.setLineDash([7, 6]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(width - padX, y); ctx.stroke(); ctx.restore(); y += 24; };
    garisPutus();
    items.forEach(i => { const qty = i.qty || 1, harga = i.harga || 0; ctx.textAlign = 'left'; ctx.fillStyle = '#0f172a'; ctx.font = 'bold 21px system-ui, sans-serif'; bungkusTeksCanvas(ctx, i.nama, innerW).forEach(line => { ctx.fillText(line, padX, y); y += 26; }); ctx.font = '20px system-ui, sans-serif'; ctx.fillStyle = '#475569'; ctx.fillText(`${qty} x Rp ${formatRupiah(harga)}`, padX, y); ctx.textAlign = 'right'; ctx.fillStyle = '#0f172a'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillText(`Rp ${formatRupiah(qty * harga)}`, width - padX, y); y += 32; });
    garisPutus();
    const barisKiriKanan = (kiri, kanan, bold = false) => { ctx.font = `${bold ? 'bold ' : ''}22px system-ui, sans-serif`; ctx.fillStyle = '#0f172a'; ctx.textAlign = 'left'; ctx.fillText(kiri, padX, y); ctx.textAlign = 'right'; ctx.fillText(kanan, width - padX, y); y += 32; };
    barisKiriKanan('Total', `Rp ${formatRupiah(total)}`, true); barisKiriKanan(labelBayar, `Rp ${formatRupiah(uangBayar)}`, false); barisKiriKanan('Kembali', `Rp ${formatRupiah(kembali)}`, true);
    if (profil.footer) { y += 8; ctx.textAlign = 'center'; ctx.fillStyle = '#475569'; ctx.font = '18px system-ui, sans-serif'; ctx.fillText(String(profil.footer), width / 2, y); y += 26; }
    const finalCanvas = document.createElement('canvas'); finalCanvas.width = width; finalCanvas.height = Math.max(200, y + 18); finalCanvas.getContext('2d').drawImage(canvas, 0, 0);
    finalCanvas.toBlob(blob => { if (!blob) return reject(new Error('Gagal membuat JPG')); resolve(new File([blob], `struk-${String(noStruk).replace(/[^a-zA-Z0-9_-]/g, '') || 'pos'}.jpg`, { type: 'image/jpeg' })); }, 'image/jpeg', 0.92);
  });
}
function renderPreviewStrukSukses(trx) {
  const box = elById('preview-struk-sukses'); if (!box || !trx) return;
  const profil = JSON.parse(localStorage.getItem('profilToko')) || { nama: 'MINI STORE' }, { tgl, jam } = formatTanggalJamStruk(trx), { noStruk, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx);
  box.innerHTML = `<div class="struk-preview-head"><b>${escapeHtml(profil.nama)}</b><small>No: ${escapeHtml(noStruk)} • ${tgl} ${jam.slice(0, 5)}</small></div>${(trx.items || []).map(i => { const qty = i.qty || 1, harga = i.harga || 0; return `<div class="struk-preview-item-block"><div class="struk-preview-item-nama">${escapeHtml(i.nama)}</div><div class="struk-preview-item-sub"><span>${qty} x Rp ${formatRupiah(harga)}</span><b>Rp ${formatRupiah(qty * harga)}</b></div></div>`; }).join('')}<hr class="struk-preview-divider"><div class="struk-preview-row"><b>Total:</b><b>Rp ${formatRupiah(total)}</b></div><div class="struk-preview-row"><span>${labelBayar}:</span><span>Rp ${formatRupiah(uangBayar)}</span></div><div class="struk-preview-row"><b>Kembali:</b><b>Rp ${formatRupiah(kembali)}</b></div>`;
}
async function bagikanStrukWAJpgDanTeks(trx) {
  if (!trx) return; const teks = formatTeksStrukWA(trx); let fileJpg = null; try { fileJpg = await buatFileStrukJpg(trx); } catch (_) {}
  if (fileJpg && navigator.share && (!navigator.canShare || navigator.canShare({ files: [fileJpg] }))) { try { await navigator.share({ title: 'Struk Transaksi', text: teks, files: [fileJpg] }); return; } catch (err) { if (err?.name === 'AbortError') return; } }
  if (fileJpg) { const url = URL.createObjectURL(fileJpg), a = document.createElement('a'); a.href = url; a.download = fileJpg.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); }
  window.open('https://wa.me/?text=' + encodeURIComponent(teks), '_blank');
}
function prosesCetakStrukObj(trx) {
  if (!trx) return; const profil = JSON.parse(localStorage.getItem('profilToko')) || { nama: 'CSOSDP', alamat: '', footer: '' }, { tgl, jam } = formatTanggalJamStruk(trx), { noStruk, refKode, labelBayar, total, uangBayar, kembali } = ambilMetaPembayaranStruk(trx), area = elById('struk-print-area'); if (!area) return;
  area.innerHTML = `<div class="struk-58-header"><div class="struk-58-title">${escapeHtml(profil.nama)}</div><div>${escapeHtml(profil.alamat || '')}</div><div>${escapeHtml(refKode)}</div></div><hr class="struk-58-hr"><div class="struk-58-meta"><span>${tgl} ${jam}</span><span>${noStruk}</span></div><hr class="struk-58-hr">${(trx.items || []).map(i => { const qty = i.qty || 1, harga = i.harga || 0; return `<div class="struk-58-item"><div class="struk-58-item-nama">${escapeHtml(i.nama)}</div><div class="struk-58-item-sub"><span>${qty} x Rp ${formatRupiah(harga)}</span><span>Rp ${formatRupiah(qty * harga)}</span></div></div>`; }).join('')}<hr class="struk-58-hr"><div class="struk-58-row"><b>Total</b><b>Rp ${formatRupiah(total)}</b></div><div class="struk-58-row"><span>${labelBayar}</span><span>Rp ${formatRupiah(uangBayar)}</span></div><div class="struk-58-row"><b>Kembali</b><b>Rp ${formatRupiah(kembali)}</b></div>${profil.footer ? `<div style="text-align:center; margin-top:6px;">${escapeHtml(profil.footer)}</div>` : ''}`;
  window.print();
}
function hitungUlangTotalTransaksi(trx) { const items = trx.items || []; trx.totalHarga = items.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0); trx.totalModal = items.reduce((s, x) => s + (x.beli || 0) * (x.qty || 1), 0); trx.totalItem = items.reduce((s, x) => s + (x.qty || 1), 0); }
function refreshSemuaLaporan() { renderRiwayatTransaksi(); renderDasbor(); renderLaporanPenjualan(); hitungLaporanLabaRugi(); }
function renderPreviewStruk() {
  const trx = ambilRiwayat()[aktifRiwayatIdx], box = elById('isi-preview-struk'); if (!trx || !box) return;
  const { total } = ambilMetaPembayaranStruk(trx);
  const itemsHtml = (trx.items || []).map((it, i) => `<div class="struk-item-row"><div class="struk-item-info"><b>${escapeHtml(it.nama)}</b><small>${it.qty || 1}x @ Rp ${formatRupiah(it.harga || 0)}</small></div><div class="struk-edit-harga-grup"><input type="number" min="0" class="struk-input-harga" id="struk-harga-${i}" value="${it.harga || 0}"><button type="button" class="btn-simpan-harga-struk" data-save-harga="${i}">Simpan</button></div></div>`).join('');
  box.innerHTML = `${itemsHtml}<div class="struk-preview-row" style="margin-top:8px;"><b>Total</b><b>Rp ${formatRupiah(total)}</b></div><div class="struk-footer-actions"><button type="button" class="btn-struk-share" id="btn-preview-share-inline"><i class="fa-solid fa-arrow-up-from-bracket"></i> Bagikan JPG + Teks</button><button type="button" class="btn-struk-print" id="btn-preview-cetak-inline"><i class="fa-solid fa-print"></i> Cetak</button></div>`;
}

const inpCari = elById('cari-produk-kasir'), btnClearCari = elById('btn-clear-cari-kasir');
inpCari?.addEventListener('input', function() { kataKunciKasir = this.value; btnClearCari?.classList.toggle('show', kataKunciKasir.trim().length > 0); renderDaftarProduk(); });
btnClearCari?.addEventListener('click', () => { if (!inpCari) return; inpCari.value = ''; kataKunciKasir = ''; btnClearCari.classList.remove('show'); renderDaftarProduk(); });

document.addEventListener('click', function(e) {
  const ddBtn = e.target.closest('[data-dd-toggle]');
  if (ddBtn) { e.stopPropagation(); const menu = ddBtn.closest('.filter-dd')?.querySelector('.filter-dd-menu'), sudahBuka = menu?.classList.contains('open'); tutupSemuaDropdownFilter(); if (menu && !sudahBuka) { const rect = ddBtn.getBoundingClientRect(); menu.style.top = `${Math.round(rect.bottom + 6)}px`; menu.style.left = `${Math.max(12, Math.min(window.innerWidth - 196, Math.round(rect.left)))}px`; menu.classList.add('open'); } return; }
  const pilihWaktu = e.target.closest('[data-global-waktu]'); if (pilihWaktu) { waktuFilterAktif = pilihWaktu.dataset.globalWaktu || 'HARI_INI'; tutupSemuaDropdownFilter(); return perbaruiSemuaModulFilter(); }
  const pilihMetode = e.target.closest('[data-select-metode]'); if (pilihMetode) { metodeRiwayatAktif = pilihMetode.dataset.selectMetode || 'SEMUA'; tutupSemuaDropdownFilter(); pastikanFilterPembayaranRiwayat(); return renderRiwayatTransaksi(); }
  if (!e.target.closest('.filter-dd-menu')) tutupSemuaDropdownFilter();

  if (e.target.closest('#btn-nav-keranjang')) { e.preventDefault(); resetPanelPembayaran(); elById('modal-keranjang')?.classList.add('show'); dorongStateHistori(); return; }
  if (e.target.closest('#btn-buka-pilihan-kilat')) { e.preventDefault(); elById('modal-pilihan-kilat')?.classList.add('show'); dorongStateHistori(); return; }

  const btnAddFirst = e.target.closest('[data-add-first]'); if (btnAddFirst) return tambahKeKeranjangByIndeks(parseInt(btnAddFirst.dataset.addFirst, 10));
  const btnMin = e.target.closest('[data-counter-min]'); if (btnMin) { const p = daftarProduk[parseInt(btnMin.dataset.counterMin, 10)], kIdx = p ? keranjangBelanja.findIndex(x => x.kode === p.kode) : -1; if (kIdx > -1) ubahQty(kIdx, -1); return; }
  const btnPlus = e.target.closest('[data-counter-plus]'); if (btnPlus) return tambahKeKeranjangByIndeks(parseInt(btnPlus.dataset.counterPlus, 10));

  if (e.target.closest('#floating-quick-cart') || e.target.closest('#btn-quick-cart-buka')) { resetPanelPembayaran(); elById('modal-keranjang')?.classList.add('show'); dorongStateHistori(); return; }
  if (e.target.closest('#btn-bersihkan-keranjang')) { if (!keranjangBelanja.length || !confirm('Bersihkan semua item di keranjang?')) return; keranjangBelanja = []; perbaruiTampilanKeranjang(); renderDaftarProduk(); return; }

  const btnCartRemove = e.target.closest('[data-cart-remove]'); if (btnCartRemove) { keranjangBelanja.splice(parseInt(btnCartRemove.dataset.cartRemove, 10), 1); perbaruiTampilanKeranjang(); renderDaftarProduk(); return; }
  const btnCartMin = e.target.closest('[data-cart-min]'); if (btnCartMin) return ubahQty(parseInt(btnCartMin.dataset.cartMin, 10), -1);
  const btnCartPlus = e.target.closest('[data-cart-plus]'); if (btnCartPlus) return ubahQty(parseInt(btnCartPlus.dataset.cartPlus, 10), 1);

  const btnCash = e.target.closest('[data-cash]'); if (btnCash) { const totalHarga = keranjangBelanja.reduce((s, x) => s + (x.harga || 0) * (x.qty || 1), 0), inp = elById('input-uang-diterima'); if (inp) { inp.value = btnCash.dataset.cash === 'PAS' ? totalHarga : parseInt(btnCash.dataset.cash, 10); hitungKembalianOtomatis(); } return; }
  const btnTerapkanTgl = e.target.closest('.btn-terapkan-tgl'); if (btnTerapkanTgl) { const parent = btnTerapkanTgl.parentElement; tanggalMulaiFilter = parent.querySelector('.input-tgl-mulai')?.value || tanggalMulaiFilter; tanggalSelesaiFilter = parent.querySelector('.input-tgl-selesai')?.value || tanggalSelesaiFilter; return perbaruiSemuaModulFilter(); }

  const btnHapusRow = e.target.closest('[data-hapus-riwayat]'); if (btnHapusRow) { e.stopPropagation(); const idx = parseInt(btnHapusRow.dataset.hapusRiwayat, 10), rList = ambilRiwayat(); if (!rList[idx] || !confirm('Hapus transaksi ini?')) return; rList.splice(idx, 1); simpanRiwayat(rList); return refreshSemuaLaporan(); }
  const saveHargaBtn = e.target.closest('[data-save-harga]'); if (saveHargaBtn) { const itemIdx = parseInt(saveHargaBtn.dataset.saveHarga, 10), rList = ambilRiwayat(), trx = rList[aktifRiwayatIdx]; if (!trx?.items?.[itemIdx]) return; trx.items[itemIdx].harga = Math.max(0, parseInt(elById(`struk-harga-${itemIdx}`)?.value, 10) || 0); hitungUlangTotalTransaksi(trx); rList[aktifRiwayatIdx] = trx; simpanRiwayat(rList); renderPreviewStruk(); return refreshSemuaLaporan(); }

  if (e.target.closest('#btn-preview-share-inline')) return bagikanStrukWAJpgDanTeks(ambilRiwayat()[aktifRiwayatIdx]);
  if (e.target.closest('#btn-preview-cetak-inline')) return prosesCetakStrukObj(ambilRiwayat()[aktifRiwayatIdx]);

  const cardRiwayat = e.target.closest('#daftar-riwayat-container .item-riwayat-card');
  if (cardRiwayat) { aktifRiwayatIdx = parseInt(cardRiwayat.dataset.index, 10); const trx = ambilRiwayat()[aktifRiwayatIdx]; if (!trx) return; elById('aksi-riwayat-judul').innerText = `Rp ${formatRupiah(trx.totalHarga || 0)}`; elById('aksi-riwayat-sub').innerText = `${trx.tanggal || '-'} • ${trx.metodeBayar || 'TUNAI'}`; elById('modal-aksi-riwayat')?.classList.add('show'); dorongStateHistori(); return; }

  const btnUtang = e.target.closest('[data-aksi-utang="bayar"]');
  if (btnUtang) { const idx = parseInt(btnUtang.dataset.idx, 10), uList = ambilUtang(), u = uList[idx]; if (!u || u.lunas) return; const bayar = parseInt(prompt(`Bayar utang ${u.pelanggan} (Sisa Rp ${formatRupiah(u.sisa)}):`, String(u.sisa)), 10); if (isNaN(bayar) || bayar <= 0) return; const dibayar = Math.min(u.sisa, bayar); u.sisa -= dibayar; if (u.sisa <= 0) { u.sisa = 0; u.lunas = true; } simpanUtang(uList); const rList = ambilRiwayat(); rList.unshift({ tanggal: waktuSekarangLabel(), isoTanggal: new Date().toISOString(), metodeBayar: 'PELUNASAN_KREDIT', status: 'Lunas', items: [{ nama: `Pelunasan Utang - ${u.pelanggan}`, kode: u.id, harga: dibayar, beli: 0, qty: 1 }], totalItem: 1, totalHarga: dibayar, totalModal: 0 }); simpanRiwayat(rList); renderDaftarUtang(); return refreshSemuaLaporan(); }

  const tabBtn = e.target.closest('#btn-katalog, #btn-kalkulator, #btn-digital');
  if (tabBtn) { const map = { 'btn-katalog': 'konten-katalog', 'btn-kalkulator': 'konten-kalkulator', 'btn-digital': 'konten-digital' }; document.querySelectorAll('#halaman-kasir .tab-btn').forEach(b => b.classList.remove('active')); document.querySelectorAll('#halaman-kasir .content-section').forEach(k => k.classList.remove('active')); tabBtn.classList.add('active'); elById(map[tabBtn.id])?.classList.add('active'); return; }

  const navBtn = e.target.closest('.bottom-nav .nav-item[data-target]'); if (navBtn) { e.preventDefault(); return bukaHalaman(navBtn.dataset.target, navBtn); }
  if (e.target.closest('#btn-opsi-permanen')) return bukaFormKilat('permanen');
  if (e.target.closest('#btn-opsi-sementara')) return bukaFormKilat('sementara');
  if (e.target.closest('#btn-buka-tambah')) { editIndex = -1; elById('form-produk')?.reset(); elById('judul-form-produk').innerText = 'Tambah Produk Baru'; elById('btn-simpan-form').innerText = 'Simpan Produk'; return bukaHalaman('halaman-tambah-produk'); }
  if (e.target.closest('#btn-kembali-produk')) return bukaHalaman('halaman-produk');

  const closeBtn = e.target.closest('#btn-tutup-keranjang, #btn-tutup-pilihan-kilat, #btn-tutup-form-kilat, #btn-tutup-modal-sukses, #btn-modal-tutup-saja, #btn-tutup-stiker, #btn-tutup-aksi-riwayat, #btn-tutup-preview-struk, #btn-tutup-detail-riwayat, #btn-tutup-edit-riwayat');
  if (closeBtn) return closeBtn.closest('.modal-overlay')?.classList.remove('show');

  const chip = e.target.closest('.chip-kategori:not([data-filter-metode]):not([data-global-waktu])');
  if (chip) { kategoriAktifKasir = chip.dataset.kategori || 'Semua'; return renderDaftarProduk(); }

  const aksiEl = e.target.closest('[data-aksi]'); if (!aksiEl) return;
  const aksi = aksiEl.dataset.aksi, idx = parseInt(aksiEl.dataset.index, 10);
  if (aksi === 'hapus' && confirm('Hapus produk?')) { daftarProduk.splice(idx, 1); simpanProdukDb(); renderDaftarProduk(); }
  else if (aksi === 'edit') { const p = daftarProduk[idx]; if (!p) return; editIndex = idx; elById('input-nama').value = p.nama; elById('input-kategori').value = p.kategori || 'Umum'; elById('input-beli').value = p.beli; elById('input-jual').value = p.jual; elById('input-stok').value = p.stok; elById('input-barcode').value = p.kode; elById('judul-form-produk').innerText = 'Edit Produk'; elById('btn-simpan-form').innerText = 'Update Produk'; bukaHalaman('halaman-tambah-produk'); }
  else if (aksi === 'barcode') { const p = daftarProduk[idx]; if (!p) return; produkBarcodeAktif = p; elById('stiker-nama').innerText = p.nama; elById('stiker-harga').innerText = 'Rp ' + formatRupiah(p.jual); if (typeof JsBarcode === 'function') JsBarcode('#stiker-barcode', p.kode, { format: 'CODE128', width: 1.4, height: 38, displayValue: true }); elById('modal-stiker')?.classList.add('show'); dorongStateHistori(); }
  else if (aksi === 'tambah-stok') { const t = parseInt(prompt('Jumlah stok masuk:', '10'), 10); if (!isNaN(t) && t > 0) { daftarProduk[idx].stok += t; simpanProdukDb(); renderManajemenStok(); renderDaftarProduk(); } }
});

window.addEventListener('scroll', tutupSemuaDropdownFilter, { passive: true });

document.addEventListener('input', function(e) {
  const inpPrice = e.target.closest('[data-cart-price]'); if (!inpPrice) return;
  const idx = parseInt(inpPrice.dataset.cartPrice, 10), item = keranjangBelanja[idx]; if (!item) return;
  const bersih = inpPrice.value.replace(/\D/g, ''), hargaBaru = bersih === '' ? 0 : parseInt(bersih, 10);
  item.harga = hargaBaru; const subEl = inpPrice.closest('.item-keranjang-row')?.querySelector('.item-keranjang-subtotal b');
  if (subEl) subEl.textContent = 'Rp ' + formatRupiah(hargaBaru * (item.qty || 1)); updateRingkasanKeranjangSaja();
});

document.addEventListener('change', function(e) {
  const inpCounter = e.target.closest('[data-counter-input]');
  if (inpCounter) { const idx = parseInt(inpCounter.dataset.counterInput, 10), p = daftarProduk[idx]; if (!p) return; let val = parseInt(inpCounter.value, 10); const kIdx = keranjangBelanja.findIndex(x => x.kode === p.kode); if (isNaN(val) || val <= 0) { if (kIdx > -1) keranjangBelanja.splice(kIdx, 1); } else { val = Math.min(val, p.stok); if (kIdx > -1) keranjangBelanja[kIdx].qty = val; else keranjangBelanja.push({ nama: p.nama, kode: p.kode, harga: p.jual, beli: p.beli || 0, qty: val }); } perbaruiTampilanKeranjang(); return renderDaftarProduk(); }
  const inpQty = e.target.closest('[data-cart-qty-input]');
  if (inpQty) { const idx = parseInt(inpQty.dataset.cartQtyInput, 10), item = keranjangBelanja[idx]; if (!item) return; const val = parseInt(inpQty.value, 10); if (isNaN(val) || val <= 0) keranjangBelanja.splice(idx, 1); else { const db = daftarProduk.find(p => p.kode === item.kode); item.qty = db ? Math.min(val, db.stok) : val; } perbaruiTampilanKeranjang(); renderDaftarProduk(); }
});

function rapikanFormEditRiwayat() {
  const form = elById('form-edit-riwayat'); if (!form) return;
  const bungkusField = (id, label, prefixRp = false) => {
    const el = elById(id); if (!el) return;
    let wrap = el.closest('.form-field-group');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'form-field-group'; const lbl = document.createElement('label'); lbl.className = 'form-field-label'; lbl.htmlFor = id; lbl.textContent = label; wrap.appendChild(lbl); el.parentNode.insertBefore(wrap, el); wrap.appendChild(el); }
    if (prefixRp && !el.parentElement?.classList?.contains('input-rp-group')) { const rpGroup = document.createElement('div'); rpGroup.className = 'input-rp-group'; const span = document.createElement('span'); span.className = 'input-rp-prefix'; span.textContent = 'Rp'; wrap.insertBefore(rpGroup, el); rpGroup.appendChild(span); rpGroup.appendChild(el); }
  };
  bungkusField('edit-trx-metode', 'Metode Pembayaran', false); bungkusField('edit-trx-status', 'Status', false); bungkusField('edit-trx-pelanggan', 'Pelanggan', false);
  bungkusField('edit-trx-dp', 'DP / Bayar', true); bungkusField('edit-trx-sisa', 'Sisa Utang', true); bungkusField('edit-trx-total', 'Total', true);
  const btnSubmit = form.querySelector('button[type="submit"]');
  if (btnSubmit) { btnSubmit.classList.add('btn-primary-full'); btnSubmit.style.background = '#2563eb'; btnSubmit.style.marginTop = '12px'; }
}

elById('btn-aksi-print')?.addEventListener('click', () => { elById('modal-aksi-riwayat')?.classList.remove('show'); prosesCetakStrukObj(ambilRiwayat()[aktifRiwayatIdx]); });
elById('btn-aksi-tampil-struk')?.addEventListener('click', () => { elById('modal-aksi-riwayat')?.classList.remove('show'); renderPreviewStruk(); elById('modal-preview-struk')?.classList.add('show'); });
elById('btn-aksi-share')?.addEventListener('click', () => { elById('modal-aksi-riwayat')?.classList.remove('show'); bagikanStrukWAJpgDanTeks(ambilRiwayat()[aktifRiwayatIdx]); });
elById('btn-aksi-detail')?.addEventListener('click', () => { const trx = ambilRiwayat()[aktifRiwayatIdx]; elById('modal-aksi-riwayat')?.classList.remove('show'); if (!trx) return; const laba = (trx.totalHarga || 0) - (trx.totalModal || 0); elById('isi-detail-riwayat').innerHTML = `<div class="detail-riwayat-row"><span>Tanggal</span><b>${escapeHtml(trx.tanggal || '-')}</b></div><div class="detail-riwayat-row"><span>Metode</span><b>${escapeHtml(trx.metodeBayar || 'TUNAI')}</b></div><div class="detail-riwayat-row"><span>Modal</span><b>Rp ${formatRupiah(trx.totalModal || 0)}</b></div><div class="detail-riwayat-row"><span>Laba</span><b style="color:#16a34a;">Rp ${formatRupiah(laba)}</b></div><div class="detail-riwayat-row"><span>Total</span><b>Rp ${formatRupiah(trx.totalHarga || 0)}</b></div>`; elById('modal-detail-riwayat')?.classList.add('show'); });
elById('btn-aksi-edit')?.addEventListener('click', () => { const trx = ambilRiwayat()[aktifRiwayatIdx]; elById('modal-aksi-riwayat')?.classList.remove('show'); if (!trx) return; rapikanFormEditRiwayat(); elById('edit-trx-metode').value = trx.metodeBayar || 'TUNAI'; elById('edit-trx-status').value = trx.status || 'Lunas'; elById('edit-trx-pelanggan').value = trx.pelanggan || ''; elById('edit-trx-dp').value = trx.dp ?? 0; elById('edit-trx-sisa').value = trx.sisaUtang ?? 0; elById('edit-trx-total').value = trx.totalHarga ?? 0; elById('modal-edit-riwayat')?.classList.add('show'); });
elById('form-edit-riwayat')?.addEventListener('submit', e => { e.preventDefault(); const rList = ambilRiwayat(), trx = rList[aktifRiwayatIdx]; if (!trx) return; trx.metodeBayar = elById('edit-trx-metode').value; trx.status = elById('edit-trx-status').value; trx.pelanggan = (elById('edit-trx-pelanggan')?.value || '').trim() || undefined; trx.dp = Math.max(0, parseInt(elById('edit-trx-dp').value, 10) || 0); trx.sisaUtang = Math.max(0, parseInt(elById('edit-trx-sisa').value, 10) || 0); trx.totalHarga = Math.max(0, parseInt(elById('edit-trx-total').value, 10) || 0); rList[aktifRiwayatIdx] = trx; simpanRiwayat(rList); elById('modal-edit-riwayat')?.classList.remove('show'); refreshSemuaLaporan(); });
elById('btn-aksi-hapus')?.addEventListener('click', () => { const rList = ambilRiwayat(); if (!rList[aktifRiwayatIdx] || !confirm('Hapus transaksi?')) return; rList.splice(aktifRiwayatIdx, 1); simpanRiwayat(rList); elById('modal-aksi-riwayat')?.classList.remove('show'); refreshSemuaLaporan(); });

elById('btn-print-action')?.addEventListener('click', () => window.print());
elById('btn-modal-cetak-struk')?.addEventListener('click', () => prosesCetakStrukObj(transaksiTerakhir));
elById('btn-modal-bagikan-struk')?.addEventListener('click', () => bagikanStrukWAJpgDanTeks(transaksiTerakhir));
elById('btn-preview-cetak')?.addEventListener('click', () => prosesCetakStrukObj(ambilRiwayat()[aktifRiwayatIdx]));
elById('btn-preview-share')?.addEventListener('click', () => bagikanStrukWAJpgDanTeks(ambilRiwayat()[aktifRiwayatIdx]));

/* --- [BLOK: BACKUP] --- */
function muatProfilToko() { const p = JSON.parse(localStorage.getItem('profilToko')) || { nama: 'CSOSDP', alamat: '', footer: '' }; if (elById('set-nama-toko')) elById('set-nama-toko').value = p.nama; if (elById('set-alamat-toko')) elById('set-alamat-toko').value = p.alamat; if (elById('set-footer-struk')) elById('set-footer-struk').value = p.footer; const h = document.querySelector('.nama-toko h2'); if (h) h.innerText = p.nama; }
elById('form-pengaturan-toko')?.addEventListener('submit', e => { e.preventDefault(); localStorage.setItem('profilToko', JSON.stringify({ nama: elById('set-nama-toko').value, alamat: elById('set-alamat-toko').value, footer: elById('set-footer-struk').value })); muatProfilToko(); alert('Profil toko tersimpan.'); });
elById('btn-backup-json')?.addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ dataProduk: daftarProduk, dataRiwayat: ambilRiwayat(), dataUtang: ambilUtang(), profilToko: JSON.parse(localStorage.getItem('profilToko')) || null }, null, 2)], { type: 'application/json' })); a.download = `backup-csosdp-${new Date().toISOString().slice(0, 10)}.json`; a.click(); });
const inpRestore = elById('input-restore-json');
elById('btn-restore-json')?.addEventListener('click', () => { if (inpRestore) { inpRestore.value = ''; inpRestore.click(); } });
inpRestore?.addEventListener('change', function() { const f = this.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = ev => { try { const d = JSON.parse(ev.target.result); if (Array.isArray(d.dataProduk)) localStorage.setItem('dataProduk', JSON.stringify(d.dataProduk)); if (Array.isArray(d.dataRiwayat)) localStorage.setItem('dataRiwayat', JSON.stringify(d.dataRiwayat)); if (Array.isArray(d.dataUtang)) localStorage.setItem('dataUtang', JSON.stringify(d.dataUtang)); if (d.profilToko) localStorage.setItem('profilToko', JSON.stringify(d.profilToko)); location.reload(); } catch (_) { alert('File JSON rusak.'); } }; r.readAsText(f); });
elById('btn-reset-pabrik')?.addEventListener('click', () => { if (confirm('HAPUS SEMUA DATA?') && prompt('Ketik "HAPUS":') === 'HAPUS') { localStorage.clear(); location.reload(); } });

/* --- [BLOK: STATUS-KONEKSI] --- */
function sinkronStatusKasir() {
  const wrap = document.querySelector('.status-kasir'); if (!wrap) return;
  const isOnline = navigator.onLine, teksNode = Array.from(wrap.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
  if (isOnline) { wrap.classList.remove('offline'); if (teksNode) teksNode.textContent = ' Kasir Siap'; else wrap.append(' Kasir Siap'); }
  else { wrap.classList.add('offline'); if (teksNode) teksNode.textContent = ' Mode Offline'; else wrap.append(' Mode Offline'); }
}
window.addEventListener('online', sinkronStatusKasir);
window.addEventListener('offline', sinkronStatusKasir);

/* --- [BLOK: SEARCH-PLUS-INLINE] --- */
function pindahkanTombolKilatKePencarian() {
  const cardTop = document.querySelector('#halaman-kasir .card-kasir-top'), searchWrap = cardTop?.querySelector('.search-box-wrap'), btnAsli = cardTop?.querySelector('#btn-buka-pilihan-kilat');
  if (!cardTop || !searchWrap || !btnAsli) return;
  let row = cardTop.querySelector('.search-row-inline');
  if (!row) { row = document.createElement('div'); row.className = 'search-row-inline'; searchWrap.parentNode.insertBefore(row, searchWrap); row.appendChild(searchWrap); }
  if (!row.querySelector('#btn-kilat-search-inline')) {
    const btnInline = document.createElement('button'); btnInline.type = 'button'; btnInline.id = 'btn-kilat-search-inline'; btnInline.className = 'btn-kilat-search'; btnInline.title = 'Tambah Produk Kilat'; btnInline.setAttribute('aria-label', 'Tambah Produk Kilat'); btnInline.innerHTML = '<i class="fa-solid fa-plus"></i>';
    btnInline.addEventListener('click', (e) => { e.preventDefault(); elById('modal-pilihan-kilat')?.classList.add('show'); dorongStateHistori(); });
    row.appendChild(btnInline);
  }
}

/* --- [BLOK: SCAN-IN-SEARCH] --- */
let scannerKasirInstance = null, sedangScanKasir = false, targetScanInputId = null;
function pastikanModalScanKasir() {
  if (elById('modal-scan-barcode')) return;
  const modal = document.createElement('div'); modal.id = 'modal-scan-barcode'; modal.className = 'modal-overlay';
  modal.innerHTML = `<div class="modal-box"><div class="kasir-top-head"><h3>Scan Barcode / QR</h3><button type="button" class="header-icon-btn" id="btn-tutup-scan-barcode" aria-label="Tutup"><i class="fa-solid fa-xmark"></i></button></div><div id="reader-scan-kasir" class="scan-reader-box"></div><p id="status-scan-kasir" style="font-size:0.84rem; color:#64748b; margin:0 0 8px;">Arahkan kamera ke barcode atau QR produk.</p><div class="row-gap"><input type="text" id="input-kode-scan-manual" class="input-field" placeholder="Atau ketik / paste SKU lalu tekan Cari" style="margin-bottom:0; flex:1;"><button type="button" class="btn-primary-sm" id="btn-cari-kode-manual">Cari</button></div></div>`;
  document.body.appendChild(modal);
  elById('btn-tutup-scan-barcode')?.addEventListener('click', tutupModalScanKasir);
  elById('btn-cari-kode-manual')?.addEventListener('click', () => { const kode = (elById('input-kode-scan-manual')?.value || '').trim(); if (kode) prosesHasilScanKasir(kode); });
}
function prosesHasilScanKasir(kodeMentah) {
  const kode = String(kodeMentah || '').trim(); if (!kode) return;
  if (targetScanInputId) { const targetEl = elById(targetScanInputId); targetScanInputId = null; tutupModalScanKasir(); if (targetEl) { targetEl.value = kode; targetEl.dispatchEvent(new Event('input', { bubbles: true })); if (navigator.vibrate) navigator.vibrate(60); } return; }
  const idx = daftarProduk.findIndex(p => String(p.kode || '').toLowerCase() === kode.toLowerCase());
  tutupModalScanKasir();
  if (idx > -1) { tambahKeKeranjangByIndeks(idx); if (navigator.vibrate) navigator.vibrate(60); }
  else { const inp = elById('cari-produk-kasir'); if (inp) { inp.value = kode; kataKunciKasir = kode; elById('btn-clear-cari-kasir')?.classList.add('show'); renderDaftarProduk(); } alert(`SKU "${kode}" belum ada di katalog. Hasil pencarian difilter.`); }
}
async function bukaModalScanKasir() {
  pastikanModalScanKasir(); const modal = elById('modal-scan-barcode'), statusEl = elById('status-scan-kasir'), inpManual = elById('input-kode-scan-manual');
  if (inpManual) inpManual.value = ''; if (!modal) return; modal.classList.add('show'); dorongStateHistori();
  if (typeof Html5Qrcode !== 'function') { if (statusEl) statusEl.textContent = 'Library kamera tidak termuat. Masukkan kode SKU manual di bawah.'; return; }
  try {
    sedangScanKasir = true; scannerKasirInstance = new Html5Qrcode('reader-scan-kasir');
    await scannerKasirInstance.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 230, height: 140 } }, (decodedText) => { if (!sedangScanKasir) return; sedangScanKasir = false; prosesHasilScanKasir(decodedText); }, () => {});
    if (statusEl) statusEl.textContent = 'Kamera aktif. Arahkan ke barcode / QR.';
  } catch (_) { sedangScanKasir = false; if (statusEl) statusEl.textContent = 'Kamera tidak dapat diakses (cek izin/HTTPS). Pakai input SKU manual.'; }
}
async function tutupModalScanKasir() {
  sedangScanKasir = false; targetScanInputId = null;
  if (scannerKasirInstance) { try { await scannerKasirInstance.stop(); await scannerKasirInstance.clear(); } catch (_) {} scannerKasirInstance = null; }
  elById('modal-scan-barcode')?.classList.remove('show');
}
function pasangTombolScanDiPencarian() {
  const searchWrap = document.querySelector('#halaman-kasir .search-box-wrap'); if (!searchWrap || searchWrap.querySelector('#btn-scan-search-kasir')) return;
  const btnScan = document.createElement('button'); btnScan.type = 'button'; btnScan.id = 'btn-scan-search-kasir'; btnScan.className = 'btn-scan-search'; btnScan.title = 'Scan Barcode / QR'; btnScan.setAttribute('aria-label', 'Scan Barcode / QR'); btnScan.innerHTML = '<i class="fa-solid fa-barcode"></i>';
  btnScan.addEventListener('click', (e) => { e.preventDefault(); targetScanInputId = null; bukaModalScanKasir(); });
  searchWrap.appendChild(btnScan);
}

/* --- [BLOK: SKU-AUTO-SCAN-FORM] --- */
function pasangAksiSkuFormProduk() {
  const inpBarcode = elById('input-barcode'), btnAuto = elById('btn-buat-barcode'), formProduk = elById('form-produk'); if (!inpBarcode || !btnAuto || !formProduk) return;
  let row = formProduk.querySelector('.sku-actions-row');
  if (!row) { row = document.createElement('div'); row.className = 'sku-actions-row'; inpBarcode.insertAdjacentElement('afterend', row); }
  if (btnAuto.parentElement !== row) row.appendChild(btnAuto);
  btnAuto.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Auto';
  if (!row.querySelector('#btn-scan-produk-form')) {
    const btnScan = document.createElement('button'); btnScan.type = 'button'; btnScan.id = 'btn-scan-produk-form'; btnScan.innerHTML = '<i class="fa-solid fa-barcode"></i> Scan';
    btnScan.addEventListener('click', (e) => { e.preventDefault(); targetScanInputId = 'input-barcode'; bukaModalScanKasir(); });
    row.appendChild(btnScan);
  }
}

rapikanFormEditRiwayat();
muatProfilToko();
pindahkanTombolKilatKePencarian();
pasangTombolScanDiPencarian();
pasangAksiSkuFormProduk();
sinkronStatusKasir();
renderDaftarProduk();
perbaruiTampilanKeranjang();
pastikanElemenFilterTanggal('dasbor-section-filter');
renderDasbor();
renderDaftarUtang();
sinkronFormKredit();
sinkronDigital();
initNavigasiHistory();