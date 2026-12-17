// GANTI DENGAN URL WEB APP GOOGLE APPS SCRIPT ANDA
const API_URL = 'https://script.google.com/macros/s/AKfycbwM5SwaipBJ7z7JBE8OEYUXIeMYLPpbEhN5aWOY9Z6YSEkfrrs0whjBr4T3D8VmbDf7LA/exec';

let menuList = [];
let cart = [];
let transaksiList = [];
let staffList = [];

// State untuk Promise Modal Otorisasi PIN Manajer
let pinResolveCallback = null;

document.addEventListener('DOMContentLoaded', () => {
  initDateTime();
  loadSavedAdmin();
  setupEventListeners();
  fetchAllInitialData();
});

async function fetchAllInitialData() {
  showLoader('Menghubungkan ke server...');
  try {
    await Promise.all([
      fetchMenu(false),
      fetchTransaksi(false),
      fetchStaff(false)
    ]);
  } finally {
    hideLoader();
  }
}

function initDateTime() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');

  document.getElementById('input-tanggal').value = `${yyyy}-${mm}-${dd}`;
  document.getElementById('input-jam').value = `${hh}:${min}`;
}

function loadSavedAdmin() {
  const savedAdmin = localStorage.getItem('wakkaji_admin');
  if (savedAdmin) {
    document.getElementById('input-admin').value = savedAdmin;
  }
}

function showLoader(text = 'Memproses...') {
  document.getElementById('loader-text').textContent = text;
  document.getElementById('loader').classList.remove('hidden');
}

function hideLoader() {
  document.getElementById('loader').classList.add('hidden');
}

function formatRupiah(num) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-content').forEach(c => {
    c.classList.toggle('active', c.id === tabId);
  });
}

// ==========================================
// EVENT LISTENERS
// ==========================================
function setupEventListeners() {
  // Tab Navigation
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Tombol pintasan "+ Menu" di halaman Kasir
  document.getElementById('btn-quick-add-menu').addEventListener('click', () => {
    switchTab('tab-kelola');
    document.getElementById('new-menu-name').focus();
  });

  // Search Menu
  document.getElementById('search-menu').addEventListener('input', (e) => {
    const keyword = e.target.value.toLowerCase();
    const filtered = menuList.filter(m => m.menu.toLowerCase().includes(keyword));
    renderMenu(filtered);
  });

  // Search Transaksi
  document.getElementById('search-transaksi').addEventListener('input', (e) => {
    const keyword = e.target.value.toLowerCase();
    const filtered = transaksiList.filter(t =>
      String(t.orderId).toLowerCase().includes(keyword) ||
      String(t.menu).toLowerCase().includes(keyword) ||
      String(t.admin).toLowerCase().includes(keyword)
    );
    renderTransaksi(filtered);
  });

  // Refresh Buttons
  document.getElementById('btn-refresh-menu').addEventListener('click', () => fetchMenu(true));
  document.getElementById('btn-refresh-transaksi').addEventListener('click', () => fetchTransaksi(true));

  // Clear Cart
  document.getElementById('btn-clear-cart').addEventListener('click', () => {
    cart = [];
    renderCart();
  });

  // Hitung Kembalian
  document.getElementById('input-bayar').addEventListener('input', updateKembalian);

  // Simpan & Cetak
  document.getElementById('btn-simpan-cetak').addEventListener('click', handleSimpanOrder);

  // Form Tambah Menu & Registrasi Staff
  document.getElementById('form-tambah-menu').addEventListener('submit', handleTambahMenu);
  document.getElementById('form-register-staff').addEventListener('submit', handleRegisterStaff);

  // Modal Edit Transaksi
  document.getElementById('btn-close-modal').addEventListener('click', closeEditModal);
  document.getElementById('btn-cancel-edit').addEventListener('click', closeEditModal);
  document.getElementById('form-edit').addEventListener('submit', handleUpdateTransaksi);

  // Modal PIN Manajer
  document.getElementById('btn-close-pin').addEventListener('click', () => resolvePinModal(null));
  document.getElementById('btn-cancel-pin').addEventListener('click', () => resolvePinModal(null));
  document.getElementById('form-manager-pin').addEventListener('submit', (e) => {
    e.preventDefault();
    const pin = document.getElementById('input-manager-pin').value.trim();
    if (!/^\d{6}$/.test(pin)) {
      alert('Masukkan tepat 6 digit angka password Manajer!');
      return;
    }
    resolvePinModal(pin);
  });
}

