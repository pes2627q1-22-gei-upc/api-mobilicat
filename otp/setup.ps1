# Windows version of setup.sh. Run it from any directory with:
#   powershell -ExecutionPolicy Bypass -File otp\setup.ps1
# (-ExecutionPolicy Bypass is only needed if your policy blocks local scripts.)

# Stop on errors and on unset variables
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# A failing native command (curl.exe, docker) does not stop the script by
# itself, so check its exit code, like `set -e` does in setup.sh.
function Invoke-Native([scriptblock]$Command) {
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed with exit code ${LASTEXITCODE}: $($Command.ToString().Trim())"
  }
}

# Work from this script's directory, wherever it is called from
Push-Location $PSScriptRoot
try {
  # Load secrets (TMB_APP_ID, TMB_APP_KEY) from otp/.env, which is not in git.
  # Lines that are not NAME=value (comments, blank lines) are skipped.
  if (-not (Test-Path .env)) {
    throw 'Missing otp/.env, run: cp .env.example .env'
  }
  $dotenv = @{}
  foreach ($line in Get-Content .env) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') {
      $dotenv[$Matches[1]] = $Matches[2].Trim('"', "'")
    }
  }
  foreach ($name in 'TMB_APP_ID', 'TMB_APP_KEY') {
    if (-not $dotenv[$name]) {
      throw "Missing $name in otp/.env"
    }
  }

  # create directory for data and config

  New-Item -ItemType Directory -Force catalonia | Out-Null

  # download OSM Catalonia Map
  # Use curl.exe (shipped with Windows 10+): in Windows PowerShell, plain
  # `curl` is an alias of Invoke-WebRequest.

  Invoke-Native { curl.exe -fL https://download.geofabrik.de/europe/spain/cataluna/cataluna-latest.osm.pbf -o catalonia/osm.pbf }

  # download GTFS

  ## Rodalies Renfe
  Invoke-Native { curl.exe -fL https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip -o catalonia/rodalies_renfe_gtfs.zip }

  ## FGC

  Invoke-Native { curl.exe -fL https://www.fgc.cat/google/google_transit.zip -o catalonia/fgc_gtfs.zip }

  ## TMB

  Invoke-Native { curl.exe -fL "https://api.tmb.cat/v1/static/datasets/gtfs.zip?app_id=$($dotenv.TMB_APP_ID)&app_key=$($dotenv.TMB_APP_KEY)" -o catalonia/tmb_gtfs.zip }

  ## AMB

  Invoke-Native { curl.exe -fL https://www.ambmobilitat.cat/OpenData/google_transit.zip -o catalonia/amb_gtfs.zip }

  ## Generalitat Providers

  Invoke-Native { curl.exe -fL https://territori.gencat.cat/web/.content/home/serveis/visors-cartografia/bases-cartografiques/infraestructures-mobilitat/autobusos-interurbans/busos-interurbans-GTFS.zip -o catalonia/generalitat_gtfs.zip }

  ## TRAM (Trambaix and Trambesòs, one feed each). Each file only covers the
  ## next 30 days: run this script at least once a month, or TRAM disappears
  ## from the routes.

  Invoke-Native { curl.exe -fL --proto '=https' --proto-redir '=https' https://opendata.tram.cat/GTFS/zip/TBX.zip -o catalonia/tram_tbx_gtfs.zip }
  Invoke-Native { curl.exe -fL --proto '=https' --proto-redir '=https' https://opendata.tram.cat/GTFS/zip/TBS.zip -o catalonia/tram_tbs_gtfs.zip }

  # Pull new image if it exists.

  Invoke-Native { docker compose pull }

  # Copy all JSON Configurations to the running folder.

  Copy-Item config/*.json catalonia/

  # Stop the OTP service from running. Needed since we need the RAM.

  Invoke-Native { docker compose down }

  # build graph and save it onto the host system via the volume.
  # Uses the compose service so the image (and its pinned version) matches the one that serves it.

  Invoke-Native { docker compose run --rm --no-deps otp --build --save }

  # load and serve graph

  Invoke-Native { docker compose up -d }
}
finally {
  Pop-Location
}
