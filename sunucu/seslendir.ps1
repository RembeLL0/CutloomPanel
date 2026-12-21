# Windows sesleriyle metni WAV dosyasına okur (Cutloom seslendirme)
param([string]$Metin, [string]$Cikti, [string]$Ses = '', [double]$Hiz = 1.0, [switch]$Liste)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Bekle($op, [Type]$tur) { $t = $asTask.MakeGenericMethod($tur).Invoke($null, @($op)); $t.Wait(); $t.Result }
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
if ($Liste) { [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | ForEach-Object { $_.DisplayName + '|' + $_.Language + '|' + $_.Gender }; return }
$v = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -eq $Ses } | Select-Object -First 1
if (-not $v) { $v = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like 'tr*' } | Select-Object -First 1 }
if ($v) { $s.Voice = $v }
$s.Options.SpeakingRate = $Hiz
$akis = Bekle ($s.SynthesizeTextToStreamAsync($Metin)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$boy = [uint32]$akis.Size
$okuyucu = New-Object Windows.Storage.Streams.DataReader($akis.GetInputStreamAt(0))
$null = Bekle ($okuyucu.LoadAsync($boy)) ([uint32])
$bayt = New-Object byte[] $boy
$okuyucu.ReadBytes($bayt)
[IO.File]::WriteAllBytes($Cikti, $bayt)