// ==========================================
// MODAL OTORISASI MANAJER (PROMISE)
// ==========================================
function requestManagerAuthorization(actionDescription) {
  return new Promise((resolve) => {
    pinResolveCallback = resolve;
    document.getElementById('pin-action-desc').textContent =
      `Tindakan "${actionDescription}" memerlukan persetujuan Manajer. Masukkan 6 digit password Manajer:`;
    const inputEl = document.getElementById('input-manager-pin');
    inputEl.value = '';
    document.getElementById('modal-manager-pin').classList.remove('hidden');
    setTimeout(() => inputEl.focus(), 100);
  });
}

function resolvePinModal(pinValue) {
  document.getElementById('modal-manager-pin').classList.add('hidden');
  if (pinResolveCallback) {
    const cb = pinResolveCallback;
    pinResolveCallback = null;
    cb(pinValue);
  }
}

// ==========================================
// API CALLS (GET & POST)
// ==========================================
async function fetchMenu(withLoader = true) {
  if (withLoader) showLoader('Memuat daftar menu...');
  try {
    const res = await fetch(`${API_URL}?action=getMenu`);
    const json = await res.json();
    if (json.status === 'success') {
      menuList = json.data;
      renderMenu(menuList);
      renderManageMenuTable(menuList);
    }
  } catch (err) {
    alert('Gagal memuat menu: ' + err.message);
  } finally {
    if (withLoader) hideLoader();
  }
}

async function fetchTransaksi(withLoader = true) {
  if (withLoader) showLoader('Memuat riwayat transaksi...');
  try {
    const res = await fetch(`${API_URL}?action=getTransaksi`);
    const json = await res.json();
    if (json.status === 'success') {
      transaksiList = json.data;
      renderTransaksi(transaksiList);
    }
  } catch (err) {
    alert('Gagal memuat transaksi: ' + err.message);
  } finally {
    if (withLoader) hideLoader();
  }
}

async function fetchStaff(withLoader = true) {
  if (withLoader) showLoader('Memuat data staff...');
  try {
    const res = await fetch(`${API_URL}?action=getStaff`);
    const json = await res.json();
    if (json.status === 'success') {
      staffList = json.data;
      renderStaffList(staffList);
    }
  } catch (err) {
    console.error('Gagal memuat staff:', err);
  } finally {
    if (withLoader) hideLoader();
  }
}

async function postToGas(payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return await res.json();
}

// ==========================================
// KELOLA MENU & STAFF (DENGAN OTORISASI)
// ==========================================
function renderManageMenuTable(items) {
  const tbody = document.getElementById('manage-menu-tbody');
  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Belum ada menu.</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(m => `
    <tr>
      <td><strong>${m.menu}</strong></td>
      <td>${formatRupiah(m.harga)}</td>
      <td>
        <button class="btn-del" onclick="handleHapusMenu(${m.rowNumber}, '${m.menu.replace(/'/g, "\\'")}')">🗑️ Hapus</button>
      </td>
    </tr>
  `).join('');
}

async function handleTambahMenu(e) {
  e.preventDefault();
  const menuName = document.getElementById('new-menu-name').value.trim();
  const menuPrice = Number(document.getElementById('new-menu-price').value);

  if (!menuName || menuPrice <= 0) return alert('Isi nama menu dan harga yang valid!');

  const managerPin = await requestManagerAuthorization(`Tambah Menu "${menuName}"`);
  if (!managerPin) return;

  showLoader('Menambahkan menu...');
  try {
    const res = await postToGas({
      action: 'tambahMenu',
      data: { menu: menuName, harga: menuPrice },
      managerPin
    });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') {
      document.getElementById('form-tambah-menu').reset();
      fetchMenu(true);
    }
  } catch (err) {
    hideLoader();
    alert('Error: ' + err.message);
  }
}

