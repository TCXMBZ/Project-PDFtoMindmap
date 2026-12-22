@echo off
setlocal
chcp 65001 > nul
title MindMap AI - Starting System...
color 0b

echo ====================================================
echo        MindMap AI - AI-Powered Prototype
echo        สถาบันการอาชีวศึกษา / โครงงาน ปวส.
echo ====================================================
echo.

cd /d "%~dp0"

echo [*] กำลังตั้งค่า Node.js Environment...
if exist "C:\Program Files\nodejs\npm.cmd" set "PATH=C:\Program Files\nodejs;%PATH%"

where npm > nul 2>&1
if errorlevel 1 (
    echo [ERROR] ไม่พบ Node.js / npm ในเครื่อง กรุณาติดตั้ง Node.js ก่อนใช้งาน
    echo.
    pause
    exit /b 1
)

if not exist "node_modules\firebase" (
    echo [*] ตรวจพบว่ายังไม่ได้ติดตั้ง dependencies ^(รวมถึง firebase^)
    echo [*] กำลังรันคำสั่ง: npm install
    echo.
    call npm install
    if errorlevel 1 (
        echo.
        echo [ERROR] ติดตั้ง dependencies ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่
        echo.
        pause
        exit /b 1
    )
    echo.
)

if not exist ".env.local" (
    echo [!] คำเตือน: ไม่พบไฟล์ .env.local สำหรับตั้งค่า Firebase Authentication
    echo     กรุณาคัดลอก .env.example เป็น .env.local แล้วกรอกค่า NEXT_PUBLIC_FIREBASE_*
    echo.
)

echo [*] กำลังเปิดเว็บเซิร์ฟเวอร์ Next.js...
start "" cmd /c "timeout /t 4 > nul && start http://localhost:3000/login"

echo.
echo [*] กำลังรันคำสั่ง: npm run dev
echo [*] เมื่อขึ้นคำว่า "Ready" เว็บไซต์จะเปิดขึ้นมาอัตโนมัติ (http://localhost:3000/login)
echo [*] กรุณาอย่าปิดหน้าต่างสีดำนี้ขณะกำลังใช้งาน
echo ====================================================
echo.

call npm run dev

pause
