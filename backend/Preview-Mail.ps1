# Generate local sample HTML only. No messages are sent.
Push-Location $PSScriptRoot
try {
    mvn "-Dtest=MailPreviewTest" "-DpreviewMail=true" test
    if ($LASTEXITCODE -ne 0) { throw 'Mail preview tests failed' }
    Get-ChildItem -Path target/mail-preview -Filter *.html | Select-Object Name
} finally {
    Pop-Location
}
