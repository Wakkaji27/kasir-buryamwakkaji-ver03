// GANTI DENGAN URL WEB APP GOOGLE APPS SCRIPT ANDA
const API_URL = 'https://script.google.com/macros/s/AKfycbw6JUnvuAMGFkgSzHyfjGoKoyNC6IaMPrWMbMPM5i48NYrbc2le0sxcg0xIzylgnnuUhA/exec';

let menuList = [];
let isMenuOrderDirty = false;
let draggedMenuIndex = null;

let cart = [];
let transaksiList = [];
let staffList = [];
let pinResolveCallback = null;

// State Metode Pembayaran: 'tunai' | 'nontunai' | 'gabungan'
let paymentMode = 'tunai';

// ==========================================
// STATE BLUETOOTH PRINTER (WEB BLUETOOTH)
// ==========================================
let btDevice = null;
let btCharacteristic = null;

const THERMAL_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455'
];

document.addEventListener('DOMContentLoaded', () => {
  initDateTime();
  loadSavedAdmin();
  setupEventListeners();
  setPaymentMode('tunai');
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
  document.querySelectorAll('.tab-btn, .bnav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tabId);
  });
  document.querySelectorAll('.tab-content').forEach(c => {
    c.classList.toggle('active', c.id === tabId);
  });
  updateMobileCartBar();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==========================================
// EVENT LISTENERS
// ==========================================
function setupEventListeners() {
  // Koneksi Bluetooth
  document.getElementById('btn-connect-bt').addEventListener('click', toggleBluetoothPrinter);
  document.getElementById('btn-test-print').addEventListener('click', handleTestPrint);

  // Tab Navigation
  document.querySelectorAll('.tab-btn, .bnav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Floating Cart Jump Button
  document.getElementById('btn-jump-cart').addEventListener('click', () => {
    document.getElementById('cart-section').scrollIntoView({ behavior: 'smooth' });
  });

  // Pintasan "+ Menu"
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
    document.getElementById('discount-value').value = '';
    document.getElementById('input-bayar-tunai').value = '';
    document.getElementById('input-bayar-nontunai').value = '';
    renderCart();
  });

  // Diskon Listeners
  document.getElementById('discount-type').addEventListener('change', updateTotalsAndPayment);
  document.getElementById('discount-value').addEventListener('input', updateTotalsAndPayment);

  // Metode Pembayaran Listeners
  document.querySelectorAll('.pay-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => setPaymentMode(btn.dataset.mode));
  });

  document.getElementById('btn-uang-pas').addEventListener('click', () => {
    if (paymentMode !== 'tunai') return;
    const { grandTotal } = calculateOrderSummary();
    document.getElementById('input-bayar-tunai').value = grandTotal;
    updateTotalsAndPayment();
  });

  document.getElementById('input-bayar-tunai').addEventListener('input', updateTotalsAndPayment);
  document.getElementById('input-bayar-nontunai').addEventListener('input', updateTotalsAndPayment);
  document.getElementById('nontunai-channel').addEventListener('change', updateTotalsAndPayment);

  // Simpan & Cetak
  document.getElementById('btn-simpan-cetak').addEventListener('click', handleSimpanOrder);

  // Kelola Menu
  document.getElementById('form-tambah-menu').addEventListener('submit', handleTambahMenu);
  document.getElementById('btn-save-menu-order').addEventListener('click', handleSaveMenuOrder);
  document.getElementById('btn-close-edit-menu').addEventListener('click', closeEditMenuModal);
  document.getElementById('btn-cancel-edit-menu').addEventListener('click', closeEditMenuModal);
  document.getElementById('form-edit-menu').addEventListener('submit', handleUpdateMenu);

  // Registrasi Staff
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
// DRIVER WEB BLUETOOTH THERMAL 58MM (ESC/POS)
// ==========================================
function updateBtStatusUI(connected, deviceName = '') {
  const btn = document.getElementById('btn-connect-bt');
  const label = document.getElementById('bt-label');
  if (connected) {
    btn.classList.remove('disconnected');
    btn.classList.add('connected');
    label.textContent = `🖨️ ${deviceName || 'BT Aktif'}`;
  } else {
    btn.classList.remove('connected');
    btn.classList.add('disconnected');
    label.textContent = '🖨️ Konek BT';
  }
}

