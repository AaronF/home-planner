// Adds one to the build number, so two Mac builds of the same version can be told apart.
// It never goes back down, even when the version changes. macOS shows it in About: Version 1.7.4 (101).
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../package.json', import.meta.url);
const pkg = JSON.parse(readFileSync(file, 'utf8'));
pkg.buildNumber += 1;
pkg.build.buildVersion = String(pkg.buildNumber); // where electron-builder looks for it
writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
console.log(`Home Planner ${pkg.version} (${pkg.buildNumber})`);
