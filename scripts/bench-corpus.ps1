# Builds the fixed bench corpus with Windows SAPI (16 kHz mono PCM).
# Synthetic speech is a smoke baseline: for real WER numbers drop recordings
# into bench/corpus and add matching rows to manifest.json.
#
#   npm run bench:corpus
param(
  [string]$Out = "bench/corpus",
  [string]$Phrases = "bench/corpus/phrases.json"
)

Add-Type -AssemblyName System.Speech

$items = (Get-Content $Phrases -Raw -Encoding UTF8 | ConvertFrom-Json).phrases
New-Item -ItemType Directory -Force -Path $Out | Out-Null

$format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
  16000,
  [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
  [System.Speech.AudioFormat.AudioChannel]::Mono
)
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$manifest = @()
$index = 0

foreach ($p in $items) {
  $index++
  $culture = switch ($p.lang) {
    "ru" { "ru-RU" }
    "en" { "en-US" }
    "uk" { "uk-UA" }
    default { "en-US" }
  }
  $voice = $synth.GetInstalledVoices() |
    Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like "$culture*" } |
    Select-Object -First 1
  if (-not $voice) {
    Write-Warning "no $culture voice installed, skipped: $($p.text)"
    continue
  }

  $synth.SelectVoice($voice.VoiceInfo.Name)
  $file = "{0}-{1:d2}.wav" -f $p.lang, $index
  $synth.SetOutputToWaveFile((Join-Path $Out $file), $format)
  $synth.Speak($p.text)
  $synth.SetOutputToNull()

  $manifest += [pscustomobject]@{
    file = $file
    text = $p.text
    lang = $p.lang
    tag  = $p.tag
  }
}

$synth.Dispose()

# No BOM: JSON.parse in the bench runner rejects it
$json = ConvertTo-Json -InputObject @($manifest) -Depth 3
[System.IO.File]::WriteAllText((Join-Path $Out "manifest.json"), $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "corpus: $($manifest.Count) clips -> $Out"