async function toggleBluetoothPrinter() {
  if (!navigator.bluetooth) {
    alert('Browser ini tidak mendukung Web Bluetooth. Gunakan Google Chrome di Android.');
    return;
  }

  if (btDevice && btDevice.gatt.connected) {
    if (confirm(`Putuskan koneksi dari printer "${btDevice.name}"?`)) {
      btDevice.gatt.disconnect();
      btCharacteristic = null;
      updateBtStatusUI(false);
    }
    return;
  }

  try {
    btDevice = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: THERMAL_SERVICE_UUIDS
    });

    btDevice.addEventListener('gattserverdisconnected', () => {
      btCharacteristic = null;
      updateBtStatusUI(false);
    });

    showLoader(`Menghubungkan ke ${btDevice.name || 'Printer'}...`);
    const server = await btDevice.gatt.connect();
    const services = await server.getPrimaryServices();

    let foundChar = null;
    for (const service of services) {
      const characteristics = await service.getCharacteristics();
      for (const char of characteristics) {
        if (char.properties.write || char.properties.writeWithoutResponse) {
          foundChar = char;
          break;
        }
      }
      if (foundChar) break;
    }

    hideLoader();

    if (!foundChar) {
      alert('Karakteristik cetak tidak ditemukan pada perangkat Bluetooth ini.');
      btDevice.gatt.disconnect();
      return;
    }

    btCharacteristic = foundChar;
    updateBtStatusUI(true, btDevice.name);
    alert(`Berhasil terhubung ke printer: ${btDevice.name || 'Printer Thermal'}`);
  } catch (err) {
    hideLoader();
    if (err.name !== 'NotFoundError') {
      alert('Gagal menghubungkan Bluetooth: ' + err.message);
    }
  }
}

function formatTwoCols(left, right, width = 32) {
  const l = String(left);
  const r = String(right);
  const space = width - l.length - r.length;
  if (space <= 0) {
    return l.substring(0, width - r.length - 1) + ' ' + r;
  }
  return l + ' '.repeat(space) + r;
}

function buildEscPosBytes(data) {
  const encoder = new TextEncoder();
  const ESC = '\x1B';
  const GS = '\x1D';

  const INIT = ESC + '@';
  const ALIGN_CENTER = ESC + 'a\x01';
  const ALIGN_LEFT = ESC + 'a\x00';
  const BOLD_ON = ESC + 'E\x01';
  const BOLD_OFF = ESC + 'E\x00';
  const DOUBLE_HEIGHT = GS + '!\x01';
  const NORMAL_SIZE = GS + '!\x00';

  let out = INIT;
  out += ALIGN_CENTER + BOLD_ON + DOUBLE_HEIGHT;
  out += 'BUBUR AYAM WAK KAJI\n';
  out += NORMAL_SIZE + BOLD_OFF;
  out += 'Spesialis Bubur Ayam Gurih\n';
  out += '================================\n';

  out += ALIGN_LEFT;
  out += `Order ID : #${data.orderId}\n`;
  out += `Waktu    : ${data.tanggal} ${data.jam}\n`;
  out += `Tipe     : ${data.type}\n`;
  out += `Kasir    : ${data.admin}\n`;
  out += '--------------------------------\n';

  data.items.forEach(i => {
    out += `${i.menu}\n`;
    const left = `${i.jumlah} x ${Number(i.harga).toLocaleString('id-ID')}`;
    const right = (i.jumlah * i.harga).toLocaleString('id-ID');
    out += formatTwoCols(left, right) + '\n';
    if (i.note) {
      out += ` * ${i.note}\n`;
    }
  });

  out += '--------------------------------\n';
  out += formatTwoCols('SUBTOTAL', formatRupiah(data.subtotal)) + '\n';
  if (data.diskonNominal > 0) {
    out += formatTwoCols('DISKON', '-' + formatRupiah(data.diskonNominal)) + '\n';
  }
  out += BOLD_ON;
  out += formatTwoCols('TOTAL', formatRupiah(data.total)) + '\n';
  out += BOLD_OFF;
  out += '--------------------------------\n';

  // Rincian Pembayaran Tunai & Non Tunai
  if (data.bayarNonTunai > 0) {
    out += formatTwoCols(`NON TUNAI (${data.channelNonTunai})`, formatRupiah(data.bayarNonTunai)) + '\n';
  }
  if (data.bayarTunai > 0 || data.bayarNonTunai === 0) {
    out += formatTwoCols('TUNAI', formatRupiah(data.bayarTunai)) + '\n';
  }
  out += formatTwoCols('KEMBALI', formatRupiah(data.kembali)) + '\n';

  out += ALIGN_CENTER;
  out += '================================\n';
  out += 'Terima Kasih Atas Kunjungan Anda\n';
  out += 'Selamat Menikmati!\n\n\n\n';

  return encoder.encode(out);
}

