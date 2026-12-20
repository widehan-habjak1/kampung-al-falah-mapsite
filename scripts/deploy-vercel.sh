#!/bin/sh
# Builds and publishes kampungalfalah.vercel.app from this laptop.
# Only dist/ is uploaded: local-data/ and Blender sources never leave the machine.
set -e
cd "$(dirname "$0")/.."
npm run export:residents
npm run build
cp vercel.json dist/
printf '.env*\n.gitignore\n.vercel\n' > dist/.vercelignore
cd dist
npx --yes vercel@latest link --yes --project kampungalfalah --scope aitch-team
npx --yes vercel@latest deploy --prod --yes --scope aitch-team
