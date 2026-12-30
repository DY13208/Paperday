param([switch]$Initialize)
$ErrorActionPreference='Stop'
$dir=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'PaperdayRelease'
$file=Join-Path $dir 'update-p256.dpapi'
$pub='app/update-public.pem'
$key=[System.Security.Cryptography.ECDsa]::Create([Security.Cryptography.ECCurve+NamedCurves]::nistP256)
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
try{
 if($Initialize){
  if((Test-Path $file) -or (Test-Path $pub)){throw 'Signing identity already exists'}
  New-Item -ItemType Directory -Force $dir | Out-Null
  $raw=$key.ExportPkcs8PrivateKey()
  try{[IO.File]::WriteAllBytes($file,[Security.Cryptography.ProtectedData]::Protect($raw,$null,$scope))}
  finally{[Array]::Clear($raw,0,$raw.Length)}
  [IO.File]::WriteAllText((Join-Path (Get-Location) $pub),$key.ExportSubjectPublicKeyInfoPem().Replace("`r","")+"`n")
  return
 }
 $raw=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,$scope)
 $len=0
 try{$key.ImportPkcs8PrivateKey($raw,[ref]$len)}finally{[Array]::Clear($raw,0,$raw.Length)}
 if($key.ExportSubjectPublicKeyInfoPem().Replace("`r","").Trim() -cne (Get-Content $pub -Raw).Replace("`r","").Trim()){throw 'Wrong release key'}
 $version=(Get-Content app/package.json -Raw|ConvertFrom-Json).version
 $text=Get-Content "dist/Paperday-$version-SHA256SUMS.txt" -Raw
 $sig=$key.SignData([Text.Encoding]::UTF8.GetBytes($text),[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.DSASignatureFormat]::IeeeP1363FixedFieldConcatenation)
 @{checksums=$text;signature=[Convert]::ToBase64String($sig)}|ConvertTo-Json -Compress|Set-Content -Encoding utf8 "dist/Paperday-$version-updates.json"
}finally{$key.Dispose()}