async function handleHapusMenu(rowNumber, menuName) {
  const managerPin = await requestManagerAuthorization(`Hapus Menu "${menuName}"`);
  if (!managerPin) return;

  showLoader('Menghapus menu...');
  try {
    const res = await postToGas({
      action: 'hapusMenu',
      rowNumber,
      managerPin
    });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') {
      fetchMenu(true);
    }
  } catch (err) {
    hideLoader();
    alert('Error: ' + err.message);
  }
}

function renderStaffList(items) {
  const tbody = document.getElementById('staff-tbody');
  const datalist = document.getElementById('staff-datalist');

  datalist.innerHTML = items.map(s => `<option value="${s.nama}">`).join('');

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="2" style="text-align:center;">Belum ada staff terdaftar. Daftarkan Manajer pertama Anda!</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(s => `
    <tr>
      <td><strong>${s.nama}</strong></td>
      <td>
        <span class="badge ${s.role === 'Manajer' ? 'badge-manajer' : 'badge-admin'}">
          ${s.role}
        </span>
      </td>
    </tr>
  `).join('');
}

async function handleRegisterStaff(e) {
  e.preventDefault();
  const nama = document.getElementById('reg-staff-nama').value.trim();
  const role = document.getElementById('reg-staff-role').value;
  const password = document.getElementById('reg-staff-pass').value.trim();

  if (!/^\d{6}$/.test(password)) {
    return alert('Password wajib berupa 6 digit angka!');
  }

  // Jika sudah ada Manajer terdaftar di sistem, minta otorisasi PIN Manajer yang sudah ada
  const hasExistingManager = staffList.some(s => s.role === 'Manajer');
  let managerPin = '';

  if (hasExistingManager) {
    managerPin = await requestManagerAuthorization(`Registrasi Staff Baru (${nama} - ${role})`);
    if (!managerPin) return;
  }

  showLoader('Mendaftarkan staff...');
  try {
    const res = await postToGas({
      action: 'registerStaff',
      data: { nama, role, password },
      managerPin
    });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') {
      document.getElementById('form-register-staff').reset();
      fetchStaff(true);
    }
  } catch (err) {
    hideLoader();
    alert('Error: ' + err.message);
  }
}

// ==========================================
// RENDER & LOGIKA KASIR POS
// ==========================================
function renderMenu(items) {
  const container = document.getElementById('menu-list');
  if (items.length === 0) {
    container.innerHTML = '<p class="empty-msg">Menu tidak ditemukan.</p>';
    return;
  }

  container.innerHTML = items.map(item => `
    <div class="menu-item" onclick="addToCart('${item.menu.replace(/'/g, "\\'")}', ${item.harga})">
      <h4>${item.menu}</h4>
      <p>${formatRupiah(item.harga)}</p>
    </div>
  `).join('');
}

function addToCart(menu, harga) {
  const existing = cart.find(i => i.menu === menu);
  if (existing) {
    existing.jumlah += 1;
  } else {
    cart.push({ menu, harga, jumlah: 1, note: '' });
  }
  renderCart();
}

function updateQty(index, delta) {
  cart[index].jumlah += delta;
  if (cart[index].jumlah <= 0) {
    cart.splice(index, 1);
  }
  renderCart();
}

function updateNote(index, val) {
  cart[index].note = val;
}

