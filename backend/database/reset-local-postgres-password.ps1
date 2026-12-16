$ErrorActionPreference = 'Stop'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Ejecuta este archivo desde PowerShell como administrador.'
}

$pgData = 'C:\Program Files\PostgreSQL\18\data'
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$hbaPath = Join-Path $pgData 'pg_hba.conf'
$pgCtlPath = Join-Path $pgBin 'pg_ctl.exe'
$psqlPath = Join-Path $pgBin 'psql.exe'

foreach ($requiredPath in @($hbaPath, $pgCtlPath, $psqlPath)) {
    if (-not (Test-Path -LiteralPath $requiredPath)) {
        throw "No se encontró el archivo necesario: $requiredPath"
    }
}

$originalBytes = [IO.File]::ReadAllBytes($hbaPath)
$originalText = [IO.File]::ReadAllText($hbaPath)
$temporaryText = [regex]::Replace(
    $originalText,
    '(?m)^(\s*host\s+all\s+all\s+127\.0\.0\.1/32\s+)scram-sha-256(\s*(?:#.*)?)$',
    '${1}trust${2}',
    1
)
if ($temporaryText -eq $originalText) {
    throw 'No se encontró la regla SCRAM esperada para 127.0.0.1; no se cambió la configuración.'
}

$configChanged = $false
try {
    [IO.File]::WriteAllText($hbaPath, $temporaryText, [Text.UTF8Encoding]::new($false))
    $configChanged = $true

    & $pgCtlPath reload -D $pgData
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL no aceptó el acceso temporal de localhost.' }

    Write-Host 'En el prompt postgres=# escribe: \password postgres' -ForegroundColor Yellow
    Write-Host 'Ingresa una contraseña nueva dos veces. Psql la ocultará; luego escribe: \q' -ForegroundColor Yellow
    & $psqlPath -X -h 127.0.0.1 -p 5432 -U postgres -d postgres
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL no pudo actualizar la contraseña.' }

    Write-Host 'Contraseña actualizada. Guárdala en un lugar seguro; no la envíes por este chat.' -ForegroundColor Green
}
finally {
    if ($configChanged) {
        [IO.File]::WriteAllBytes($hbaPath, $originalBytes)
        & $pgCtlPath reload -D $pgData
        if ($LASTEXITCODE -ne 0) {
            Restart-Service -Name 'postgresql-x64-18' -Force
            (Get-Service -Name 'postgresql-x64-18').WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
        }
        Write-Host 'Autenticación SCRAM restaurada.' -ForegroundColor Green
    }
}
