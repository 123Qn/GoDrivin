// Detect the local IP address and write it to .env for Expo to use as the API URL.
const os = require('os');
const fs = require('fs');
const path = require('path');

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  const excludedKeywords = ['vmware', 'virtualbox', 'vethernet', 'hyper-v', 'wsl', 'vmnet'];

  const candidates = [];

  for (const name of Object.keys(interfaces)) {
    const lowerName = name.toLowerCase();
    const isExcluded = excludedKeywords.some((kw) => lowerName.includes(kw));

    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        candidates.push({ name, address: iface.address, isExcluded });
      }
    }
  }

  // Debug: print the found candidates
  console.log('Found network interfaces:', candidates);

  // prefer the first non-excluded candidate
  const preferred = candidates.find((c) => !c.isExcluded);
  if (preferred) return preferred.address;

  // Fallback: take the first candidate if all are excluded
  return candidates[0]?.address || null;
}

const ip = getLocalIp();

if (!ip) {
  console.error('could not detect local IP address. Please check your network connection.');
  process.exit(1);
}

const apiUrl = `http://${ip}:8000`;
const envPath = path.join(__dirname, '..', '.env');

let envContent = '';
if (fs.existsSync(envPath)) {
  envContent = fs.readFileSync(envPath, 'utf8');
}

const lines = envContent
  .split('\n')
  .filter((line) => !line.startsWith('EXPO_PUBLIC_API_URL='));

lines.push(`EXPO_PUBLIC_API_URL=${apiUrl}`);

fs.writeFileSync(envPath, lines.filter(Boolean).join('\n') + '\n');

console.log(`Set EXPO_PUBLIC_API_URL=${apiUrl}`);
console.log(`(Current machine IP: ${ip})`);