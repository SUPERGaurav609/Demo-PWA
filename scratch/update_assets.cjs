const fs = require('fs');
const path = require('path');

const resDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const logoPath = path.join(__dirname, '..', 'public', 'app_logo.png');
const logoBuf = fs.readFileSync(logoPath);

// Update mipmaps
const mipmaps = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
for (const m of mipmaps) {
  const dir = path.join(resDir, m);
  if (fs.existsSync(dir)) {
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), logoBuf);
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), logoBuf);
    fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), logoBuf);
  }
}

// Update drawables
const drawables = [
  'drawable',
  'drawable-port-mdpi', 'drawable-port-hdpi', 'drawable-port-xhdpi', 'drawable-port-xxhdpi', 'drawable-port-xxxhdpi',
  'drawable-land-mdpi', 'drawable-land-hdpi', 'drawable-land-xhdpi', 'drawable-land-xxhdpi', 'drawable-land-xxxhdpi'
];
for (const d of drawables) {
  const dir = path.join(resDir, d);
  if (fs.existsSync(dir)) {
    fs.writeFileSync(path.join(dir, 'splash.png'), logoBuf);
  }
}

// Update strings.xml
const stringsPath = path.join(resDir, 'values', 'strings.xml');
let stringsXml = fs.readFileSync(stringsPath, 'utf8');
stringsXml = stringsXml.replace(/<string name="app_name">.*?<\/string>/, '<string name="app_name">Election Demo Portal</string>');
stringsXml = stringsXml.replace(/<string name="title_activity_main">.*?<\/string>/, '<string name="title_activity_main">Election Demo Portal</string>');
fs.writeFileSync(stringsPath, stringsXml);

// Update capacitor.config.json
const capPath = path.join(__dirname, '..', 'capacitor.config.json');
const capJson = JSON.parse(fs.readFileSync(capPath, 'utf8'));
capJson.appName = 'Election Demo Portal';
fs.writeFileSync(capPath, JSON.stringify(capJson, null, 2));

console.log('All icons and titles updated successfully!');
