param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$folder = [Environment]::GetFolderPath('Startup')
$linkPath = Join-Path $folder 'InternCube Local Service.lnk'
$startPath = Join-Path $PSScriptRoot 'Start.cmd'
$shellObject = New-Object -ComObject WScript.Shell
$link = $shellObject.CreateShortcut($linkPath)
if ((Test-Path -LiteralPath $linkPath) -and ($link.TargetPath -ne $startPath)) {throw 'An existing shortcut belongs to a different installation.'}
if ($Remove) {
    if (Test-Path -LiteralPath $linkPath) { Remove-Item -LiteralPath $linkPath }
    Write-Output 'InternCube startup disabled.'
} else {
    $link.TargetPath = $startPath
    $link.Arguments = '--background'
    $link.WorkingDirectory = $PSScriptRoot
    $link.WindowStyle = 7
    $link.Description = 'Start local InternCube service on sign-in'
    $link.Save()
    $saved = $shellObject.CreateShortcut($linkPath)
    if ($saved.TargetPath -ne $startPath -or $saved.Arguments -ne '--background') {throw 'Startup verification failed.'}
    Write-Output 'InternCube startup shortcut verified.'
}
