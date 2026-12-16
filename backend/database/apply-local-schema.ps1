$ErrorActionPreference = 'Stop'

$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Ejecuta este archivo como administrador para crear la base local.'
}

$pgData = 'C:\Program Files\PostgreSQL\18\data'
$pgBin = 'C:\Program Files\PostgreSQL\18\bin'
$serviceName = 'postgresql-x64-18'
$hbaPath = Join-Path $pgData 'pg_hba.conf'
$pgCtlPath = Join-Path $pgBin 'pg_ctl.exe'
$psqlPath = Join-Path $pgBin 'psql.exe'
$createdbPath = Join-Path $pgBin 'createdb.exe'
$schemaPath = Join-Path $PSScriptRoot 'V1__core_schema.sql'
$runLogPath = Join-Path $env:TEMP 'luna-vet-apply-local-schema.log'

function Write-RunLog([string]$message) {
    $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    Add-Content -LiteralPath $runLogPath -Value "$stamp $message" -Encoding UTF8
}

Set-Content -LiteralPath $runLogPath -Value 'Inicio de aplicación local.' -Encoding UTF8

foreach ($requiredPath in @($hbaPath, $pgCtlPath, $psqlPath, $createdbPath, $schemaPath)) {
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

    $reloadOutput = & $pgCtlPath reload -D $pgData 2>&1
    $reloadExitCode = $LASTEXITCODE
    Write-RunLog "Recarga temporal: código $reloadExitCode; $($reloadOutput -join ' ')"
    if ($reloadExitCode -ne 0) { throw 'PostgreSQL no aceptó la recarga temporal de localhost.' }

    $dbExistsOutput = & $psqlPath -X -h 127.0.0.1 -p 5432 -U postgres -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'luna_vet'" 2>&1
    $queryExitCode = $LASTEXITCODE
    $dbExists = ([string]($dbExistsOutput -join "`n")).Trim()
    Write-RunLog "Consulta de base: código $queryExitCode; salida '$dbExists'"
    if ($queryExitCode -ne 0) { throw "No se pudo conectar con PostgreSQL local: $dbExists" }

    if ($dbExists -ne '1') {
        $createOutput = & $createdbPath -h 127.0.0.1 -p 5432 -U postgres luna_vet 2>&1
        $createExitCode = $LASTEXITCODE
        Write-RunLog "Creación de base: código $createExitCode; $($createOutput -join ' ')"
        if ($createExitCode -ne 0) { throw "No se pudo crear la base luna_vet: $($createOutput -join ' ')" }
    }

    $schemaOutput = & $psqlPath -X -h 127.0.0.1 -p 5432 -U postgres -d luna_vet -v ON_ERROR_STOP=1 -f $schemaPath 2>&1
    $schemaExitCode = $LASTEXITCODE
    Write-RunLog "Aplicación del esquema: código $schemaExitCode; $($schemaOutput -join ' ')"
    if ($schemaExitCode -ne 0) { throw "No se pudo aplicar el esquema SQL: $($schemaOutput -join ' ')" }

    $tables = @(& $psqlPath -X -h 127.0.0.1 -p 5432 -U postgres -d luna_vet -tAc "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('clinics','owners','pets','appointments') ORDER BY tablename" 2>&1)
    $tableQueryExitCode = $LASTEXITCODE
    Write-RunLog "Verificación de tablas: código $tableQueryExitCode; $($tables -join ', ')"
    if ($tableQueryExitCode -ne 0) { throw "No se pudieron verificar las tablas: $($tables -join ' ')" }
    if ($tables.Count -ne 4) { throw 'La verificación no encontró las cuatro tablas esperadas.' }

    Write-Host 'Base creada/verificada: luna_vet' -ForegroundColor Green
    Write-Host 'Tablas: clinics, owners, pets, appointments' -ForegroundColor Green
    Write-RunLog 'Éxito: base y cuatro tablas verificadas.'
}
catch {
    Write-RunLog "ERROR: $($_.Exception.Message)"
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    throw
}
finally {
    if ($configChanged) {
        [IO.File]::WriteAllBytes($hbaPath, $originalBytes)
        $restoreOutput = & $pgCtlPath reload -D $pgData 2>&1
        $restoreExitCode = $LASTEXITCODE
        Write-RunLog "Restauración SCRAM: código $restoreExitCode; $($restoreOutput -join ' ')"
        if ($restoreExitCode -ne 0) {
            Restart-Service -Name $serviceName -Force
            (Get-Service -Name $serviceName).WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
        }
        Write-Host 'Autenticación SCRAM restaurada.' -ForegroundColor Green
        Write-RunLog 'Autenticación SCRAM restaurada.'
    }
}

