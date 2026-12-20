/**
 * ============================================================
 * 🤖 PROJECT: TUGAS GO CHATBOT (V96.2 - FINAL MASTERPIECE)
 * 📝 KETERANGAN: 
 * 1. Laporan Gaji (Rekap) menampilkan PENDAPATAN GLOBAL per kategori.
 * 2. Menampilkan RINCIAN per penjoki.
 * 3. Auto-Terbilang dan Filter Bulan aktif.
 * ============================================================
 */

import { makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import fs from 'fs';
import cron from 'node-cron';

process.on('uncaughtException', () => {});
process.on('unhandledRejection', () => {});

const NOMOR_PRIBADI_OWNER = "6282141413247"; 

// --- DATABASE & FILE ---
const CONTACTS_FILE = './database_kontak.json';
const VIEWS_FILE = './story_views.json'; 
const DATABASE_FILE = './laporan_keuangan.json';
const FOLLOWUP_FILE = './antrian_pagi.json'; 
const sessionDir = './session_tugas_go'; 

// --- TIM PENJOKI ---
const TIM_PENJOKI = [
    { id: "P1", nama: "Ramdan (Owner)", no: [NOMOR_PRIBADI_OWNER, "232654150623250"], skills: ['makalah', 'artikel', 'ppt', 'turnitin'] },
    { id: "P2", nama: "Aziz", no: ["6285138527087", "125869033041970"], skills: ['makalah', 'ppt', 'turnitin'] },
    { id: "P3", nama: "Asif", no: ["6285748438412","8383927181539"], skills: ['ppt', 'turnitin'] }
];

let sock; 
const PENDING_ORDERS = new Map();
const DISCUSSION_LOCK = new Set(); 
const GREETED_USERS = new Set();    
const SPAM_GUARD_TUTUP = new Set(); 

const logInfo = (tipe, pesan) => {
    const time = new Date().toLocaleTimeString('id-ID', { hour12: false });
    console.log(`[${time}] [${tipe}] ${pesan}`);
};

// --- FUNGSI TERBILANG ANGKA ---
const terbilang = (angka) => {
    const huruf = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
    if (angka < 12) return huruf[angka];
    if (angka < 20) return terbilang(angka - 10) + " belas";
    if (angka < 100) return terbilang(Math.floor(angka / 10)) + " puluh " + terbilang(angka % 10);
    if (angka < 200) return "seratus " + terbilang(angka - 100);
    if (angka < 1000) return terbilang(Math.floor(angka / 100)) + " ratus " + terbilang(angka % 100);
    if (angka < 2000) return "seribu " + terbilang(angka - 1000);
    if (angka < 1000000) return terbilang(Math.floor(angka / 1000)) + " ribu " + terbilang(angka % 1000);
    if (angka < 1000000000) return terbilang(Math.floor(angka / 1000000)) + " juta " + terbilang(angka % 1000000);
    return "";
};
const formatTerbilang = (angka) => {
    if (angka === 0) return "Nol rupiah";
    let hasil = terbilang(angka).trim().replace(/\s+/g, ' ');
    return hasil.charAt(0).toUpperCase() + hasil.slice(1) + " rupiah";
};

// --- FUNGSI UTILITIES ---
const getContacts = () => {
    let contacts = [];
    if (fs.existsSync(CONTACTS_FILE)) { try { contacts = JSON.parse(fs.readFileSync(CONTACTS_FILE, 'utf8')); } catch(e) {} }
    const timNumbers = TIM_PENJOKI.flatMap(p => p.no).map(n => n.includes('@') ? n : n + '@s.whatsapp.net');
    return [...new Set([...contacts, ...timNumbers])]; 
};

const saveContact = (jid) => {
    if (!jid || !jid.endsWith('@s.whatsapp.net')) return;
    let currentContacts = getContacts();
    if (!currentContacts.includes(jid)) {
        currentContacts.push(jid);
        fs.writeFileSync(CONTACTS_FILE, JSON.stringify(currentContacts, null, 2));
    }
};

const getMenuText = () => {
    return `*LAYANAN KAMI:*\n▪️ Jasa Makalah & Artikel Ilmiah\n▪️ Desain PPT Menarik\n▪️ Cek Turnitin (No Repository)\n▪️ Tulis Tangan & Resume\n\n👇 *MENU ORDER JOKIAN:*\nKetik *Harga* : Cek Pricelist\nKetik *Makalah* : Order Makalah\nKetik *Artikel* : Order Artikel\nKetik *PPT* : Order PPT\nKetik *Turnitin* : Cek Plagiasi\nKetik *Admin* : Chat Admin Untuk Tugas Lainnya\n\n_Silakan pilih layanan yang Kakak butuhkan._`;
};

const tambahAntrianPagi = (jid) => {
    if (!jid || !jid.endsWith('@s.whatsapp.net')) return;
    let antrian = [];
    if (fs.existsSync(FOLLOWUP_FILE)) { try { antrian = JSON.parse(fs.readFileSync(FOLLOWUP_FILE, 'utf8')); } catch(e) {} }
    if (!antrian.includes(jid)) {
        antrian.push(jid);
        fs.writeFileSync(FOLLOWUP_FILE, JSON.stringify(antrian, null, 2));
        logInfo('FOLLOW-UP', `📝 Target masuk antrian pagi: ${jid.split('@')[0]}`);
    }
};

const eksekusiFollowUpPagi = async () => {
    if (!fs.existsSync(FOLLOWUP_FILE)) return;
    let antrian = [];
    try { antrian = JSON.parse(fs.readFileSync(FOLLOWUP_FILE, 'utf8')); } catch(e) { return; }
    if (antrian.length === 0) return;

    logInfo('FOLLOW-UP', `☀️ Eksekusi sapaan pagi ke ${antrian.length} customer...`);
    for (const jid of antrian) {
        try {
            await sock.sendMessage(jid, { text: `☀️ *Selamat Pagi Kak!* ☀️\n\nTugas GO sekarang *SUDAH BUKA* nih.\n\n${getMenuText()}` });
            await new Promise(resolve => setTimeout(resolve, 2000));
        } catch (e) {}
    }
    fs.writeFileSync(FOLLOWUP_FILE, JSON.stringify([], null, 2));
};

const recordStoryView = (msgId, viewerJid, caption = "") => {
    let viewsData = {};
    if (fs.existsSync(VIEWS_FILE)) { try { viewsData = JSON.parse(fs.readFileSync(VIEWS_FILE, 'utf8')); } catch(e) {} }
    if (!viewsData[msgId]) viewsData[msgId] = { timestamp: Date.now(), date: new Date().toLocaleString('id-ID'), caption: caption || "Story Tanpa Caption", viewers: [] };
    if (viewerJid && viewerJid !== "SYSTEM_INIT" && !viewsData[msgId].viewers.includes(viewerJid)) viewsData[msgId].viewers.push(viewerJid);
    fs.writeFileSync(VIEWS_FILE, JSON.stringify(viewsData, null, 2));
};

const getStoryReport = () => {
    if (!fs.existsSync(VIEWS_FILE)) return "❌ Belum ada data view story.";
    let viewsData = {};
    try { viewsData = JSON.parse(fs.readFileSync(VIEWS_FILE, 'utf8')); } catch(e) { return "❌ Data Corrupt"; }
    const now = Date.now(); const oneDay = 24 * 60 * 60 * 1000;
    let report = "📊 *STATISTIK STORY (24 JAM TERAKHIR)*\n━━━━━━━━━━━━━━━━━━\n";
    let activeStoryCount = 0;
    Object.keys(viewsData).reverse().forEach(msgId => {
        const item = viewsData[msgId];
        if ((now - item.timestamp) < oneDay) {
            activeStoryCount++;
            let shortCaption = item.caption.split('\n')[0].substring(0, 30) + "...";
            report += `📌 *${shortCaption}*\n🕒 Upload: ${item.date}\n👁️ Dilihat: *${item.viewers.length} Orang*\n━━━━━━━━━━━━━━━━━━\n`;
        }
    });
    return activeStoryCount === 0 ? "⚠️ Tidak ada story aktif." : report;
};

const simpanLaporan = (penjokiNama, jenisTugas, harga) => {
    let database = [];
    if (fs.existsSync(DATABASE_FILE)) { try { database = JSON.parse(fs.readFileSync(DATABASE_FILE, 'utf8')); } catch(e) {} }
    const now = new Date();
    const dataBaru = { bulan: `${now.getMonth() + 1}-${now.getFullYear()}`, tanggal: now.toLocaleDateString('id-ID'), waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':'), penjoki: penjokiNama, jenis: jenisTugas, nominal: parseInt(harga) };
    database.push(dataBaru);
    fs.writeFileSync(DATABASE_FILE, JSON.stringify(database, null, 2));
    return dataBaru;
};

