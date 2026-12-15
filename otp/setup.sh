#!/usr/bin/env bash
# Stop on errors (-e), on unset variables (-u) and on failures inside pipes
set -euo pipefail

# Work from this script's directory, wherever it is called from
cd "$(dirname "$0")"

# Load secrets (TMB_APP_ID, TMB_APP_KEY) from otp/.env, which is not in git.
# `set -a` exports every variable defined while sourcing.
if [ ! -f .env ]; then
  echo "Missing otp/.env, run: cp .env.example .env" >&2
  exit 1
fi
set -a
source .env
set +a

# create directory for data and config

mkdir -p catalonia

# download OSM Catalonia Map

curl -fL https://download.geofabrik.de/europe/spain/cataluna/cataluna-latest.osm.pbf -o catalonia/osm.pbf

# download GTFS

## Rodalies Renfe
curl -fL https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip -o catalonia/rodalies_renfe_gtfs.zip

## FGC

curl -fL https://www.fgc.cat/google/google_transit.zip -o catalonia/fgc_gtfs.zip

## TMB

curl -fL "https://api.tmb.cat/v1/static/datasets/gtfs.zip?app_id=${TMB_APP_ID}&app_key=${TMB_APP_KEY}" -o catalonia/tmb_gtfs.zip

## AMB

curl -fL https://www.ambmobilitat.cat/OpenData/google_transit.zip -o catalonia/amb_gtfs.zip

## Generalitat Providers

curl -fL https://territori.gencat.cat/web/.content/home/serveis/visors-cartografia/bases-cartografiques/infraestructures-mobilitat/autobusos-interurbans/busos-interurbans-GTFS.zip -o catalonia/generalitat_gtfs.zip

## TRAM (Trambaix and Trambesòs, one feed each). Each file only covers the
## next 30 days: run this script at least once a month, or TRAM disappears
## from the routes.

curl -fL --proto '=https' --proto-redir '=https' https://opendata.tram.cat/GTFS/zip/TBX.zip -o catalonia/tram_tbx_gtfs.zip
curl -fL --proto '=https' --proto-redir '=https' https://opendata.tram.cat/GTFS/zip/TBS.zip -o catalonia/tram_tbs_gtfs.zip

# Pull new image if it exists.

docker compose pull

# Copy all JSON Configurations to the running folder.

cp config/*.json catalonia/

# Stop the OTP service from running. Needed since we need the RAM.

docker compose down

# build graph and save it onto the host system via the volume.

docker compose run --rm --no-deps otp --build --save

# load and serve graph

docker compose up -d
