const SPREADSHEET_ID = '1Nqt8Jk4vLv343UBIwtAPCmR_V03LBgI7MYyIc9W8SLw';
const SHEET_TRANSAKSI = 'Transaksi';
const SHEET_MENU = 'Menu';
const SHEET_STAFF = 'Staff';

const EXPECTED_HEADERS = ['Order ID', 'Tanggal', 'Jam', 'Menu', 'Harga', 'Jumlah', 'Total', 'Note', 'Type', 'Admin'];
const STAFF_HEADERS = ['Nama Staff', 'Role', 'Password'];

// Endpoint GET untuk mengambil data Menu, Transaksi, dan Staff
function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : '';

  if (action === 'getMenu') {
    return createJsonResponse({ status: 'success', data: getMenuData() });
  }
  if (action === 'getTransaksi') {
    return createJsonResponse({ status: 'success', data: getTransaksiData() });
  }
  if (action === 'getStaff') {
    return createJsonResponse({ status: 'success', data: getStaffListPublic() });
  }

  return createJsonResponse({
    status: 'success',
    message: 'API Kasir Bubur Ayam Wak Kaji v2 (RBAC & Menu CRUD) Aktif'
  });
}

// Endpoint POST untuk semua aksi mutasi data
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action = payload.action;

    if (action === 'simpanOrder') {
      return createJsonResponse(simpanOrder(payload.data));
    }
    if (action === 'updateTransaksi') {
      return createJsonResponse(updateTransaksi(payload.data, payload.managerPin));
    }
    if (action === 'hapusTransaksi') {
      return createJsonResponse(hapusTransaksi(payload.rowNumber, payload.managerPin));
    }
    if (action === 'tambahMenu') {
      return createJsonResponse(tambahMenu(payload.data, payload.managerPin));
    }
    if (action === 'hapusMenu') {
      return createJsonResponse(hapusMenu(payload.rowNumber, payload.managerPin));
    }
    if (action === 'registerStaff') {
      return createJsonResponse(registerStaff(payload.data, payload.managerPin));
    }

    return createJsonResponse({ status: 'error', message: 'Action tidak dikenali' });
  } catch (err) {
    return createJsonResponse({ status: 'error', message: err.toString() });
  }
}

function createJsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==========================================
// KEAMANAN & OTORISASI MANAJER
// ==========================================

function ensureStaffSheet(ss) {
  let sheet = ss.getSheetByName(SHEET_STAFF);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_STAFF);
    sheet.appendRow(STAFF_HEADERS);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(STAFF_HEADERS);
  }
  return sheet;
}

// Verifikasi apakah PIN 6 digit cocok dengan salah satu akun ber-role "Manajer"
function verifyManagerPin(ss, pin) {
  const sheet = ensureStaffSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  const cleanPin = String(pin || '').trim();
  if (!/^\d{6}$/.test(cleanPin)) return false;

  const data = sheet.getRange(2, 1, lastRow - 1, 3).getDisplayValues();
  for (let i = 0; i < data.length; i++) {
    const role = String(data[i][1]).trim();
    const pass = String(data[i][2]).trim();
    if (role === 'Manajer' && pass === cleanPin) {
      return true;
    }
  }
  return false;
}

function getStaffListPublic() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ensureStaffSheet(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const data = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
  return data
    .filter(r => r[0] !== '')
    .map((r, idx) => ({
      rowNumber: idx + 2,
      nama: r[0].trim(),
      role: r[1].trim()
    }));
}

function registerStaff(data, managerPin) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ensureStaffSheet(ss);

    const nama = String(data.nama || '').trim();
    const role = String(data.role || '').trim();
    const password = String(data.password || '').trim();

    if (!nama) return { status: 'error', message: 'Nama staff wajib diisi!' };
    if (role !== 'Manajer' && role !== 'Admin') {
      return { status: 'error', message: 'Role harus Manajer atau Admin!' };
    }
    if (!/^\d{6}$/.test(password)) {
      return { status: 'error', message: 'Password wajib berupa 6 digit angka!' };
    }

    // Jika sudah ada Manajer terdaftar sebelumnya, wajib otorisasi PIN Manajer yang ada
    const lastRow = sheet.getLastRow();
    let hasExistingManager = false;
    if (lastRow >= 2) {
      const existingData = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
      hasExistingManager = existingData.some(r => r[1].trim() === 'Manajer');
    }

    if (hasExistingManager && !verifyManagerPin(ss, managerPin)) {
      return { status: 'error', message: 'Otorisasi gagal! Password Manajer tidak valid.' };
    }

    const targetRow = sheet.getLastRow() + 1;
    sheet.getRange(targetRow, 1, 1, 3).setNumberFormat('@');
    sheet.getRange(targetRow, 1, 1, 3).setValues([[nama, role, password]]);

    return {
      status: 'success',
      message: `Staff ${nama} (${role}) berhasil didaftarkan!`
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal mendaftarkan staff: ' + error.message };
  }
}