// 🔥 FUNGSI HITUNG REKAP (KOMBINASI KATEGORI GLOBAL & RINCIAN PENJOKI) 🔥
const hitungRekap = (bulanTarget = null) => {
    if (!fs.existsSync(DATABASE_FILE)) return "❌ Belum ada data laporan.";
    let database = [];
    try { database = JSON.parse(fs.readFileSync(DATABASE_FILE, 'utf8')); } catch (e) { return "⚠️ File Database Rusak."; }
    
    const now = new Date(); 
    const bulanIni = bulanTarget || `${now.getMonth() + 1}-${now.getFullYear()}`; 
    const dataBulanIni = database.filter(item => item.bulan === bulanIni);
    
    if (dataBulanIni.length === 0) return `⚠️ Belum ada pemasukan di bulan *${bulanIni}*.`;
    
    let laporanTim = {}; 
    let totalOmsetGlobal = 0;
    let kategoriPendapatan = { makalah: 0, artikel: 0, ppt: 0, turnitin: 0, lainnya: 0 };
    
    dataBulanIni.forEach(item => {
        const nominal = parseInt(item.nominal); 
        const jenisLower = (item.jenis || "lainnya").toLowerCase();
        let jenisFormatted = "Lainnya";

        // 1. Penggolongan Pendapatan Global
        if (jenisLower.includes('makalah')) { kategoriPendapatan.makalah += nominal; jenisFormatted = "Makalah"; }
        else if (jenisLower.includes('artikel')) { kategoriPendapatan.artikel += nominal; jenisFormatted = "Artikel"; }
        else if (jenisLower.includes('ppt')) { kategoriPendapatan.ppt += nominal; jenisFormatted = "PPT"; }
        else if (jenisLower.includes('turnitin')) { kategoriPendapatan.turnitin += nominal; jenisFormatted = "Turnitin"; }
        else { kategoriPendapatan.lainnya += nominal; jenisFormatted = "Lainnya"; }

        // 2. Inisialisasi data penjoki jika belum ada
        if (!laporanTim[item.penjoki]) { 
            laporanTim[item.penjoki] = { 
                omset: 0, gaji: 0, profit: 0,
                rincianTugas: { Makalah: 0, Artikel: 0, PPT: 0, Turnitin: 0, Lainnya: 0 } 
            }; 
        }
        
        let persentaseGaji = jenisLower.includes('turnitin') ? 0.30 : 0.70;
        const gajiItem = Math.floor(nominal * persentaseGaji);
        
        // Akumulasi Gaji
        laporanTim[item.penjoki].omset += nominal; 
        laporanTim[item.penjoki].gaji += gajiItem; 
        laporanTim[item.penjoki].profit += (nominal - gajiItem);

        // Akumulasi Rincian Tugas per Penjoki
        laporanTim[item.penjoki].rincianTugas[jenisFormatted] += nominal;

        totalOmsetGlobal += nominal;
    });
    
    let text = `📊 *REKAP KEUANGAN (${bulanIni})*\n━━━━━━━━━━━━━━━━━━\n\n`;
    
    text += `💼 *PENDAPATAN KESELURUHAN*\n`;
    text += ` ├ Jokian Makalah : Rp ${kategoriPendapatan.makalah.toLocaleString('id-ID')}\n`;
    text += ` ├ Jokian Artikel : Rp ${kategoriPendapatan.artikel.toLocaleString('id-ID')}\n`;
    text += ` ├ Jokian PPT     : Rp ${kategoriPendapatan.ppt.toLocaleString('id-ID')}\n`;
    text += ` ├ Cek Turnitin   : Rp ${kategoriPendapatan.turnitin.toLocaleString('id-ID')}\n`;
    text += ` └ Jokian Lainnya : Rp ${kategoriPendapatan.lainnya.toLocaleString('id-ID')}\n\n`;

    text += `👥 *RINCIAN GAJI TIM*\n`;
    for (const [nama, data] of Object.entries(laporanTim)) {
        text += `👤 *${nama}*\n`;
        // Hanya tampilkan pekerjaan yang ada nilainya (> 0)
        if (data.rincianTugas.Makalah > 0) text += `  ├ Makalah  : Rp ${data.rincianTugas.Makalah.toLocaleString('id-ID')}\n`;
        if (data.rincianTugas.Artikel > 0) text += `  ├ Artikel  : Rp ${data.rincianTugas.Artikel.toLocaleString('id-ID')}\n`;
        if (data.rincianTugas.PPT > 0)     text += `  ├ PPT      : Rp ${data.rincianTugas.PPT.toLocaleString('id-ID')}\n`;
        if (data.rincianTugas.Turnitin > 0)text += `  ├ Turnitin : Rp ${data.rincianTugas.Turnitin.toLocaleString('id-ID')}\n`;
        if (data.rincianTugas.Lainnya > 0) text += `  ├ Lainnya  : Rp ${data.rincianTugas.Lainnya.toLocaleString('id-ID')}\n`;
        
        text += `  ┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈┈\n`;
        text += `  📈 Omset Total : Rp ${data.omset.toLocaleString('id-ID')}\n`;
        text += `  💸 Gaji Bersih : Rp ${data.gaji.toLocaleString('id-ID')}\n`;
        text += `  💼 Profit Bos  : Rp ${data.profit.toLocaleString('id-ID')}\n\n`;
    }
    
    text += `━━━━━━━━━━━━━━━━━━\n`;
    text += `💰 *TOTAL OMSET: Rp ${totalOmsetGlobal.toLocaleString('id-ID')}*\n`;
    text += `📝 _Terbilang: ${formatTerbilang(totalOmsetGlobal)}_\n`;
    
    return text;
};

