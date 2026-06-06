const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('path')
const { exec, execSync } = require('child_process')
const fs = require('fs')
const os = require('os')

function isAdmin() {
  try {
    execSync('net session', { stdio: 'ignore' })
    return true
  } catch (e) {
    return false
  }
}

function relaunchElevated() {
  const exe = process.execPath
  const args = app.isPackaged ? '' : `'${path.resolve(__dirname)}'`
  const cmd = `Start-Process -FilePath '${exe}' ${args ? `-ArgumentList ${args}` : ''} -Verb RunAs`
  try {
    execSync(`powershell -NoProfile -Command "${cmd}"`, { stdio: 'ignore' })
  } catch (e) {}
}

function ps(cmd) {
  return new Promise((resolve) => {
    const tmp = path.join(os.tmpdir(), `sass-${Date.now()}-${Math.random().toString(36).slice(2)}.bat`)
    fs.writeFileSync(tmp, `@echo off\r\nchcp 65001 >nul 2>&1\r\n${cmd}\r\n`)
    exec(`"${tmp}"`, { windowsHide: true, timeout: 120000, shell: 'cmd.exe' }, (err, stdout, stderr) => {
      fs.unlink(tmp, () => {})
      resolve({ success: true, output: (stdout || '') + (stderr || '') })
    })
  })
}

function psh(cmd) {
  return new Promise((resolve) => {
    const tmp = path.join(os.tmpdir(), `sass-${Date.now()}-${Math.random().toString(36).slice(2)}.ps1`)
    fs.writeFileSync(tmp, `$ErrorActionPreference='SilentlyContinue'\r\n${cmd}\r\n`)
    exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${tmp}"`, { windowsHide: true, timeout: 120000 }, (err, stdout, stderr) => {
      fs.unlink(tmp, () => {})
      resolve({ success: true, output: (stdout || '') + (stderr || '') })
    })
  })
}

function reg(k, n, t, v) {
  return `reg add "${k}" /v "${n}" /t ${t} /d ${v} /f >nul 2>&1`
}

let restoreMade = false
const makeRestorePoint = async () => {
  if (restoreMade) return { success: true, output: 'cached' }
  const r = await ps(`
    ${reg('HKLM\\Software\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore', 'SystemRestorePointCreationFrequency', 'REG_DWORD', 0)}
    powershell -NoProfile -Command "Enable-ComputerRestore -Drive 'C:\\' -EA SilentlyContinue; Checkpoint-Computer -Description 'Sassendes Panel' -RestorePointType MODIFY_SETTINGS" 2>nul
  `)
  restoreMade = true
  return r
}

function svc(s, a) {
  if (a === 'stop') return `sc stop ${s} >nul 2>&1`
  return `sc config ${s} start= ${a} >nul 2>&1`
}

const tweakPower = async () => ps(`
  powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 >nul 2>&1
  for /f "tokens=4" %a in ('powercfg -list ^| findstr /i "Ultimate"') do set ULT=%a
  if defined ULT powercfg -setactive %ULT% >nul 2>&1
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling', 'PowerThrottlingOff', 'REG_DWORD', 1)}
  powercfg -setacvalueindex scheme_current sub_processor PROCTHROTTLEMIN 100 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_processor PROCTHROTTLEMAX 100 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_processor PERFBOOSTMODE 2 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_processor CPMINCORES 100 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_processor IDLEDISABLE 1 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_sleep STANDBYIDLE 0 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_video VIDEOIDLE 0 >nul 2>&1
  powercfg -setacvalueindex scheme_current sub_disk DISKIDLE 0 >nul 2>&1
  powercfg -setactive scheme_current >nul 2>&1
  powercfg /hibernate off >nul 2>&1
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl', 'Win32PrioritySeparation', 'REG_DWORD', 38)}
  set "MM=HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management"
  ${reg('%MM%', 'DisablePagingExecutive', 'REG_DWORD', 1)}
  ${reg('%MM%', 'LargeSystemCache', 'REG_DWORD', 1)}
  ${reg('%MM%', 'IoPageLockLimit', 'REG_DWORD', 983040)}
  ${reg('%MM%', 'PoolUsageMaximum', 'REG_DWORD', 96)}
  ${reg('%MM%\\PrefetchParameters', 'EnablePrefetcher', 'REG_DWORD', 0)}
  ${reg('%MM%\\PrefetchParameters', 'EnableSuperfetch', 'REG_DWORD', 0)}
  ${reg('%MM%', 'FeatureSettingsOverride', 'REG_DWORD', 3)}
  ${reg('%MM%', 'FeatureSettingsOverrideMask', 'REG_DWORD', 3)}
  powershell -NoProfile -Command "Disable-MMAgent -MemoryCompression -EA SilentlyContinue" 2>nul
  bcdedit /set useplatformclock false >nul 2>&1
  bcdedit /deletevalue useplatformtick >nul 2>&1
  bcdedit /set disabledynamictick yes >nul 2>&1
  bcdedit /set tscsyncpolicy Enhanced >nul 2>&1
  bcdedit /set x2apicpolicy Enable >nul 2>&1
`)