async function printViaBluetooth(data) {
  if (!btCharacteristic || !btDevice || !btDevice.gatt.connected) {
    return false;
  }

  try {
    const bytes = buildEscPosBytes(data);
    const chunkSize = 100;

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (btCharacteristic.properties.writeWithoutResponse) {
        await btCharacteristic.writeValueWithoutResponse(chunk);
      } else {
        await btCharacteristic.writeValue(chunk);
      }
      await new Promise(resolve => setTimeout(resolve, 35));
    }
    return true;
  } catch (err) {
    console.error('Bluetooth print error:', err);
    alert('Gagal mencetak lewat Bluetooth, beralih ke cetak browser: ' + err.message);
    return false;
  }
}

async function handleTestPrint() {
  const sampleData = {
    orderId: 'TEST',
    tanggal: document.getElementById('input-tanggal').value,
    jam: document.getElementById('input-jam').value,
    type: 'Offline',
    admin: document.getElementById('input-admin').value || 'KASIR',
    items: [
      { menu: 'Bubur Ayam Spesial', harga: 15000, jumlah: 1, note: 'Pedas, tanpa seledri' },
      { menu: 'Bubur Ayam Spesial', harga: 15000, jumlah: 1, note: 'Tidak pedas' }
    ],
    subtotal: 30000,
    diskonNominal: 3000,
    total: 27000,
    channelNonTunai: 'QRIS',
    bayarNonTunai: 20000,
    bayarTunai: 10000,
    kembali: 3000
  };
  await cetakStrukThermal(sampleData);
}

