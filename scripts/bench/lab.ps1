param([Parameter(Mandatory)][string]$Lighthouse)
$ErrorActionPreference = 'Stop'
$rows = @()
$commit = git rev-parse HEAD
foreach ($trial in 1..3) {
  foreach ($path in '/?welcome=1', '/login') {
    $url = "http://127.0.0.1:33109$path"
    & $Lighthouse $url --only-categories=performance,accessibility --output=json --output-path=coverage/lab.json --chrome-flags="--headless" --quiet
    if ($LASTEXITCODE) { throw "Lighthouse failed for $path" }
    $r = Get-Content -Raw coverage/lab.json | ConvertFrom-Json -AsHashtable
    if ($r.runtimeError -or $r.finalDisplayedUrl -ne $url) { throw "Invalid navigation for $path" }
    $a = $r.audits
    $js = $a['resource-summary'].details.items | Where-Object resourceType -eq script
    $rows += [ordered]@{
      commit=$commit
      trial=$trial
      path=$path
      collected=$r.fetchTime
      lighthouse=$r.lighthouseVersion
      browser=$r.environment.hostUserAgent
      performance=$r.categories.performance.score
      accessibility=$r.categories.accessibility.score
      lcpMs=$a['largest-contentful-paint'].numericValue
      cls=$a['cumulative-layout-shift'].numericValue
      tbtMs=$a['total-blocking-time'].numericValue
      scriptTransferBytes=$js.transferSize
      scriptResourceBytes=($a['network-requests'].details.items | Where-Object resourceType -eq Script | Measure-Object resourceSize -Sum).Sum
    }
  }
}
$rows | ConvertTo-Json | Set-Content coverage/frontend.json
