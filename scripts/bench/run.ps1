param([Parameter(Mandatory)][string]$Image, [switch]$Dashboard)
$ErrorActionPreference = 'Stop'
$env:BENCH_IMAGE = $Image
$env:ACCESS_TOKEN_SECRET = [guid]::NewGuid().ToString()
$env:REFRESH_TOKEN_SECRET = [guid]::NewGuid().ToString()
$env:MONGODB_URI = 'mongodb://127.0.0.1:37110/fitpro-bench-test'
$env:REDIS_URL = 'redis://127.0.0.1:16390'
$env:BENCH_DATE = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd')
$env:APP_URL = 'http://127.0.0.1:33109'
$dc = @('compose','-p','fitpro-benchmark','-f','scripts/bench/compose.yml')
if (docker @dc ps -aq) { throw 'Use a fresh benchmark stack' }
if ($LASTEXITCODE) { throw 'Docker unavailable' }
New-Item -Force -ItemType Directory coverage | Out-Null
docker @dc up -d
if ($LASTEXITCODE) { throw 'Stack failed to start' }
node --import tsx scripts/bench/api.mjs
if ($LASTEXITCODE) { throw 'Benchmark failed. Check service logs and coverage/api.json' }
$messages = docker @dc logs --no-log-prefix app | Where-Object { $_ -match '"key":"dashboard:' } |
  ForEach-Object { ($_ | ConvertFrom-Json).msg }
$hits = @($messages | Where-Object { $_ -eq 'Cache hit' }).Count
$misses = @($messages | Where-Object { $_ -eq 'Cache miss' }).Count
$report = Get-Content -Raw coverage/api.json | ConvertFrom-Json -AsHashtable
$report.cache = @{hits=$hits; misses=$misses}
$report | ConvertTo-Json -Depth 32 | Set-Content coverage/api.json
if ($hits+$misses -ne 1530) { throw 'Incomplete dashboard cache telemetry' }
if ($Dashboard) {
  node --import tsx scripts/bench/dashboard.mjs
  if ($LASTEXITCODE) { throw 'Dashboard benchmark failed' }
}
