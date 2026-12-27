#!/usr/bin/env bash
# Runs the browser suite twice, each time from a clean fixture, on a disposable local project.
#   e2e/run.sh                   the images of the installed CLI's version
#   e2e/run.sh --studio IMAGE    the same, with another image of Studio, such as this checkout's
# BASEVEO_CLI names another CLI than the "baseveo" of the PATH, and CHROME_PATH another browser
# than Google Chrome. Loopback ports 54400 to 54402 must be free.
# e2e-results/ then holds the versions and the reports, without a key, a token or a screenshot.
set -euo pipefail
cd "$(dirname "$0")/.."

studio_image=
if [[ "${1:-}" == --studio && -n "${2:-}" && $# -eq 2 ]]; then
  studio_image=$2
elif [[ $# -gt 0 ]]; then
  echo "Usage: e2e/run.sh [--studio IMAGE]" >&2
  exit 2
fi
baseveo=${BASEVEO_CLI:-baseveo}
command -v "$baseveo" > /dev/null || {
  echo "Install the Baseveo CLI, or name it in BASEVEO_CLI: https://baseveo.com/docs" >&2
  exit 2
}

project=$(mktemp -d)
id="studio-e2e-$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')"
envfile="$project/baseveo/.env"
compose=(docker compose --project-name "baseveo-$id" --env-file "$envfile"
  --file "$project/baseveo/.temp/docker-compose.yml")

# Only what this run created, by its random name.
cleanup() {
  if [[ -f "$project/baseveo/.temp/docker-compose.yml" ]]; then
    "${compose[@]}" down --volumes > /dev/null 2>&1 || echo "Remove the project baseveo-$id by hand" >&2
  fi
  rm -rf "$project"
}
trap cleanup EXIT

cli() {
  "$baseveo" --workdir "$project" "$@"
}
# The CLI prints the keys of the project: its output is shown only when it fails, without them.
quietly() {
  if ! "$@" > "$project/output" 2>&1; then
    sed -E 's/[A-Za-z0-9+\/=_.-]{32,}/<hidden>/g' "$project/output" >&2
    return 1
  fi
}

# The CLI starts Studio in its own version, after each reset too: replace it.
use_studio_image() {
  [[ -n "$studio_image" ]] || return 0
  printf 'services:\n  studio:\n    image: "%s"\n' "$studio_image" > "$project/studio.yml"
  quietly "${compose[@]}" --file "$project/studio.yml" up --detach --no-deps --no-build --wait studio
}

quietly cli init --project-id "$id"
cp e2e/fixture.sql "$project/baseveo/migrations/20260101000000_fixture.sql"
cp e2e/seed.sql "$project/baseveo/seed.sql"
echo "Starting a disposable project…"
quietly cli start

rm -rf e2e-results
mkdir e2e-results
status=0
for round in 1 2; do
  quietly cli db reset --yes
  use_studio_image
  echo "Round $round"
  # The keys go through the environment, where no process list shows them.
  (
    set -a
    # shellcheck source=/dev/null
    source "$envfile"
    set +a
    BASEVEO_URL=http://127.0.0.1:54400 STUDIO_URL=http://127.0.0.1:54402 \
      node e2e/studio.ts "e2e-results/round-$round.json"
  ) || status=1
done

{
  "$baseveo" --version
  echo "studio checkout: $(git rev-parse HEAD 2> /dev/null || echo unknown)"
  # shellcheck disable=SC2046 # one argument per container
  docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}: {{.Config.Image}} {{.Image}}' \
    $("${compose[@]}" ps --quiet) | sort
} > e2e-results/versions.txt
cat e2e-results/versions.txt
exit "$status"
