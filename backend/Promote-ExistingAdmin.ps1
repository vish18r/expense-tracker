[CmdletBinding()]
param([switch]$Local, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$settings = @{
    SPRING_DATASOURCE_URL = @('DB_URL','spring.datasource.url')
    SPRING_DATASOURCE_USERNAME = @('DB_USERNAME','spring.datasource.username')
    SPRING_DATASOURCE_PASSWORD = @('DB_PASSWORD','spring.datasource.password')
}
$path = if ($Local) { 'src/main/resources/application-local.properties' } else { '.env' }
$values = @{}
$file = Join-Path $PSScriptRoot $path
if (Test-Path -LiteralPath $file) {
    foreach ($line in [IO.File]::ReadAllLines($file)) {
        if ($line -match '^\s*([a-zA-Z_.]+)\s*=(.*)$') {
            $values[$Matches[1]] = $Matches[2].Trim()
        }
    }
}
$original = @{}
Push-Location -LiteralPath $PSScriptRoot
try {
    foreach ($key in $settings.Keys) {
        $original[$key] = [Environment]::GetEnvironmentVariable($key)
        $aliasKey,$localKey = $settings[$key]
        $value = if ($Local) { $values[$localKey] } else {
            @($original[$key], [Environment]::GetEnvironmentVariable($aliasKey), $values[$key], $values[$aliasKey]) |
                Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -First 1
        }
        if ([string]::IsNullOrWhiteSpace($value)) { throw "Missing $key in $path or process environment." }
        [Environment]::SetEnvironmentVariable($key,$value)
    }
    if ($Local -and $env:SPRING_DATASOURCE_URL -notmatch '^jdbc:postgresql://(localhost|127\.0\.0\.1)[:/]') {
        throw 'Local mode requires a loopback PostgreSQL URL.'
    }
    mvn -q -DskipTests package
    if ($LASTEXITCODE -ne 0) { throw 'Backend build failed.' }
    $jars = @(Get-ChildItem -LiteralPath target -Filter '*.jar' -File | Where-Object { $_.Name -notmatch '-(sources|javadoc|tests)\.jar$' })
    if ($jars.Count -ne 1) { throw 'Expected exactly one backend application JAR.' }
    $mode = if ($CheckOnly) { '--check-admin-database' } else { '--promote-existing-super-admin' }
    java -jar $jars[0].FullName $mode
    if ($LASTEXITCODE -ne 0) { throw 'Database check or promotion failed.' }
} finally {
    foreach ($key in $original.Keys) { [Environment]::SetEnvironmentVariable($key,$original[$key]) }
    Pop-Location
}