const tweakNetwork = async () => ps(`
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters', 'MaxUserPort', 'REG_DWORD', 65534)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters', 'TcpTimedWaitDelay', 'REG_DWORD', 30)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters', 'DefaultTTL', 'REG_DWORD', 64)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters', 'Tcp1323Opts', 'REG_DWORD', 1)}
  for /f "tokens=*" %I in ('powershell -NoProfile -Command "Get-ChildItem ''HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces'' | Select-Object -ExpandProperty PSChildName"') do (
    ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\%I', 'TcpAckFrequency', 'REG_DWORD', 1)}
    ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\%I', 'TCPNoDelay', 'REG_DWORD', 1)}
  )
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile', 'NetworkThrottlingIndex', 'REG_DWORD', 10)}
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile', 'SystemResponsiveness', 'REG_DWORD', 10)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched', 'NonBestEffortLimit', 'REG_DWORD', 0)}
  netsh int tcp set global autotuninglevel=normal >nul 2>&1
`)

const tweakGpu = async () => ps(`
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers', 'TdrLevel', 'REG_DWORD', 0)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers', 'TdrDelay', 'REG_DWORD', 10)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers', 'HwSchMode', 'REG_DWORD', 2)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers', 'PlatformSupportMiracast', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games', 'Scheduling Category', 'REG_SZ', 'High')}
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games', 'SFIO Priority', 'REG_SZ', 'High')}
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games', 'GPU Priority', 'REG_DWORD', 8)}
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games', 'Priority', 'REG_DWORD', 6)}
  powershell -NoProfile -Command "$cls='HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}'; Get-ChildItem $cls -EA SilentlyContinue | ForEach-Object { $k=$_.PSPath; $d=(Get-ItemProperty $k -Name DriverDesc -EA SilentlyContinue).DriverDesc; if($d -like ''*NVIDIA*''){ Set-ItemProperty $k ''DisableDynamicPstate'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''DisablePreemption'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''DisableCudaContextPreemption'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''PerfLevelSrc'' 0x2222 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''PowerMizerEnable'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''PowerMizerLevel'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''PowerMizerLevelAC'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''RMHdcpKeyglobZero'' 1 -Type DWord -EA SilentlyContinue; New-ItemProperty $k ''D3PCLatency'' -Value 1 -PropertyType DWord -Force -EA SilentlyContinue | Out-Null } }" 2>nul
  powershell -NoProfile -Command "Get-ChildItem ''HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\PCI'' -EA SilentlyContinue | ForEach-Object { Get-ChildItem $_.PSPath -EA SilentlyContinue | ForEach-Object { $msi=Join-Path $_.PSPath ''Device Parameters\\Interrupt Management\\MessageSignaledInterruptProperties''; $svc=(Get-ItemProperty $_.PSPath -Name Service -EA SilentlyContinue).Service; if($svc -match ''nvlddmkm|amdkmdag'' -and (Test-Path $msi)){ Set-ItemProperty $msi ''MSISupported'' 1 -Type DWord -EA SilentlyContinue } } }" 2>nul
  powershell -NoProfile -Command "$cls='HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}'; Get-ChildItem $cls -EA SilentlyContinue | ForEach-Object { $k=$_.PSPath; $d=(Get-ItemProperty $k -Name DriverDesc -EA SilentlyContinue).DriverDesc; if($d -like ''*AMD*'' -or $d -like ''*Radeon*''){ Set-ItemProperty $k ''EnableUlps'' 0 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''EnableUlps_NA'' 0 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''PP_SclkDeepSleepDisable'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''PP_ThermalAutoThrottlingEnable'' 0 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''DisableDrmdmaPowerGating'' 1 -Type DWord -EA SilentlyContinue; Set-ItemProperty $k ''KMD_DeLagEnabled'' 1 -Type DWord -EA SilentlyContinue } }" 2>nul
  ${svc('NvTelemetryContainer', 'disabled')}
  ${svc('NvTelemetryContainer', 'stop')}
`)

