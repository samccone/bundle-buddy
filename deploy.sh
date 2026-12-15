set -e

pnpm run build
rm -rf deploy/bundle-buddy/www
mkdir -p deploy/bundle-buddy/www
cp -r build/. deploy/bundle-buddy/www
cd deploy/bundle-buddy
gcloud app deploy --project=bundle-buddy