function renderCart() {
  const container = document.getElementById('cart-items');
  if (cart.length === 0) {
    container.innerHTML = '<p class="empty-msg">Belum ada menu dipilih.</p>';
    document.getElementById('cart-total').textContent = 'Rp 0';
    updateKembalian();
    return;
  }

  let total = 0;
  container.innerHTML = cart.map((item, idx) => {
    const subtotal = item.harga * item.jumlah;
    total += subtotal;
    return `
      <div class="cart-item">
        <div class="cart-item-top">
          <span>${item.menu}</span>
          <span>${formatRupiah(subtotal)}</span>
        </div>
        <div class="cart-item-controls">
          <button class="qty-btn" onclick="updateQty(${idx}, -1)">-</button>
          <span>${item.jumlah}</span>
          <button class="qty-btn" onclick="updateQty(${idx}, 1)">+</button>
          <input type="text" class="note-input" placeholder="Catatan (pedas/tanpa bawang)" 
                 value="${item.note}" oninput="updateNote(${idx}, this.value)">
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('cart-total').textContent = formatRupiah(total);
  updateKembalian();
}

function getCartTotal() {
  return cart.reduce((sum, item) => sum + (item.harga * item.jumlah), 0);
}

function updateKembalian() {
  const total = getCartTotal();
  const bayar = Number(document.getElementById('input-bayar').value) || 0;
  const kembali = bayar - total;
  document.getElementById('cart-kembali').textContent = formatRupiah(kembali > 0 ? kembali : 0);
}

async function handleSimpanOrder() {
  const admin = document.getElementById('input-admin').value.trim();
  const type = document.getElementById('input-type').value;
  const total = getCartTotal();
  const bayar = Number(document.getElementById('input-bayar').value) || total;

  if (cart.length === 0) return alert('Keranjang pesanan masih kosong!');
  if (!admin) return alert('Silakan pilih / isi Staff Kasir terlebih dahulu!');

  localStorage.setItem('wakkaji_admin', admin);
  initDateTime();

  const orderData = {
    admin,
    tanggal: document.getElementById('input-tanggal').value,
    jam: document.getElementById('input-jam').value,
    type,
    items: cart
  };

  showLoader('Menyimpan transaksi...');
  try {
    const res = await postToGas({ action: 'simpanOrder', data: orderData });
    hideLoader();

    if (res.status === 'success') {
      cetakStrukThermal({
        orderId: res.orderId,
        tanggal: orderData.tanggal,
        jam: orderData.jam,
        type: orderData.type,
        admin: orderData.admin,
        items: cart,
        total,
        bayar,
        kembali: Math.max(0, bayar - total)
      });

      cart = [];
      document.getElementById('input-bayar').value = '';
      renderCart();
      fetchTransaksi(false);
    } else {
      alert(res.message);
    }
  } catch (err) {
    hideLoader();
    alert('Error koneksi: ' + err.message);
  }
}

// ==========================================
// RENDER & CRUD RIWAYAT TRANSAKSI
// ==========================================
function renderTransaksi(items) {
  const tbody = document.getElementById('transaksi-tbody');
  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">Tidak ada data transaksi.</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(t => `
    <tr>
      <td><strong>#${t.orderId}</strong></td>
      <td>${t.tanggal}<br><small>${t.jam}</small></td>
      <td>${t.menu}</td>
      <td>${formatRupiah(t.harga)}</td>
      <td>${t.jumlah}</td>
      <td><strong>${formatRupiah(t.total)}</strong></td>
      <td>${t.note || '-'}</td>
      <td>${t.type}</td>
      <td>${t.admin}</td>
      <td>
        <button class="btn-print" title="Cetak Ulang Order" onclick="reprintOrder('${t.orderId}')">🖨️</button>
        <button class="btn-edit" title="Edit Baris (Butuh PIN Manajer)" onclick="openEditModal(${t.rowNumber})">✏️</button>
        <button class="btn-del" title="Hapus Baris (Butuh PIN Manajer)" onclick="deleteRow(${t.rowNumber}, '${t.orderId}')">🗑️</button>
      </td>
    </tr>
  `).join('');
}

function openEditModal(rowNumber) {
  const item = transaksiList.find(t => t.rowNumber === rowNumber);
  if (!item) return;

  document.getElementById('edit-rowNumber').value = item.rowNumber;
  document.getElementById('edit-orderId').value = item.orderId;
  document.getElementById('edit-admin').value = item.admin;
  document.getElementById('edit-tanggal').value = item.tanggal;
  document.getElementById('edit-jam').value = item.jam;
  document.getElementById('edit-menu').value = item.menu;
  document.getElementById('edit-harga').value = item.harga;
  document.getElementById('edit-jumlah').value = item.jumlah;
  document.getElementById('edit-type').value = item.type;
  document.getElementById('edit-note').value = item.note;

  document.getElementById('modal-edit').classList.remove('hidden');
}

function closeEditModal() {
  document.getElementById('modal-edit').classList.add('hidden');
}

async function handleUpdateTransaksi(e) {
  e.preventDefault();
  const formData = {
    rowNumber: document.getElementById('edit-rowNumber').value,
    orderId: document.getElementById('edit-orderId').value,
    admin: document.getElementById('edit-admin').value,
    tanggal: document.getElementById('edit-tanggal').value,
    jam: document.getElementById('edit-jam').value,
    menu: document.getElementById('edit-menu').value,
    harga: document.getElementById('edit-harga').value,
    jumlah: document.getElementById('edit-jumlah').value,
    type: document.getElementById('edit-type').value,
    note: document.getElementById('edit-note').value
  };

  closeEditModal();
  const managerPin = await requestManagerAuthorization(`Edit Transaksi Order #${formData.orderId}`);
  if (!managerPin) return;

  showLoader('Memperbarui data...');
  try {
    const res = await postToGas({ action: 'updateTransaksi', data: formData, managerPin });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') fetchTransaksi(true);
  } catch (err) {
    hideLoader();
    alert('Gagal update: ' + err.message);
  }
}

async function deleteRow(rowNumber, orderId) {
  const managerPin = await requestManagerAuthorization(`Hapus Data Transaksi Order #${orderId}`);
  if (!managerPin) return;

  showLoader('Menghapus item...');
  try {
    const res = await postToGas({ action: 'hapusTransaksi', rowNumber, managerPin });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') fetchTransaksi(true);
  } catch (err) {
    hideLoader();
    alert('Gagal menghapus: ' + err.message);
  }
}

// ==========================================
// CETAK THERMAL 58MM
// ==========================================
function reprintOrder(orderId) {
  const orderItems = transaksiList.filter(t => String(t.orderId) === String(orderId));
  if (orderItems.length === 0) return;

  const first = orderItems[0];
  const total = orderItems.reduce((sum, i) => sum + Number(i.total), 0);

  cetakStrukThermal({
    orderId: first.orderId,
    tanggal: first.tanggal,
    jam: first.jam,
    type: first.type,
    admin: first.admin,
    items: orderItems,
    total,
    bayar: total,
    kembali: 0
  });
}

function cetakStrukThermal(data) {
  document.getElementById('rec-order-id').textContent = `#${data.orderId}`;
  document.getElementById('rec-datetime').textContent = `${data.tanggal} ${data.jam}`;
  document.getElementById('rec-type').textContent = data.type;
  document.getElementById('rec-admin').textContent = data.admin;

  const itemsHtml = data.items.map(i => `
    <div class="rec-item">
      <div>${i.menu}</div>
      <div class="rec-line">
        <span>${i.jumlah} x ${Number(i.harga).toLocaleString('id-ID')}</span>
        <span>${(i.jumlah * i.harga).toLocaleString('id-ID')}</span>
      </div>
      ${i.note ? `<div class="rec-item-note">* ${i.note}</div>` : ''}
    </div>
  `).join('');

  document.getElementById('rec-items').innerHTML = itemsHtml;
  document.getElementById('rec-total').textContent = formatRupiah(data.total);
  document.getElementById('rec-bayar').textContent = formatRupiah(data.bayar);
  document.getElementById('rec-kembali').textContent = formatRupiah(data.kembali);

  setTimeout(() => {
    window.print();
  }, 200);
}