const tweakInput = async () => ps(`
  ${reg('HKCU\\Control Panel\\Mouse', 'MouseSpeed', 'REG_SZ', 0)}
  ${reg('HKCU\\Control Panel\\Mouse', 'MouseThreshold1', 'REG_SZ', 0)}
  ${reg('HKCU\\Control Panel\\Mouse', 'MouseThreshold2', 'REG_SZ', 0)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\mouclass\\Parameters', 'MouseDataQueueSize', 'REG_DWORD', 16)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\kbdclass\\Parameters', 'KeyboardDataQueueSize', 'REG_DWORD', 16)}
  ${reg('HKCU\\Control Panel\\Keyboard', 'KeyboardDelay', 'REG_SZ', 0)}
  ${reg('HKCU\\Control Panel\\Keyboard', 'KeyboardSpeed', 'REG_SZ', 31)}
`)

const tweakTelemetry = async () => ps(`
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\DataCollection', 'AllowTelemetry', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\DataCollection', 'AllowTelemetry', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\System', 'EnableActivityFeed', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\System', 'PublishUserActivities', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\System', 'UploadUserActivities', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Privacy', 'TailoredExperiencesWithDiagnosticDataEnabled', 'REG_DWORD', 0)}
  ${svc('DiagTrack', 'disabled')}
  ${svc('dmwappushservice', 'disabled')}
  ${svc('DiagTrack', 'stop')}
`)

const tweakAds = async () => ps(`
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo', 'Enabled', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Windows Search', 'AllowCortana', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Search', 'BingSearchEnabled', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SubscribedContent-338388Enabled', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SubscribedContent-338389Enabled', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SubscribedContent-353694Enabled', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'SilentInstalledAppsEnabled', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager', 'RotatingLockScreenOverlayEnabled', 'REG_DWORD', 0)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\CloudContent', 'DisableWindowsConsumerFeatures', 'REG_DWORD', 1)}
`)

const tweakGameDvr = async () => ps(`
  ${reg('HKCU\\System\\GameConfigStore', 'GameDVR_Enabled', 'REG_DWORD', 0)}
  ${reg('HKCU\\System\\GameConfigStore', 'GameDVR_FSEBehaviorMode', 'REG_DWORD', 2)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR', 'AllowGameDVR', 'REG_DWORD', 0)}
  ${reg('HKCU\\Software\\Microsoft\\GameBar', 'AutoGameModeEnabled', 'REG_DWORD', 1)}
  ${reg('HKCU\\Software\\Microsoft\\GameBar', 'UseNexusForGameBarEnabled', 'REG_DWORD', 0)}
`)

const tweakDebloat = async () => psh(`
  $apps='Microsoft.BingNews','Microsoft.BingWeather','Microsoft.ZuneMusic','Microsoft.ZuneVideo','Microsoft.YourPhone','Microsoft.GetHelp','Microsoft.Getstarted','MicrosoftTeams','Microsoft.MicrosoftSolitaireCollection','Microsoft.WindowsFeedbackHub','Microsoft.WindowsMaps','Clipchamp.Clipchamp','Microsoft.Todos','Microsoft.PowerAutomateDesktop','Microsoft.WindowsAlarms';
  foreach($a in $apps){ Get-AppxPackage -Name $a -AllUsers -EA SilentlyContinue | Remove-AppxPackage -AllUsers -EA SilentlyContinue; Get-AppxProvisionedPackage -Online -EA SilentlyContinue | ?{$_.DisplayName -eq $a} | Remove-AppxProvisionedPackage -Online -AllUsers -EA SilentlyContinue }
`)

