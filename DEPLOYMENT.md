# Run and Deploy
## Local
npm install
npm start

## Test
npm test

## Docker
docker build -t payout-system .
docker run -p 3000:3000 payout-system

## GitHub
git init
git add .
git commit -m "Complete SDE Intern payout management assignment"
git branch -M main
git remote add origin YOUR_PUBLIC_REPOSITORY_URL
git push -u origin main