// ==========================================
// CRUD MENU
// ==========================================

function getMenuData() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(SHEET_MENU);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const data = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  const list = [];
  for (let i = 0; i < data.length; i++) {
    if (data[i][0] !== '') {
      list.push({
        rowNumber: i + 2,
        menu: data[i][0].toString().trim(),
        harga: Number(data[i][1]) || 0
      });
    }
  }
  return list;
}

function tambahMenu(data, managerPin) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (!verifyManagerPin(ss, managerPin)) {
      return { status: 'error', message: 'Akses ditolak! Password Manajer salah.' };
    }

    const sheet = ss.getSheetByName(SHEET_MENU);
    const namaMenu = String(data.menu || '').trim();
    const harga = Number(data.harga) || 0;

    if (!namaMenu || harga <= 0) {
      return { status: 'error', message: 'Nama menu dan harga valid wajib diisi!' };
    }

    sheet.appendRow([namaMenu, harga]);
    return { status: 'success', message: `Menu "${namaMenu}" berhasil ditambahkan!` };
  } catch (error) {
    return { status: 'error', message: 'Gagal menambah menu: ' + error.message };
  }
}

function hapusMenu(rowNumber, managerPin) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (!verifyManagerPin(ss, managerPin)) {
      return { status: 'error', message: 'Akses ditolak! Password Manajer salah.' };
    }

    const sheet = ss.getSheetByName(SHEET_MENU);
    const targetRow = Number(rowNumber);
    if (!targetRow || targetRow < 2 || targetRow > sheet.getLastRow()) {
      return { status: 'error', message: 'Baris menu tidak ditemukan.' };
    }

    sheet.deleteRow(targetRow);
    return { status: 'success', message: 'Menu berhasil dihapus!' };
  } catch (error) {
    return { status: 'error', message: 'Gagal menghapus menu: ' + error.message };
  }
}

// ==========================================
// HELPER & CRUD TRANSAKSI
// ==========================================

function ensureHeaderSchema(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(EXPECTED_HEADERS);
    return;
  }
  const firstCell = sheet.getRange(1, 1).getValue().toString().trim();
  if (firstCell !== 'Order ID') {
    sheet.insertColumnBefore(1);
  }
  sheet.getRange(1, 1, 1, EXPECTED_HEADERS.length).setValues([EXPECTED_HEADERS]);
}

function generateUniqueOrderId(sheet) {
  const lastRow = sheet.getLastRow();
  const existingIds = new Set();

  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
    ids.forEach(r => {
      if (r[0]) existingIds.add(r[0].toString().trim());
    });
  }

  let newId;
  let attempts = 0;
  do {
    newId = String(Math.floor(1000 + Math.random() * 9000));
    attempts++;
  } while (existingIds.has(newId) && attempts < 10000);

  return newId;
}

