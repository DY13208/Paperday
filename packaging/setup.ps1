$ErrorActionPreference='Stop'
$dir='build/dmgtools'
New-Item -ItemType Directory -Force $dir|Out-Null
function Get-PaperdayTool($name,$url,$hashCode) {
 $target=Join-Path $dir $name
 if(!(Test-Path $target)){curl.exe -fsSL --retry 3 $url -o $target}
 if((Get-FileHash $target).Hash -ne $hashCode){throw "Checksum error for $name"}
}
Get-PaperdayTool 'dmg-src.tar.gz' 'https://codeload.github.com/planetbeing/libdmg-hfsplus/tar.gz/7ac55ec64c96f7800d9818ce64c79670e7f02b67' '56fbdc48ec110966342f0ecddd6f8f89202f4143ed2a3336e42bbf88f940850c'
Get-PaperdayTool 'rc.tar.gz' 'https://github.com/indygreg/apple-platform-rs/releases/download/apple-codesign/0.29.0/apple-codesign-0.29.0-x86_64-unknown-linux-musl.tar.gz' 'dbe85cedd8ee4217b64e9a0e4c2aef92ab8bcaaa41f20bde99781ff02e600002'
Get-PaperdayTool 'ds.zip' 'https://files.pythonhosted.org/packages/48/9d/ced6d5b2d74d6b30e8afbb384fe7425e521ce963053a72984865aa6a326c/ds_store-1.3.4-py3-none-any.whl' '6d8ae662921846c96b03c244a92aab19a5b4fb3d9cada118fc83cace9250f049'
Get-PaperdayTool 'alias.zip' 'https://files.pythonhosted.org/packages/ef/5f/27dfff0e5ae012b4ddcf9db0357f64d51213b881dcef7d9acdedbf5ba42b/mac_alias-2.2.4-py3-none-any.whl' 'c20f95f75d7f966dd8ea2f84c317d4ff4abee0db9cc8a13b454891c15aa04226'
if($args -contains '-fetchOnly'){return}
Get-Content packaging/nsis.Dockerfile -Raw | docker build -t paperday-nsis:1 -
if($LASTEXITCODE){throw 'NSIS build failed'}
docker build -t paperday-mac:1 -f packaging/mac.Dockerfile $dir
if($LASTEXITCODE){throw 'DMG builder failed'}