const cekJamOperasional = () => {
    const now = new Date();
    const day = now.getDay(); const hour = now.getHours();
    if (day === 5) return { buka: false, pesan: `✨ *Happy Friday!* Hari ini Tugas GO *Full Konsultasi*. Pengerjaan mulai Sabtu Pagi. ☕\n\n*(Tinggalkan pesan saja, besok pagi admin balas)*` };
    if (hour < 7) return { buka: false, pesan: `🌙 *Halo Kak!* Admin istirahat dulu ya (00.00-07.00).\n\n*(Tinggalkan pesan saja kak, besok jam 07.00 admin balas!)* 👋` };
    return { buka: true, pesan: null };
};

const sendWelcomeMenu = async (to, quotedMsg) => {
    await sock.sendMessage(to, { 
        text: `👋 *Halo Kak! Selamat Datang di Tugas GO*\n_Solusi Cepat untuk Segala Tugasmu_\n\n${getMenuText()}`
    }, { quoted: quotedMsg });
    logInfo('BOT', `Welcome dikirim ke: ${to.split('@')[0]}`);
};

const uploadStoryImage = async (filePath, captionText) => {
    if (!sock) return { success: false, reason: "Bot belum siap" };
    if (!fs.existsSync(filePath)) return { success: false, reason: `File hilang` };
    try {
        const buffer = fs.readFileSync(filePath);
        const allAudience = getContacts();
        logInfo('STORY', `Upload ke ${allAudience.length} kontak...`);
        const msg = await sock.sendMessage('status@broadcast', { image: buffer, caption: captionText, mimetype: 'image/jpeg' }, { statusJidList: allAudience, backgroundColor: '#315558', font: 3 });
        if (msg && msg.key && msg.key.id) recordStoryView(msg.key.id, "SYSTEM_INIT", captionText);
        logInfo('STORY', `✅ Sukses upload!`);
        return { success: true, count: allAudience.length };
    } catch (e) {
        return { success: false, reason: "Gagal memproses" };
    }
};

