param([switch] $NoOpen, [switch] $Watch, [string] $Root = (Join-Path $PSScriptRoot '..'), [ValidateRange(1,65535)] [int] $Port = 43180)
$ErrorActionPreference = 'Stop'
$Address = "http://127.0.0.1:$Port"
$Root = (Resolve-Path -LiteralPath $Root).ProviderPath
$runtime = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
if (!(Test-Path -LiteralPath $runtime -PathType Leaf)) { $runtime = (Get-Command node.exe -CommandType Application).Source }
$major = & $runtime -p "process.versions.node.split('.')[0]"
if ([int]$major -lt 24) { throw 'Node.js 24 or newer is required.' }
$ExpectedId = & $runtime (Join-Path $PSScriptRoot 'server.cjs') --root $Root --root-id
if ($LASTEXITCODE -ne 0 -or !$ExpectedId) { throw 'Could not validate the selected Studio data directory.' }
function Get-ZaizaiStudioStatus {
  try {
    $info = Invoke-RestMethod -Uri "$Address/api/health" -TimeoutSec 2 -Method Get
  } catch { return $false }
  if ($info.service -ne 'zaizai-studio-v1' -or $info.rootId -ne $ExpectedId) {
    throw "Port $Port belongs to another workspace or an older Studio. Choose a different port with -Port."
  }
  return $true
}
if (!(Get-ZaizaiStudioStatus)) {
  $logdir = Join-Path $Root 'outputs\studio-v1-local'
  New-Item -ItemType Directory -Path $logdir -Force | Out-Null
  $arglist = @('server.cjs','--root',('"' + $Root + '"'),'--port',"$Port")
  if ($Watch) { $arglist = @('--watch','--watch-preserve-output') + $arglist }
  $handle = Start-Process -FilePath $runtime -ArgumentList $arglist -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logdir 'service.out.log') -RedirectStandardError (Join-Path $logdir 'service.error.log')
  for ($i=0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 350
    if (Get-ZaizaiStudioStatus) { break }
    if ($handle.HasExited) { break }
  }
  if (!(Get-ZaizaiStudioStatus)) { throw "Could not start Studio. Check $logdir\service.error.log" }
}
Write-Output $Address
if (!$NoOpen) { Start-Process -FilePath $Address }