function getTransaksiData() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(SHEET_TRANSAKSI);
  ensureHeaderSchema(sheet);

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const displayValues = sheet.getRange(2, 1, lastRow - 1, 10).getDisplayValues();
  const rawValues = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
  const hasil = [];

  for (let i = 0; i < displayValues.length; i++) {
    const rowDisp = displayValues[i];
    const rowRaw = rawValues[i];
    if (rowDisp[1] === '' && rowDisp[3] === '') continue;

    let tanggalISO = rowDisp[1];
    if (rowRaw[1] instanceof Date && !isNaN(rowRaw[1])) {
      tanggalISO = Utilities.formatDate(rowRaw[1], Session.getScriptTimeZone(), 'yyyy-MM-dd');
    }

    let jamISO = rowDisp[2];
    if (rowRaw[2] instanceof Date && !isNaN(rowRaw[2])) {
      jamISO = Utilities.formatDate(rowRaw[2], Session.getScriptTimeZone(), 'HH:mm');
    } else if (typeof jamISO === 'string' && jamISO.length >= 5) {
      jamISO = jamISO.replace('.', ':').substring(0, 5);
    }

    hasil.push({
      rowNumber: i + 2,
      orderId: rowDisp[0] || '-',
      tanggal: tanggalISO,
      jam: jamISO,
      menu: rowDisp[3],
      harga: Number(rowRaw[4]) || 0,
      jumlah: Number(rowRaw[5]) || 0,
      total: Number(rowRaw[6]) || 0,
      note: rowDisp[7],
      type: rowDisp[8] || 'Offline',
      admin: rowDisp[9] || '-'
    });
  }
  return hasil.reverse();
}

function simpanOrder(orderData) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    const sheet = ss.getSheetByName(SHEET_TRANSAKSI);
    ensureHeaderSchema(sheet);

    const items = orderData.items || [];
    const adminVal = orderData.admin ? String(orderData.admin).trim() : '';

    if (items.length === 0) return { status: 'error', message: 'Keranjang pesanan masih kosong!' };
    if (!adminVal) return { status: 'error', message: 'Silakan pilih/isi Staff Kasir terlebih dahulu!' };

    const orderId = generateUniqueOrderId(sheet);
    const rowsToInsert = items.map(item => {
      const harga = Number(item.harga) || 0;
      const jumlah = Number(item.jumlah) || 0;
      return [
        orderId,
        orderData.tanggal,
        orderData.jam,
        item.menu,
        harga,
        jumlah,
        harga * jumlah,
        item.note || '',
        orderData.type,
        adminVal
      ];
    });

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rowsToInsert.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 10, rowsToInsert.length, 1).setNumberFormat('@');
    sheet.getRange(startRow, 1, rowsToInsert.length, 10).setValues(rowsToInsert);

    return {
      status: 'success',
      orderId: orderId,
      message: `Order #${orderId} berhasil disimpan!`
    };
  } catch (error) {
    return { status: 'error', message: 'Gagal menyimpan order: ' + error.message };
  }
}

function updateTransaksi(formData, managerPin) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (!verifyManagerPin(ss, managerPin)) {
      return { status: 'error', message: 'Akses ditolak! Password Manajer salah.' };
    }

    const sheet = ss.getSheetByName(SHEET_TRANSAKSI);
    const rowNumber = Number(formData.rowNumber);

    if (!rowNumber || rowNumber < 2) return { status: 'error', message: 'Nomor baris tidak valid.' };

    const harga = Number(formData.harga) || 0;
    const jumlah = Number(formData.jumlah) || 0;
    const adminVal = String(formData.admin).trim();

    const rowData = [[
      String(formData.orderId).trim(),
      formData.tanggal,
      formData.jam,
      formData.menu,
      harga,
      jumlah,
      harga * jumlah,
      formData.note,
      formData.type,
      adminVal
    ]];

    sheet.getRange(rowNumber, 1).setNumberFormat('@');
    sheet.getRange(rowNumber, 10).setNumberFormat('@');
    sheet.getRange(rowNumber, 1, 1, 10).setValues(rowData);

    return { status: 'success', message: `Data pada Order #${formData.orderId} berhasil diperbarui!` };
  } catch (error) {
    return { status: 'error', message: 'Gagal memperbarui data: ' + error.message };
  }
}

function hapusTransaksi(rowNumber, managerPin) {
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    if (!verifyManagerPin(ss, managerPin)) {
      return { status: 'error', message: 'Akses ditolak! Password Manajer salah.' };
    }

    const sheet = ss.getSheetByName(SHEET_TRANSAKSI);
    const targetRow = Number(rowNumber);

    if (!targetRow || targetRow < 2 || targetRow > sheet.getLastRow()) {
      return { status: 'error', message: 'Baris data tidak ditemukan.' };
    }

    sheet.deleteRow(targetRow);
    return { status: 'success', message: 'Item transaksi berhasil dihapus!' };
  } catch (error) {
    return { status: 'error', message: 'Gagal menghapus data: ' + error.message };
  }
}