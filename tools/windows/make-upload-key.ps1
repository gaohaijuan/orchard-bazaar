# 生成 Google Play 上传密钥（只跑一次）：随机密码用 DPAPI（当前 Windows 用户）加密保存，密码不打印、不落明文。
# 放在 E:\Vault\OrchardBazaar-PlaySigning\：orchardbazaar-upload.p12、passphrase.dpapi、upload-cert.der。
# 已经有密钥就停下，不覆盖（覆盖会让 Play 上已登记的上传证书对不上）。
param([string]$Vault = 'E:\Vault\OrchardBazaar-PlaySigning')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$jdk = @($env:JAVA_HOME, 'C:\work\android\jdk\jdk-17.0.21+9') | Where-Object { $_ -and (Test-Path (Join-Path $_ 'bin\keytool.exe')) } | Select-Object -First 1
if (!$jdk) { throw '找不到 JDK（keytool）' }
$keytool = Join-Path $jdk 'bin\keytool.exe'
$p12 = Join-Path $Vault 'orchardbazaar-upload.p12'
$dp = Join-Path $Vault 'passphrase.dpapi'
$der = Join-Path $Vault 'upload-cert.der'
if ((Test-Path $p12) -or (Test-Path $dp)) { throw "已经有上传密钥：$Vault（不覆盖）" }
New-Item -ItemType Directory -Force $Vault | Out-Null
$bytes = New-Object byte[] 24
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$pass = [Convert]::ToBase64String($bytes).Replace('+', 'A').Replace('/', 'B').Replace('=', '')
$enc = [Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($pass), $null, 'CurrentUser')
[IO.File]::WriteAllBytes($dp, $enc)
$env:OB_UPLOAD_PASS = $pass
try {
    & $keytool -genkeypair -keystore $p12 -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000 `
        -dname 'CN=Tengda Games, O=Zhengzhou Tengda Games Technology Co. Ltd., C=CN' -storepass:env OB_UPLOAD_PASS -keypass:env OB_UPLOAD_PASS 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "keytool 失败（$LASTEXITCODE）" }
    & $keytool -exportcert -keystore $p12 -storetype PKCS12 -alias upload -storepass:env OB_UPLOAD_PASS -file $der 2>&1 | Out-Null
    $info = & $keytool -list -v -keystore $p12 -storetype PKCS12 -alias upload -storepass:env OB_UPLOAD_PASS 2>&1
} finally {
    Remove-Item Env:OB_UPLOAD_PASS -ErrorAction SilentlyContinue
    $pass = $null
}
$info | Select-String -Pattern 'SHA1:|SHA256:|Valid|有效' | ForEach-Object { Write-Output ("CERT " + $_.Line.Trim()) }
Write-Output "KEY_DONE $Vault"
