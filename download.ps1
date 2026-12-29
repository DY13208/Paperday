$ErrorActionPreference='Stop'
foreach($platform in 'win32-x64','darwin-arm64','darwin-x64'){
$file="electron-v45.8.2-$platform.zip"
if(!(Test-Path "build/$file")){curl.exe -fsSL --retry 3 "https://github.com/electron/electron/releases/download/v45.8.2/$file" -o "build/$file"}
if(!(Select-String -SimpleMatch "$((Get-FileHash build/$file).Hash) *$file" build/sums.txt)){throw $file}
Write-Output "$file OK"
}
