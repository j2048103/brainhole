# 下載安裝精靈需要的 Node.js（官方免安裝版），放在使用者自己的資料夾，不需要管理員權限
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$version = 'v24.24.0'
$arch = 'x64'
$sha = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') {
  $arch = 'arm64'
  $sha = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f'
}
$name = "node-$version-win-$arch"
$home2 = Join-Path $env:LOCALAPPDATA 'brainhole-setup'
$zip = Join-Path $home2 "$name.zip"
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  New-Item -ItemType Directory -Force -Path $home2 | Out-Null
  Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/$version/$name.zip" -OutFile $zip
  if ((Get-FileHash -Algorithm SHA256 -Path $zip).Hash -ne $sha) { throw '下載的檔案不完整' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $tmp = Join-Path $home2 'new'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $tmp)
  $target = Join-Path $home2 "node-$version"
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Move-Item (Join-Path $tmp $name) $target
  Remove-Item -Recurse -Force $tmp
  Remove-Item -Force $zip
} catch {
  Write-Host ''
  Write-Host ('  沒有下載成功：' + $_.Exception.Message)
  exit 1
}