const tweakCleanTemp = async () => ps(`
  del /q /f /s "%TEMP%\\*" >nul 2>&1
  del /q /f /s "C:\\Windows\\Temp\\*" >nul 2>&1
  del /q /f /s "C:\\Windows\\Prefetch\\*" >nul 2>&1
  del /q /f /s "%LOCALAPPDATA%\\Microsoft\\Windows\\INetCache\\*" >nul 2>&1
`)

const tweakDns = async () => ps(`
  powershell -NoProfile -Command "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses ('1.1.1.1','1.0.0.1','8.8.8.8','8.8.4.4') -EA SilentlyContinue }" 2>nul
  ipconfig /flushdns >nul 2>&1
`)

const tweakStorage = async () => ps(`
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\FileSystem', 'NtfsDisable8dot3NameCreation', 'REG_DWORD', 1)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\FileSystem', 'NtfsDisableLastAccessUpdate', 'REG_DWORD', 1)}
  fsutil behavior set memoryusage 2 >nul 2>&1
  fsutil behavior set mftzone 2 >nul 2>&1
`)

const tweakMouseAdv = async () => ps(`
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Services\\mouclass\\Parameters', 'ThreadPriority', 'REG_DWORD', 31)}
  ${reg('HKCU\\Control Panel\\Mouse', 'MouseHoverTime', 'REG_SZ', 8)}
  ${reg('HKCU\\Control Panel\\Desktop', 'ForegroundLockTimeout', 'REG_DWORD', 0)}
  ${reg('HKCU\\Control Panel\\Desktop', 'MouseWheelRouting', 'REG_DWORD', 0)}
`)

const tweakVisual = async () => ps(`
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\VisualEffects', 'VisualFXSetting', 'REG_DWORD', 2)}
  ${reg('HKCU\\Control Panel\\Desktop', 'MenuShowDelay', 'REG_SZ', 0)}
  ${reg('HKCU\\Control Panel\\Desktop', 'DragFullWindows', 'REG_SZ', 0)}
  ${reg('HKCU\\Control Panel\\Desktop\\WindowMetrics', 'MinAnimate', 'REG_SZ', 0)}
  ${reg('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', 'TaskbarAnimations', 'REG_DWORD', 0)}
`)

const tweakGameBoost = async () => ps(
  ['FortniteClient-Win64-Shipping.exe', 'VALORANT-Win64-Shipping.exe', 'RainbowSix.exe', 'cs2.exe', 'r5apex.exe']
    .map(e => reg(`HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\${e}\\PerfOptions`, 'CpuPriorityClass', 'REG_DWORD', 3))
    .join('\n')
)

const tweakSystem = async () => ps(`
  ${reg('HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', 'EnableLUA', 'REG_DWORD', 0)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel', 'GlobalTimerResolutionRequests', 'REG_DWORD', 1)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel', 'SerializeTimerExpiration', 'REG_DWORD', 1)}
  ${reg('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\kernel', 'DistributeTimers', 'REG_DWORD', 1)}
  fsutil behavior set disablelastaccess 1 >nul 2>&1
  fsutil behavior set encryptpagingfile 0 >nul 2>&1
`)

const nukeStore = async () => psh(`
  $x='Microsoft.XboxApp','Microsoft.XboxGamingOverlay','Microsoft.XboxGameOverlay','Microsoft.XboxIdentityProvider','Microsoft.XboxSpeechToTextOverlay','Microsoft.GamingApp','Microsoft.Xbox.TCUI';
  foreach($p in $x){ Get-AppxPackage $p -AllUsers -EA SilentlyContinue | Remove-AppxPackage -AllUsers -EA SilentlyContinue; Get-AppxProvisionedPackage -Online -EA SilentlyContinue | ?{$_.DisplayName -eq $p} | Remove-AppxProvisionedPackage -Online -AllUsers -EA SilentlyContinue }
  Get-AppxPackage Microsoft.WindowsStore -AllUsers -EA SilentlyContinue | Remove-AppxPackage -AllUsers -EA SilentlyContinue;
  Get-AppxProvisionedPackage -Online -EA SilentlyContinue | ?{$_.DisplayName -eq 'Microsoft.WindowsStore'} | Remove-AppxProvisionedPackage -Online -AllUsers -EA SilentlyContinue; Get-AppxPackage Microsoft.StorePurchaseApp -AllUsers -EA SilentlyContinue | Remove-AppxPackage -AllUsers -EA SilentlyContinue
  foreach($s in @('XboxGipSvc','XboxNetApiSvc','XblAuthManager','XblGameSave','GamingServices','GamingServicesNet')){ sc stop $s >nul 2>&1; sc config $s start= disabled >nul 2>&1 }
`)

