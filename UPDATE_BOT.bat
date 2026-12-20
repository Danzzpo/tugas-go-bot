@echo off
title UPDATE OTOMATIS TUGAS GO BOT
color 0A

echo ==========================================
echo      SEDANG MELAKUKAN UPDATE SISTEM...
echo ==========================================
echo.

echo [1/3] Mematikan Bot sebentar...
call pm2 stop tugas-go

echo.
echo [2/3] Mengambil 'Kunci' WhatsApp Terbaru (Download Library)...
call npm install github:pedroslopez/whatsapp-web.js#main

echo.
echo [3/3] Menyalakan Bot Kembali...
call pm2 restart tugas-go

echo.
echo ==========================================
echo        ✅ UPDATE SELESAI & BOT ONLINE!
echo ==========================================
pause