const operKePenjoki = async (from, msg, skillJob, labelJob) => {
    let kandidat = TIM_PENJOKI.filter(p => p.skills.includes(skillJob));
    const penjokiUtama = kandidat.length > 0 ? kandidat[Math.floor(Math.random() * kandidat.length)] : TIM_PENJOKI[0];
    
    await sock.sendMessage(from, { text: `✅ *Permintaan Diterima!*\nHalo Kak, request *${labelJob}* kakak sedang kami proses.\nTim ${labelJob} akan segera menghubungi kakak.` }, { quoted: msg });
    let namaCustomer = msg.pushName || "Customer"; let waLink = `wa.me/${from.split('@')[0]}`;
    let isiPesan = msg.message?.conversation || msg.message?.extendedTextMessage?.text || "File/Media";
    let textPenjoki = `🔔 *ORDER BARU MASUK!* 🔔\nKategori: *${labelJob.toUpperCase()}*\nNama: *${namaCustomer}*\nLink: ${waLink}\nIsi: _"${isiPesan}"_\nSistem: Teruskan ke ${penjokiUtama.nama}.`;
    
    let nomorPenjokiUtama = penjokiUtama.no[0].includes('@') ? penjokiUtama.no[0] : penjokiUtama.no[0] + '@s.whatsapp.net';
    await sock.sendMessage(nomorPenjokiUtama, { text: textPenjoki });
    logInfo('ORDER', `📝 ${labelJob} dari ${from.split('@')[0]} -> Oper ke ${penjokiUtama.nama}`);

    if (PENDING_ORDERS.has(from)) clearTimeout(PENDING_ORDERS.get(from).timer);
    const timerId = setTimeout(async () => { 
        let backup = TIM_PENJOKI.filter(p => p.skills.includes(skillJob) && p.id !== penjokiUtama.id);
        if (backup.length === 0) backup = [TIM_PENJOKI[0]]; 
        let nomorBackup = backup[0].no[0] + '@s.whatsapp.net';
        await sock.sendMessage(nomorBackup, { text: `🚨 *OPERAN URGENT!* (15 Menit No Respon)\nLink: ${waLink}\nIsi: "${isiPesan}"\n(Sebelumnya: ${penjokiUtama.nama})` });
        await sock.sendMessage(nomorPenjokiUtama, { text: "⚠️ Order ditarik sistem (15 menit idle)." });
        PENDING_ORDERS.delete(from);
    }, 15 * 60 * 1000); 
    PENDING_ORDERS.set(from, { timer: timerId, assignedTo: penjokiUtama.id });
};