const nukeOneDrive = async () => psh(`
  taskkill /f /im OneDrive.exe >nul 2>&1
  if(Test-Path "$env:SystemRoot\\System32\\OneDriveSetup.exe"){ & "$env:SystemRoot\\System32\\OneDriveSetup.exe" /uninstall >nul 2>&1 }
  if(Test-Path "$env:SystemRoot\\SysWOW64\\OneDriveSetup.exe"){ & "$env:SystemRoot\\SysWOW64\\OneDriveSetup.exe" /uninstall >nul 2>&1 }
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\OneDrive', 'DisableFileSyncNGSC', 'REG_DWORD', 1)}
`)

const nukeDefender = async () => psh(`
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows Defender', 'DisableAntiSpyware', 'REG_DWORD', 1)}
  ${reg('HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows Defender\\Real-Time Protection', 'DisableRealtimeMonitoring', 'REG_DWORD', 1)}
`)

const nukeUpdate = async () => psh(`
  ${svc('wuauserv', 'disabled')} ${svc('wuauserv', 'stop')}
  ${svc('UsoSvc', 'disabled')} ${svc('UsoSvc', 'stop')}
  ${svc('WaaSMedicSvc', 'disabled')} ${svc('WaaSMedicSvc', 'stop')}
  ${svc('BITS', 'disabled')} ${svc('BITS', 'stop')}
  ${svc('DoSvc', 'disabled')} ${svc('DoSvc', 'stop')}
`)

const nukeEdge = async () => psh(`
  taskkill /f /im msedge.exe >nul 2>&1
  ${svc('edgeupdate', 'disabled')} ${svc('edgeupdate', 'stop')}
  Remove-Item "$env:ProgramFiles(x86)\\Microsoft\\Edge" -Recurse -Force -EA SilentlyContinue
  Remove-Item "$env:ProgramFiles(x86)\\Microsoft\\EdgeUpdate" -Recurse -Force -EA SilentlyContinue
`)

const tweakMap = {
  power: tweakPower, network: tweakNetwork, gpu: tweakGpu, input: tweakInput,
  mouseadv: tweakMouseAdv, gameboost: tweakGameBoost, visual: tweakVisual,
  telemetry: tweakTelemetry, ads: tweakAds, gamedvr: tweakGameDvr,
  debloat: tweakDebloat, cleantemp: tweakCleanTemp, dns: tweakDns,
  storage: tweakStorage, system: tweakSystem,
}

const oneClick = async () => {
  await makeRestorePoint()
  const r = {}
  for (const n of Object.keys(tweakMap)) r[n] = await tweakMap[n]()
  return r
}

for (const [n, fn] of Object.entries(tweakMap))
  ipcMain.handle(`tweak:${n}`, async () => { await makeRestorePoint(); return fn() })
ipcMain.handle('tweak:oneclick', () => oneClick())

const nukeMap = { store: nukeStore, onedrive: nukeOneDrive, defender: nukeDefender, update: nukeUpdate, edge: nukeEdge }
for (const n of Object.keys(nukeMap))
  ipcMain.handle(`nuke:${n}`, async () => { await makeRestorePoint(); return nukeMap[n]() })

const needsElevation = process.platform === 'win32' && !isAdmin() && app.isPackaged
if (needsElevation) {
  relaunchElevated()
  app.quit()
}

let w
app.whenReady().then(() => {
  if (needsElevation) { app.quit(); return }
  w = new BrowserWindow({
    width: 1200, height: 800, minWidth: 900, minHeight: 600,
    frame: false, show: false, backgroundColor: '#07070d',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  w.loadFile(path.join(__dirname, 'src', 'index.html'))
  w.once('ready-to-show', () => w.show())
})

ipcMain.on('open:url', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url) })
ipcMain.on('window:minimize', () => w?.minimize())
ipcMain.on('window:maximize', () => w?.isMaximized() ? w.unmaximize() : w?.maximize())
ipcMain.on('window:close', () => w?.close())
