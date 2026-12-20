/**
 * 📢 CHEAT SHEET PERINTAH TERMINAL (TUGAS GO BOT)
 * 👤 Author: Dede Ramdan Abatani
 * * CARA PAKAI: 
 * 1. Buka file ini di VS Code.
 * 2. Copy teks di dalam tanda kutip "..."
 * 3. Paste ke Terminal (Layar Hitam) lalu Enter.
 */

// ==========================================
// 1. CARA UPDATE (SETELAH EDIT KODINGAN)
// ==========================================
// Pakai ini kalau Mas habis ganti kata-kata/fitur dan ingin bot berubah 
// TANPA harus Scan QR ulang.
const UPDATE_BOT = "pm2 restart tugas-go";


// ==========================================
// 2. CARA CEK LOG / LIHAT QR CODE
// ==========================================
// Pakai ini buat mengintip apa yang dilakukan bot.
// (Tekan CTRL + C untuk keluar dari layar intip)
const LIHAT_LOG = "pm2 logs tugas-go";


// ==========================================
// 3. CARA MEMATIKAN BOT (ISTIRAHAT)
// ==========================================
// Pakai ini kalau bot mau dimatikan total (misal laptop mau dibawa pergi).
const MATIKAN_BOT = "pm2 stop tugas-go";


// ==========================================
// 4. CARA MENYALAKAN DARI AWAL (START)
// ==========================================
// Pakai ini kalau posisi bot mati, dan ingin dinyalakan lagi.
const NYALAKAN_BOT = "pm2 start index.js --name 'tugas-go'";


// ==========================================
// 5. ⚠️ CARA RESET TOTAL & SCAN ULANG ⚠️
// ==========================================
// Pakai urutan ini kalau Bot ERROR, HANG, atau Gak Mau Balas Chat.
// Lakukan berurutan dari langkah A sampai E.

// A. Matikan dulu pengelolanya
const LANGKAH_A = "pm2 delete tugas-go";

// B. Matikan paksa Chrome yang nyangkut di Windows (PENTING!)
const LANGKAH_B_1 = "taskkill //F //IM chrome.exe";
const LANGKAH_B_2 = "taskkill //F //IM node.exe";

// C. Hapus Ingatan/Sesi (Supaya bersih & minta Scan lagi)
const LANGKAH_C = "rm -rf .wwebjs_auth";

// D. Nyalakan lagi
const LANGKAH_D = "pm2 start index.js --name 'tugas-go'";

// E. Langsung Cek Log buat Scan QR
const LANGKAH_E = "pm2 logs tugas-go";


// ==========================================
// 6. CEK STATUS (BOT HIDUP/MATI?)
// ==========================================
// Pakai ini buat lihat status (Online/Stopped/Error)
const CEK_STATUS = "pm2 status";