// ==========================================
// MODAL OTORISASI MANAJER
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
// API CALLS
// ==========================================
async function fetchMenu(withLoader = true) {
  if (withLoader) showLoader('Memuat daftar menu...');
  try {
    const res = await fetch(`${API_URL}?action=getMenu`);
    const json = await res.json();
    if (json.status === 'success') {
      menuList = json.data;
      isMenuOrderDirty = false;
      document.getElementById('btn-save-menu-order').classList.add('hidden');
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
// KELOLA MENU & STAFF
// ==========================================
function renderManageMenuTable(items) {
  const tbody = document.getElementById('manage-menu-tbody');
  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Belum ada menu.</td></tr>';
    return;
  }

  tbody.innerHTML = items.map((m, idx) => `
    <tr draggable="true"
        ondragstart="handleMenuDragStart(event, ${idx})"
        ondragover="handleMenuDragOver(event)"
        ondrop="handleMenuDrop(event, ${idx})"
        ondragend="handleMenuDragEnd(event)">
      <td>
        <div style="display:flex; align-items:center; gap:3px;">
          <span class="drag-handle" title="Seret untuk menggeser">☰</span>
          <button type="button" class="btn-icon btn-order" onclick="moveMenuPosition(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
          <button type="button" class="btn-icon btn-order" onclick="moveMenuPosition(${idx}, 1)" ${idx === items.length - 1 ? 'disabled' : ''}>⬇️</button>
        </div>
      </td>
      <td>
        <strong>${m.menu}</strong><br>
        <small style="color: var(--primary-dark); font-weight:600;">${formatRupiah(m.harga)}</small>
      </td>
      <td>
        <div style="display:flex; gap:4px;">
          <button type="button" class="btn-icon btn-edit" onclick="openEditMenuModal(${idx})">✏️</button>
          <button type="button" class="btn-icon btn-del" onclick="handleHapusMenu(${m.rowNumber}, '${m.menu.replace(/'/g, "\\'")}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function moveMenuPosition(index, direction) {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= menuList.length) return;

  const temp = menuList[index];
  menuList[index] = menuList[targetIndex];
  menuList[targetIndex] = temp;

  markMenuOrderChanged();
}

function handleMenuDragStart(e, index) {
  draggedMenuIndex = index;
  e.currentTarget.classList.add('dragging');
}

function handleMenuDragOver(e) {
  e.preventDefault();
}

function handleMenuDrop(e, targetIndex) {
  e.preventDefault();
  if (draggedMenuIndex === null || draggedMenuIndex === targetIndex) return;

  const movedItem = menuList.splice(draggedMenuIndex, 1)[0];
  menuList.splice(targetIndex, 0, movedItem);
  draggedMenuIndex = null;

  markMenuOrderChanged();
}

function handleMenuDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
}

function markMenuOrderChanged() {
  isMenuOrderDirty = true;
  document.getElementById('btn-save-menu-order').classList.remove('hidden');
  renderManageMenuTable(menuList);
  renderMenu(menuList);
}

async function handleSaveMenuOrder() {
  if (!isMenuOrderDirty) return;

  const managerPin = await requestManagerAuthorization('Simpan Perubahan Urutan Menu');
  if (!managerPin) return;

  showLoader('Menyimpan urutan menu...');
  try {
    const res = await postToGas({
      action: 'reorderMenu',
      items: menuList,
      managerPin
    });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') fetchMenu(true);
  } catch (err) {
    hideLoader();
    alert('Error: ' + err.message);
  }
}

function openEditMenuModal(index) {
  const item = menuList[index];
  if (!item) return;

  document.getElementById('edit-menu-rowNumber').value = item.rowNumber;
  document.getElementById('edit-menu-name').value = item.menu;
  document.getElementById('edit-menu-price').value = item.harga;
  document.getElementById('modal-edit-menu').classList.remove('hidden');
}

function closeEditMenuModal() {
  document.getElementById('modal-edit-menu').classList.add('hidden');
}

async function handleUpdateMenu(e) {
  e.preventDefault();
  const rowNumber = Number(document.getElementById('edit-menu-rowNumber').value);
  const newName = document.getElementById('edit-menu-name').value.trim();
  const newPrice = Number(document.getElementById('edit-menu-price').value);

  if (!newName || newPrice <= 0) return alert('Isi nama menu dan harga yang valid!');

  closeEditMenuModal();
  const managerPin = await requestManagerAuthorization(`Ubah Menu menjadi "${newName}"`);
  if (!managerPin) return;

  showLoader('Memperbarui menu...');
  try {
    const res = await postToGas({
      action: 'updateMenu',
      data: { rowNumber, menu: newName, harga: newPrice },
      managerPin
    });
    hideLoader();
    alert(res.message);
    if (res.status === 'success') fetchMenu(true);
  } catch (err) {
    hideLoader();
    alert('Error: ' + err.message);
  }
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
    if (res.status === 'success') fetchMenu(true);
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
// RENDER & LOGIKA KERANJANG (TIAP ITEM TERPISAH + NOTE INDIVIDUAL)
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

// Setiap klik menambah item baris baru agar keterangan bisa berbeda walau menu sama
function addToCart(menu, harga) {
  cart.push({
    uid: Date.now() + Math.random(),
    menu,
    harga,
    jumlah: 1,
    note: ''
  });
  renderCart();
}

function updateQty(index, delta) {
  cart[index].jumlah += delta;
  if (cart[index].jumlah <= 0) {
    cart.splice(index, 1);
  }
  renderCart();
}

function removeCartItem(index) {
  cart.splice(index, 1);
  renderCart();
}

function updateNote(index, val) {
  cart[index].note = val;
}

function updateMobileCartBar() {
  const bar = document.getElementById('mobile-cart-bar');
  const isKasirTabActive = document.getElementById('tab-kasir').classList.contains('active');

  if (!isKasirTabActive || cart.length === 0) {
    bar.classList.add('hidden');
    return;
  }

  const totalItems = cart.reduce((sum, item) => sum + item.jumlah, 0);
  const { grandTotal } = calculateOrderSummary();

  document.getElementById('mcb-count').textContent = `${totalItems} Porsi (${cart.length} Baris)`;
  document.getElementById('mcb-total').textContent = formatRupiah(grandTotal);
  bar.classList.remove('hidden');
}

function renderCart() {
  const container = document.getElementById('cart-items');
  if (cart.length === 0) {
    container.innerHTML = '<p class="empty-msg">Belum ada menu dipilih.</p>';
    updateTotalsAndPayment();
    updateMobileCartBar();
    return;
  }

  container.innerHTML = cart.map((item, idx) => {
    const lineTotal = item.harga * item.jumlah;
    return `
      <div class="cart-item">
        <div class="cart-item-top">
          <div class="cart-item-title">
            <span class="item-index-badge">#${idx + 1}</span>
            <span>${item.menu}</span>
          </div>
          <span>${formatRupiah(lineTotal)}</span>
        </div>
        <div class="cart-item-controls">
          <button type="button" class="qty-btn" onclick="updateQty(${idx}, -1)">-</button>
          <span class="qty-val">${item.jumlah}</span>
          <button type="button" class="qty-btn" onclick="updateQty(${idx}, 1)">+</button>
          <input type="text" class="note-input" placeholder="Ket. item #${idx + 1} (pedas/tanpa bawang...)" 
                 value="${item.note.replace(/"/g, '&quot;')}" oninput="updateNote(${idx}, this.value)">
          <button type="button" class="btn-remove-item" onclick="removeCartItem(${idx})" title="Hapus baris">✕</button>
        </div>
      </div>
    `;
  }).join('');

  updateTotalsAndPayment();
  updateMobileCartBar();
}

// ==========================================
// DISKON & PEMBAYARAN (TUNAI, NON TUNAI, GABUNGAN)
// ==========================================
function setPaymentMode(mode) {
  paymentMode = mode;

  document.querySelectorAll('.pay-mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  const tunaiBox = document.getElementById('tunai-fields');
  const nonTunaiBox = document.getElementById('nontunai-fields');
  const uangPasBtn = document.getElementById('btn-uang-pas');

  if (mode === 'tunai') {
    tunaiBox.classList.remove('hidden');
    nonTunaiBox.classList.add('hidden');
    uangPasBtn.classList.remove('hidden'); // Uang Pas hanya aktif di Tunai
    document.getElementById('input-bayar-nontunai').value = '';
  } else if (mode === 'nontunai') {
    tunaiBox.classList.add('hidden');
    nonTunaiBox.classList.remove('hidden');
    uangPasBtn.classList.add('hidden'); // Tidak berlaku untuk Non Tunai
    document.getElementById('input-bayar-tunai').value = '';
  } else if (mode === 'gabungan') {
    tunaiBox.classList.remove('hidden');
    nonTunaiBox.classList.remove('hidden');
    uangPasBtn.classList.add('hidden'); // Tidak berlaku saat digabung Non Tunai
  }

  updateTotalsAndPayment();
}

function calculateOrderSummary() {
  const subtotal = cart.reduce((sum, item) => sum + (item.harga * item.jumlah), 0);
  const discType = document.getElementById('discount-type').value;
  const discRaw = Math.max(0, Number(document.getElementById('discount-value').value) || 0);

  let diskonNominal = 0;
  if (discType === 'percent') {
    const pct = Math.min(100, discRaw);
    diskonNominal = Math.round((subtotal * pct) / 100);
  } else {
    diskonNominal = Math.min(subtotal, discRaw);
  }

  const grandTotal = Math.max(0, subtotal - diskonNominal);

  const bayarTunai = (paymentMode === 'tunai' || paymentMode === 'gabungan')
    ? Math.max(0, Number(document.getElementById('input-bayar-tunai').value) || 0)
    : 0;

  const bayarNonTunai = (paymentMode === 'nontunai' || paymentMode === 'gabungan')
    ? Math.max(0, Number(document.getElementById('input-bayar-nontunai').value) || 0)
    : 0;

  const totalBayar = bayarTunai + bayarNonTunai;
  const selisih = totalBayar - grandTotal;

  return {
    subtotal,
    diskonNominal,
    grandTotal,
    bayarTunai,
    bayarNonTunai,
    totalBayar,
    selisih
  };
}

function updateTotalsAndPayment() {
  const summary = calculateOrderSummary();

  document.getElementById('cart-subtotal').textContent = formatRupiah(summary.subtotal);
  document.getElementById('cart-discount-amount').textContent = '- ' + formatRupiah(summary.diskonNominal);
  document.getElementById('cart-total').textContent = formatRupiah(summary.grandTotal);

  const statusLabel = document.getElementById('payment-status-label');
  const kembaliEl = document.getElementById('cart-kembali');

  if (summary.grandTotal === 0) {
    statusLabel.textContent = 'Kembalian:';
    kembaliEl.textContent = 'Rp 0';
    kembaliEl.className = 'text-success';
  } else if (summary.selisih < 0) {
    statusLabel.textContent = 'Kurang Bayar:';
    kembaliEl.textContent = formatRupiah(Math.abs(summary.selisih));
    kembaliEl.className = 'text-danger';
  } else {
    statusLabel.textContent = 'Kembalian:';
    kembaliEl.textContent = formatRupiah(summary.selisih);
    kembaliEl.className = 'text-success';
  }

  updateMobileCartBar();
}

async function handleSimpanOrder() {
  const admin = document.getElementById('input-admin').value.trim();
  const type = document.getElementById('input-type').value;
  const channelNonTunai = document.getElementById('nontunai-channel').value;
  const summary = calculateOrderSummary();

  if (cart.length === 0) return alert('Keranjang pesanan masih kosong!');
  if (!admin) return alert('Silakan pilih / isi Staff Kasir terlebih dahulu!');

  // Validasi nominal pembayaran
  if (paymentMode === 'nontunai' && summary.bayarNonTunai <= 0) {
    return alert(`Masukkan nominal pembayaran ${channelNonTunai}!`);
  }
  if (paymentMode === 'gabungan' && (summary.bayarNonTunai <= 0 || summary.bayarTunai <= 0)) {
    return alert('Untuk pembayaran Gabungan, isi nominal Non Tunai dan nominal Tunai!');
  }
  if (summary.totalBayar < summary.grandTotal) {
    return alert(`Pembayaran masih kurang ${formatRupiah(Math.abs(summary.selisih))}!`);
  }

  // Label metode bayar untuk disimpan ke Google Sheets
  let metodeBayarLabel = 'Tunai';
  if (paymentMode === 'nontunai') {
    metodeBayarLabel = `${channelNonTunai} (${formatRupiah(summary.bayarNonTunai)})`;
  } else if (paymentMode === 'gabungan') {
    metodeBayarLabel = `Gabungan: ${channelNonTunai} ${formatRupiah(summary.bayarNonTunai)} + Tunai ${formatRupiah(summary.bayarTunai)}`;
  }

  localStorage.setItem('wakkaji_admin', admin);
  initDateTime();

  const orderData = {
    admin,
    tanggal: document.getElementById('input-tanggal').value,
    jam: document.getElementById('input-jam').value,
    type,
    diskonNominal: summary.diskonNominal,
    metodeBayar: metodeBayarLabel,
    items: cart
  };

  showLoader('Menyimpan transaksi...');
  try {
    const res = await postToGas({ action: 'simpanOrder', data: orderData });
    hideLoader();

    if (res.status === 'success') {
      await cetakStrukThermal({
        orderId: res.orderId,
        tanggal: orderData.tanggal,
        jam: orderData.jam,
        type: orderData.type,
        admin: orderData.admin,
        items: cart,
        subtotal: summary.subtotal,
        diskonNominal: summary.diskonNominal,
        total: summary.grandTotal,
        channelNonTunai,
        bayarNonTunai: summary.bayarNonTunai,
        bayarTunai: summary.bayarTunai,
        kembali: Math.max(0, summary.selisih)
      });

      cart = [];
      document.getElementById('discount-value').value = '';
      document.getElementById('input-bayar-tunai').value = '';
      document.getElementById('input-bayar-nontunai').value = '';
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
    tbody.innerHTML = '<tr><td colspan="12" style="text-align:center;">Tidak ada data transaksi.</td></tr>';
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
      <td>${t.diskon > 0 ? '-' + formatRupiah(t.diskon) : '-'}</td>
      <td><small>${t.metodeBayar || 'Tunai'}</small></td>
      <td>${t.note || '-'}</td>
      <td>${t.type}</td>
      <td>${t.admin}</td>
      <td>
        <div style="display:flex; gap:4px;">
          <button class="btn-icon btn-print" title="Cetak Ulang" onclick="reprintOrder('${t.orderId}')">🖨️</button>
          <button class="btn-icon btn-edit" title="Edit (PIN Manajer)" onclick="openEditModal(${t.rowNumber})">✏️</button>
          <button class="btn-icon btn-del" title="Hapus (PIN Manajer)" onclick="deleteRow(${t.rowNumber}, '${t.orderId}')">🗑️</button>
        </div>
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
  document.getElementById('edit-diskon').value = item.diskon || 0;
  document.getElementById('edit-metode').value = item.metodeBayar || 'Tunai';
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
    diskon: document.getElementById('edit-diskon').value,
    metodeBayar: document.getElementById('edit-metode').value,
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
// CETAK STRUK (BLUETOOTH -> FALLBACK BROWSER)
// ==========================================
async function reprintOrder(orderId) {
  const orderItems = transaksiList.filter(t => String(t.orderId) === String(orderId));
  if (orderItems.length === 0) return;

  const first = orderItems[0];
  const subtotal = orderItems.reduce((sum, i) => sum + Number(i.total), 0);
  const diskonNominal = orderItems.reduce((sum, i) => sum + Number(i.diskon || 0), 0);
  const grandTotal = Math.max(0, subtotal - diskonNominal);

  await cetakStrukThermal({
    orderId: first.orderId,
    tanggal: first.tanggal,
    jam: first.jam,
    type: first.type,
    admin: first.admin,
    items: orderItems,
    subtotal,
    diskonNominal,
    total: grandTotal,
    channelNonTunai: first.metodeBayar || 'Tunai',
    bayarNonTunai: 0,
    bayarTunai: grandTotal,
    kembali: 0
  });
}

async function cetakStrukThermal(data) {
  if (btCharacteristic && btDevice && btDevice.gatt.connected) {
    const printedViaBt = await printViaBluetooth(data);
    if (printedViaBt) return;
  }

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
  document.getElementById('rec-subtotal').textContent = formatRupiah(data.subtotal);

  const discLine = document.getElementById('rec-discount-line');
  if (data.diskonNominal > 0) {
    discLine.style.display = 'flex';
    document.getElementById('rec-discount').textContent = '- ' + formatRupiah(data.diskonNominal);
  } else {
    discLine.style.display = 'none';
  }

  document.getElementById('rec-total').textContent = formatRupiah(data.total);

  let payHtml = '';
  if (data.bayarNonTunai > 0) {
    payHtml += `<div class="rec-line"><span>NON TUNAI (${data.channelNonTunai})</span><span>${formatRupiah(data.bayarNonTunai)}</span></div>`;
  }
  if (data.bayarTunai > 0 || data.bayarNonTunai === 0) {
    payHtml += `<div class="rec-line"><span>TUNAI</span><span>${formatRupiah(data.bayarTunai)}</span></div>`;
  }
  document.getElementById('rec-payment-lines').innerHTML = payHtml;
  document.getElementById('rec-kembali').textContent = formatRupiah(data.kembali);

  setTimeout(() => {
    window.print();
  }, 200);
}
