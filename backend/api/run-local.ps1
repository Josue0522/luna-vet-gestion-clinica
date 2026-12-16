$ErrorActionPreference = 'Stop'

$envNames = @('LUNAVET_DB_URL', 'LUNAVET_DB_USERNAME', 'LUNAVET_DB_PASSWORD', 'SPRING_PROFILES_ACTIVE')
$previousValues = @{}
foreach ($name in $envNames) {
    $previousValues[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

$securePassword = Read-Host 'Contraseña del usuario postgres (no se guardará)' -AsSecureString
$passwordPointer = [IntPtr]::Zero
$exitCode = 0
$locationPushed = $false

try {
    $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $env:LUNAVET_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    if (-not $env:LUNAVET_DB_URL) {
        $env:LUNAVET_DB_URL = 'jdbc:postgresql://127.0.0.1:5432/luna_vet'
    }
    if (-not $env:LUNAVET_DB_USERNAME) {
        $env:LUNAVET_DB_USERNAME = 'postgres'
    }
    $env:SPRING_PROFILES_ACTIVE = 'local'

    Push-Location $PSScriptRoot
    $locationPushed = $true
    & ".\mvnw.cmd" spring-boot:run
    $exitCode = $LASTEXITCODE
}
finally {
    if ($locationPushed) {
        Pop-Location
    }
    if ($passwordPointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    }
    $securePassword.Dispose()
    foreach ($name in $envNames) {
        if ($null -eq $previousValues[$name]) {
            Remove-Item "Env:$name" -ErrorAction SilentlyContinue
        } else {
            [Environment]::SetEnvironmentVariable($name, $previousValues[$name], 'Process')
        }
    }
}

exit $exitCode
