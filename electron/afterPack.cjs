const { execFileSync } = require('node:child_process');
const path = require('node:path');

/**
 * Apple Silicon (arm64) macOS requires every Mach-O binary to carry at least
 * a valid ad-hoc signature, otherwise Gatekeeper reports "App is damaged"
 * instead of allowing the user to open it via Privacy & Security.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') {
    return;
  }

  const appName = `${context.packager.appInfo.productFilename}.app`;
  const appPath = path.join(context.appOutDir, appName);
  console.log(`[afterPack] Applying ad-hoc deep codesign to ${appPath}`);

  try {
    execFileSync('xattr', ['-cr', appPath], { stdio: 'inherit' });
  } catch (err) {
    console.warn('[afterPack] xattr -cr warning:', err && err.message ? err.message : err);
  }

  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
    stdio: 'inherit',
  });
};
