param(
  [string]$Hedef = "$env:APPDATA\Cutloom\premiere",
  [string]$CepKlasor = "$env:APPDATA\Adobe\CEP\extensions",
  [string[]]$ClaudeAyar = @(),   # boşsa Claude Desktop'un ayar dosyası kendisi bulunur
  [switch]$KayitDefteriYok,      # test için: Adobe ayarına dokunma
  [switch]$ClaudeCodeYok         # test için: Claude Code'a ekleme
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$Paket = Split-Path $PSScriptRoot

function Baslik($t) { Write-Host ""; Write-Host "== $t" -ForegroundColor Yellow }
function Bilgi($t) { Write-Host "   $t" }
function Uyari($t) { Write-Host "   ! $t" -ForegroundColor Red }

Write-Host ""
Write-Host "   CUTLOOM · PREMIERE PRO PANELİ" -ForegroundColor Yellow
Write-Host "   Kurguyu Claude'a anlat, Premiere'de yapsın."

# ---------- Node.js ----------
Baslik "Node.js kontrol ediliyor"
$node = Get-Command node -ErrorAction SilentlyContinue
$surum = if ($node) { [int]((& node -v).TrimStart('v').Split('.')[0]) } else { 0 }
if ($surum -lt 18) {
  Uyari "Node.js 18 ya da üstü gerekli (şu an: $(if ($surum) { $surum } else { 'yok' }))."
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    Bilgi "winget ile Node.js LTS kuruluyor..."
    & winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $node = Get-Command node -ErrorAction SilentlyContinue
  }
  if (-not $node) { throw "Node.js kurulamadı. https://nodejs.org adresinden LTS sürümünü kurup bu dosyayı yeniden çalıştır." }
}
$nodeYol = (Get-Command node).Source
Bilgi "Node.js $(& node -v) ($nodeYol)"

# ---------- sunucu ----------
Baslik "Claude bağlantısı kuruluyor"
New-Item -ItemType Directory -Force $Hedef | Out-Null
foreach ($k in 'sunucu', 'stiller') {
  $d = Join-Path $Hedef $k
  if (Test-Path $d) { Remove-Item -Recurse -Force $d }
  Copy-Item -Recurse (Join-Path $Paket $k) $d
}
Copy-Item -Force (Join-Path $Paket 'package.json') $Hedef
$kilit = Join-Path $Paket 'package-lock.json'
if (Test-Path $kilit) { Copy-Item -Force $kilit $Hedef }
Push-Location $Hedef
try {
  Bilgi "Paketler indiriliyor (ilk kurulumda birkaç dakika)..."
  & npm install --omit=dev --no-audit --no-fund --loglevel=error
  if ($LASTEXITCODE -ne 0) { throw "npm install başarısız." }
} finally { Pop-Location }
$giris = Join-Path $Hedef 'sunucu\index.js'
# panelin servisi bulup başlatabilmesi için
$ayarYol = Join-Path (Split-Path $Hedef) 'ayar.json'
[pscustomobject]@{ node = $nodeYol; servis = (Join-Path $Hedef 'sunucu\servis.js') } | ConvertTo-Json | ForEach-Object { [IO.File]::WriteAllText($ayarYol, $_, (New-Object Text.UTF8Encoding $false)) }

# ---------- panel ----------
Baslik "Premiere paneli kuruluyor"
$panel = Join-Path $CepKlasor 'com.cutloom.panel'
New-Item -ItemType Directory -Force $CepKlasor | Out-Null
if (Test-Path $panel) { Remove-Item -Recurse -Force $panel }
Copy-Item -Recurse (Join-Path $Paket 'panel') $panel
Bilgi "Panel: $panel"
if (-not $KayitDefteriYok) {
  # İmzasız paneller için Adobe'nin geliştirici ayarı (CEP 9-12)
  foreach ($v in 9..12) {
    $k = "HKCU:\Software\Adobe\CSXS.$v"
    New-Item -Force $k | Out-Null
    Set-ItemProperty $k -Name PlayerDebugMode -Value '1'
  }
  Bilgi "Adobe paneli yükleme izni verildi."
}

# ---------- Claude ----------
Baslik "Claude'a tanıtılıyor"
$sunucuAyari = [pscustomobject]@{ command = $nodeYol; args = @($giris) }
if (-not $ClaudeAyar.Count) {
  $ClaudeAyar = @("$env:APPDATA\Claude\claude_desktop_config.json")
  Get-ChildItem "$env:LOCALAPPDATA\Packages" -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue | ForEach-Object {
    $ClaudeAyar += Join-Path $_.FullName 'LocalCache\Roaming\Claude\claude_desktop_config.json'
  }
}
$eklendi = 0
foreach ($f in $ClaudeAyar) {
  $klasor = Split-Path $f
  if (-not (Test-Path $klasor)) { continue }
  $ayar = if (Test-Path $f) { Get-Content -Raw -Encoding UTF8 $f | ConvertFrom-Json } else { [pscustomobject]@{} }
  if (-not $ayar) { $ayar = [pscustomobject]@{} }
  if (Test-Path $f) { Copy-Item -Force $f "$f.cutloom-yedek" }
  if (-not $ayar.PSObject.Properties['mcpServers']) { $ayar | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) }
  if ($ayar.mcpServers.PSObject.Properties['cutloom']) { $ayar.mcpServers.cutloom = $sunucuAyari }
  else { $ayar.mcpServers | Add-Member -NotePropertyName cutloom -NotePropertyValue $sunucuAyari }
  $json = $ayar | ConvertTo-Json -Depth 20
  [IO.File]::WriteAllText($f, $json, (New-Object Text.UTF8Encoding $false))
  Bilgi "Claude Desktop: $f"
  $eklendi++
}
if (-not $ClaudeCodeYok -and (Get-Command claude -ErrorAction SilentlyContinue)) {
  & claude mcp remove --scope user cutloom 2>$null | Out-Null
  & claude mcp add --scope user cutloom -- $nodeYol $giris | Out-Null
  if ($LASTEXITCODE -eq 0) { Bilgi "Claude Code: eklendi"; $eklendi++ }
}
if (-not $eklendi) { Uyari "Claude Desktop ya da Claude Code bulunamadı. Kurduktan sonra bu dosyayı yeniden çalıştır." }

Baslik "Kurulum bitti"
Write-Host "   1. Claude'u ve Premiere Pro'yu kapatıp yeniden aç." -ForegroundColor Green
Write-Host "   2. Premiere'de: Pencere > Uzantılar > Cutloom" -ForegroundColor Green
Write-Host "   3. Claude'a yaz: 'Premiere'deki sekansın sessizliklerini kes.'" -ForegroundColor Green
Write-Host "   Konuşmayı yazıya dökme ilk kullanımda bir kez ~250 MB model indirir."
