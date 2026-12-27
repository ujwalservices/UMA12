@echo off
setlocal EnableExtensions
cd /d "%~dp0"

title Uma AI - One-Click Android Studio APK Setup

echo ========================================================
echo   Uma AI - Automatic Android Studio Setup (No Typing)
echo ========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js installed nahi hai.
    echo Please download and install Node.js LTS from: https://nodejs.org
    echo Install karne ke baad is file ko dubara double-click karo.
    echo.
    pause
    exit /b 1
)

echo [1/4] Installing project packages...
call npm install --no-audit --no-fund
if errorlevel 1 (
    echo.
    echo [ERROR] npm install fail ho gaya. Internet connection check karke retry karo.
    pause
    exit /b 1
)

if not exist "node_modules\@capacitor\android" (
    echo.
    echo [2/4] Installing Capacitor Android packages...
    call npm install --no-audit --no-fund @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
    if errorlevel 1 (
        echo.
        echo [ERROR] Capacitor install fail ho gaya. Internet connection check karke retry karo.
        pause
        exit /b 1
    )
) else (
    echo [2/4] Capacitor Android packages already installed.
)

if not exist "android" (
    echo.
    echo [3/4] Creating Android Studio project + Kotlin device plugin...
    call npm run android:init
) else (
    echo.
    echo [3/4] Syncing latest build into Android Studio project...
    call npm run android:sync
)

if errorlevel 1 (
    echo.
    echo [ERROR] Android setup/sync fail ho gaya. Upar ka error check karo.
    pause
    exit /b 1
)

echo.
echo [4/4] Opening Android Studio...
call npm run android:open
if errorlevel 1 (
    echo.
    echo [INFO] Android Studio auto-open nahi ho paya.
    echo Manually Android Studio kholo -> Open -> is folder ke andar ka "android" folder select karo.
)

echo.
echo ========================================================
echo   READY! Android Studio me:
echo   1. Gradle Sync complete hone ka wait karo
echo   2. Build -^> Build Bundle(s) / APK(s) -^> Build APK(s)
echo   3. Output: android\app\build\outputs\apk\debug\app-debug.apk
echo ========================================================
echo.
pause