// --- FUNGSI UTAMA BOT ---
async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }), 
        printQRInTerminal: false,
        auth: state,
        browser: ["Tugas GO Bot", "Chrome", "1.0.0"],
        markOnlineOnConnect: true,
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, qr } = update;
        if(qr) { console.log('\n✅ SCAN QR CODE DI BAWAH INI:'); qrcode.generate(qr, { small: true }); }
        if (connection === 'open') { logInfo('SYSTEM', '✅ BOT TUGAS GO SIAP KERJA! 🚀'); }
        if (connection === 'close') { startBot(); }
    });

    sock.ev.on('creds.update', saveCreds);

    // 🔥 LOGIKA 1 PINTU (RADAR SENTRAL) 🔥
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        const msg = messages[0];
        if (!msg.message) return;

        const from = msg.key.remoteJid;
        if (from === 'status@broadcast' || from.endsWith('@g.us')) return; 

        const isFromMe = msg.key.fromMe; 
        const body = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
        const command = body.toLowerCase().trim();
        if (!command) return;

        // Identifikasi Nomor & Perangkat
        const botNumber = sock.user.id.split(':')[0];
        const isSelfChat = from === `${botNumber}@s.whatsapp.net`;
        let senderNumber = isFromMe ? botNumber : from.split('@')[0];

        const isOwner = isFromMe || TIM_PENJOKI.find(p => p.id === "P1").no.some(no => senderNumber.includes(no));
        const isTim = isFromMe || TIM_PENJOKI.some(p => p.no.some(no => senderNumber.includes(no)));

        // ==========================================
        // 🟢 BLOK KHUSUS TIM & ADMIN 
        // ==========================================
        if (isTim) {
            // 🛡️ PENJAGA PERINTAH ADMIN
            const isAdminCommand = command.startsWith('lapor') || command === '!info' || command.startsWith('!rekap') || command === '!cekview' || command === '!teststory' || command.startsWith('!konsul') || command.startsWith('!done');

            if (isAdminCommand) {
                // ⚠️ ANTI SALAH KAMAR
                const isSensitive = command.startsWith('!rekap') || command === '!cekview' || command.startsWith('lapor');
                if (isFromMe && !isSelfChat && isSensitive) {
                    return sock.sendMessage(`${botNumber}@s.whatsapp.net`, { text: `⚠️ *BOS SALAH KAMAR!*\nJangan ngetik perintah '${command}' di chat pelanggan! Nanti datanya bocor.\n\nKetik langsung ke pesan diri sendiri (You / Diri Sendiri).` });
                }

                // --- EKSEKUSI PERINTAH ---
                if (command === '!info') {
                    let infoText = `🤖 *PANDUAN BOT PENJOKI*\n━━━━━━━━━━━━━━━━━━\n🔥 *MODE KONSUL (Ketik di chat customer):*\n🤫 *!konsul* : Bikin bot diam.\n🔓 *!done* : Bikin bot aktif menyapa.\n\n📝 *LAPORAN NUGAS:*\nKetik: *lapor [jenis] [harga]*\nContoh: lapor makalah 50000\n\n`;
                    if (isOwner) infoText += `👑 *MENU OWNER:*\n💰 *!rekap* : Cek bulan ini\n💰 *!rekap 2-2026* : Cek bulan lalu\n📸 *!teststory*\n👀 *!cekview*\n`;
                    return sock.sendMessage(from, { text: infoText });
                }
                if (command === '!cekview' && isOwner) return sock.sendMessage(from, { text: getStoryReport() });
                
                if (command.startsWith('!konsul')) { 
                    let targetJid; const args = command.split(' ');
                    if (args[1]) targetJid = `${args[1].replace(/[^0-9]/g, '').replace(/^0/, '62')}@s.whatsapp.net`;
                    else targetJid = from;

                    if (targetJid === `${botNumber}@s.whatsapp.net`) return sock.sendMessage(from, { text: '❌ Tidak bisa mute bot sendiri.' });
                    
                    DISCUSSION_LOCK.add(targetJid);
                    if (PENDING_ORDERS.has(targetJid)) clearTimeout(PENDING_ORDERS.get(targetJid).timer);
                    logInfo('KONSUL', `🔒 Mode Aktif untuk ${targetJid.split('@')[0]}`);
                    return sock.sendMessage(targetJid, { text: `🔇 Mode Konsultasi Aktif.` });
                }

                if (command.startsWith('!done')) {
                    let targetJid; const args = command.split(' ');
                    if (args[1]) targetJid = `${args[1].replace(/[^0-9]/g, '').replace(/^0/, '62')}@s.whatsapp.net`;
                    else targetJid = from;

                    if (DISCUSSION_LOCK.has(targetJid)) {
                        DISCUSSION_LOCK.delete(targetJid);
                        GREETED_USERS.delete(targetJid); 
                        logInfo('KONSUL', `🔓 Selesai untuk ${targetJid.split('@')[0]}`);
                        return sock.sendMessage(targetJid, { text: `🔊 Mode Konsultasi Selesai.` });
                    }
                    return;
                }

                if (command === '!teststory' && isOwner) {
                    const hour = new Date().getHours();
                    const caption = hour >= 23 || hour < 7 ? '😴 TUGAS GO CLOSED. Lanjut besok!' : '🔥 TUGAS GO BUKAA! Yuk Order 🚀';
                    const file = hour >= 23 || hour < 7 ? './tutup.jpg' : './buka.jpg';
                    if(fs.existsSync(file)) {
                        const res = await uploadStoryImage(file, caption);
                        await sock.sendMessage(from, { text: res.success ? `✅ SUKSES!` : `❌ GAGAL.` });
                    } else await sock.sendMessage(from, { text: `❌ File hilang.` });
                    return;
                }

                if (command.startsWith('lapor')) { 
                    const args = command.split(' ');
                    if (args.length < 3) return sock.sendMessage(from, { text: '❌ Format salah. Ketik: lapor makalah 50000' });
                    let pelapor = TIM_PENJOKI.find(p => p.no.some(n => senderNumber.includes(n))) || TIM_PENJOKI[0];
                    const data = simpanLaporan(pelapor.nama, args[1], args[2]);
                    if (PENDING_ORDERS.has(from)) clearTimeout(PENDING_ORDERS.get(from).timer);
                    logInfo('FINANCE', `💰 Laporan dari ${pelapor.nama}`);
                    return sock.sendMessage(from, { text: `✅ *Laporan Masuk!*\n👤 ${data.penjoki}\n💰 Rp ${data.nominal.toLocaleString('id-ID')}` });
                }

                if (command.startsWith('!rekap') && isOwner) {
                    const args = command.split(' ');
                    let bulanFilter = null;
                    if (args[1]) bulanFilter = args[1]; 
                    return sock.sendMessage(from, { text: hitungRekap(bulanFilter) });
                }
            }
            
            return; 
        } 

        // ==========================================
        // 🔵 BLOK KHUSUS CUSTOMER (PELANGGAN)
        // ==========================================
        
        const isAdminCommand = command.startsWith('lapor') || command === '!info' || command.startsWith('!rekap') || command === '!cekview' || command === '!teststory' || command.startsWith('!konsul') || command.startsWith('!done');
        if (isAdminCommand) {
            return sock.sendMessage(from, { text: `❌ *AKSES DITOLAK*\nSistem mendeteksi nomor kamu (*${senderNumber}*) tidak terdaftar di database Tim Tugas GO.\n\nJika kamu Owner, daftarkan nomor ini di index.js!` }, { quoted: msg });
        }

        saveContact(from);

        if (DISCUSSION_LOCK.has(from)) return; 

        const statusToko = cekJamOperasional();
        if (!statusToko.buka) {
            if (!SPAM_GUARD_TUTUP.has(from)) {
                await sock.sendMessage(from, { text: statusToko.pesan }, { quoted: msg });
                SPAM_GUARD_TUTUP.add(from); 
                tambahAntrianPagi(from);
            }
            return; 
        }

        if (!GREETED_USERS.has(from)) {
            await sendWelcomeMenu(from, msg);
            GREETED_USERS.add(from); 
            return; 
        }

        if (command.includes('harga')) {
            if (fs.existsSync('./pricelist.pdf')) {
                await sock.sendMessage(from, { document: fs.readFileSync('./pricelist.pdf'), mimetype: 'application/pdf', fileName: 'Pricelist Tugas GO.pdf' }, { quoted: msg });
            } else await sock.sendMessage(from, { text: 'File pricelist diupdate.' });
        }
        else if (command.includes('makalah')) await operKePenjoki(from, msg, 'makalah', 'Makalah');
        else if (command.includes('artikel')) await operKePenjoki(from, msg, 'artikel', 'Artikel Ilmiah');
        else if (command.includes('ppt')) await operKePenjoki(from, msg, 'ppt', 'Desain PPT');
        else if (command.includes('turnitin')) await operKePenjoki(from, msg, 'turnitin', 'Cek Turnitin');
        else if (command.includes('admin')) {
            await sock.sendMessage(from, { text: 'Siap! admin segera membalas manual. 👨‍💻' });
            await sock.sendMessage(NOMOR_PRIBADI_OWNER + '@s.whatsapp.net', { text: `🔔 *PANGGILAN ADMIN*\nDari: wa.me/${senderNumber}` });
        }
    });

    sock.ev.on('message-receipt.update', (events) => {
        events.forEach(event => {
            if (event.msgId && event.receipt.userJid) recordStoryView(event.msgId, event.receipt.userJid);
        });
    });
}

// --- JADWAL CRON JOB ---
cron.schedule('0 7 * * 1-4,6,0', async () => { 
    await uploadStoryImage('./buka.jpg', '🔥 TUGAS GO dah bukaa nihh! 🥳 Yuk yang mau order jokian langsung chat admin yaa 🚀');
    await eksekusiFollowUpPagi();
    SPAM_GUARD_TUTUP.clear();
    GREETED_USERS.clear(); 
}, { timezone: "Asia/Jakarta" });

cron.schedule('0 5 * * 5', async () => {
    await uploadStoryImage('./libur.jpg', '✨ Happy Friday! Hari ini Full Konsultasi aja ya kak. Pengerjaan lanjut Sabtu. ☕');
}, { timezone: "Asia/Jakarta" });

cron.schedule('59 23 * * *', async () => {
    const hariIni = new Date().getDay();
    if (hariIni !== 5) { 
        await uploadStoryImage('./tutup.jpg', '😴 TUGAS GO CLOSED. Admin istirahat dulu, lanjut besok jam 07.00 pagi! 👋');
    }
}, { timezone: "Asia/Jakarta" });

startBot();