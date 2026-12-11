const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

async function buildReleaseApk() {
  console.log('==================================================');
  console.log('🚀 AUTOMATED APK RELEASE BUILDER WITH DYNAMIC SLUG');
  console.log('==================================================');

  // 1. Read .env to get slug and API URL
  const pwaDir = path.resolve(__dirname);
  const envPath = path.join(pwaDir, '.env');
  let apiBase = 'https://election.digicoders.in';
  let slug = 'digicoders';

  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    const slugMatch = envContent.match(/VITE_DEFAULT_TENANT_SLUG\s*=\s*(.+)/);
    if (slugMatch) slug = slugMatch[1].trim();
    const apiMatch = envContent.match(/VITE_API_BASE_URL\s*=\s*(.+)/);
    if (apiMatch) apiBase = apiMatch[1].trim();
  }

  console.log(`📌 Target Slug: ${slug}`);
  console.log(`🌐 Backend API: ${apiBase}`);

  // 2. Fetch tenant config from backend
  console.log('📡 Fetching tenant branding from backend API...');
  let title = 'Election Demo Portal';
  let logoUrl = '';

  try {
    const res = await fetch(`${apiBase}/config`, {
      headers: { 'x-tenant-slug': slug }
    });
    const json = await res.json();
    const branding = json?.data?.branding || {};
    const tenant = json?.data?.tenant || {};

    title = branding.appName || branding.title || branding.platformName || tenant.name || 'Election Demo Portal';
    logoUrl = branding.pwaIconUrl || branding.logoUrl || branding.logo || '';
    console.log(`✅ App Title: "${title}"`);
    console.log(`✅ Logo Path: "${logoUrl}"`);
  } catch (err) {
    console.warn('⚠️ Could not fetch from backend, using fallback branding:', err.message);
  }

  // 3. Download Logo
  const resDir = path.join(pwaDir, 'android', 'app', 'src', 'main', 'res');
  let logoBuf = null;

  if (logoUrl) {
    try {
      const fullLogoUrl = logoUrl.startsWith('http') ? logoUrl : `${apiBase}${logoUrl}`;
      console.log(`📥 Downloading logo from: ${fullLogoUrl}`);
      const imgRes = await fetch(fullLogoUrl);
      if (imgRes.ok) {
        logoBuf = Buffer.from(await imgRes.arrayBuffer());
        fs.writeFileSync(path.join(pwaDir, 'public', 'app_logo.png'), logoBuf);
        console.log(`✅ Downloaded logo (${logoBuf.length} bytes)`);
      }
    } catch (err) {
      console.warn('⚠️ Failed to download logo:', err.message);
    }
  }

  if (!logoBuf && fs.existsSync(path.join(pwaDir, 'public', 'app_logo.png'))) {
    logoBuf = fs.readFileSync(path.join(pwaDir, 'public', 'app_logo.png'));
  }

  // 4. Update Android Launcher Icons
  if (logoBuf) {
    console.log('🖼️ Updating Android launcher icons (mipmap & drawables)...');
    const mipmaps = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
    for (const m of mipmaps) {
      const dir = path.join(resDir, m);
      if (fs.existsSync(dir)) {
        fs.writeFileSync(path.join(dir, 'ic_launcher.png'), logoBuf);
        fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), logoBuf);
        fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), logoBuf);
      }
    }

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
  }

  // 5. Update strings.xml & capacitor.config.json
  console.log('📝 Updating Android app title...');
  const stringsPath = path.join(resDir, 'values', 'strings.xml');
  if (fs.existsSync(stringsPath)) {
    let stringsXml = fs.readFileSync(stringsPath, 'utf8');
    stringsXml = stringsXml.replace(/<string name="app_name">.*?<\/string>/, `<string name="app_name">${title}</string>`);
    stringsXml = stringsXml.replace(/<string name="title_activity_main">.*?<\/string>/, `<string name="title_activity_main">${title}</string>`);
    fs.writeFileSync(stringsPath, stringsXml);
  }

  const capPath = path.join(pwaDir, 'capacitor.config.json');
  if (fs.existsSync(capPath)) {
    const capJson = JSON.parse(fs.readFileSync(capPath, 'utf8'));
    capJson.appName = title;
    fs.writeFileSync(capPath, JSON.stringify(capJson, null, 2));
  }

  // 6. Build Web App & Sync
  console.log('🔨 Building React web bundle (npm run build)...');
  execSync('npm.cmd run build', { cwd: pwaDir, stdio: 'inherit' });

  console.log('🔄 Syncing with Capacitor Android...');
  execSync('npx.cmd cap sync android', { cwd: pwaDir, stdio: 'inherit' });

  // 7. Gradle Build Release APK
  console.log('⚙️ Compiling Signed Release APK with Gradle...');
  const androidDir = path.join(pwaDir, 'android');
  execSync('.\\gradlew.bat assembleRelease', { cwd: androidDir, stdio: 'inherit' });

  // 8. Copy to project root
  const builtApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  const rootApk = path.join(pwaDir, '..', 'app-release.apk');

  if (fs.existsSync(builtApk)) {
    fs.copyFileSync(builtApk, rootApk);
    const stat = fs.statSync(rootApk);
    console.log('==================================================');
    console.log(`🎉 RELEASE APK CREATED SUCCESSFULLY!`);
    console.log(`📁 File: ${rootApk}`);
    console.log(`📊 Size: ${(stat.size / (1024 * 1024)).toFixed(2)} MB`);
    console.log('==================================================');
  } else {
    console.error('❌ Could not find built APK at:', builtApk);
  }
}

buildReleaseApk().catch(err => {
  console.error('❌ Build failed:', err);
  process.exit(1);
});
