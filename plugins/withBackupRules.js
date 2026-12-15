/**
 * Android Auto Backup rules. The app's data (the database) still goes into the user's Google
 * account backup, so a reinstall or a new phone gets it back. Photos don't: body photos must not
 * leave the phone unless the user puts them in a backup file, and their size would push the app
 * past Auto Backup's 25 MB limit, after which Android backs up nothing at all.
 *
 * Android 12+ reads data_extraction_rules: photos stay out of the cloud backup but still move in a
 * direct phone-to-phone transfer (no <device-transfer> section = everything). Android 8-11 reads
 * full_backup_content, which can't tell the two apart, so there photos are left out of both.
 *
 * The folder names match PROGRESS_DIR (src/lib/progressPhotos.ts) and DIR (src/lib/photos.ts);
 * "file" is the app's files directory, which is expo-file-system's Paths.document.
 */
const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const PHOTO_DIRS = ['progress-photos/', 'exercise-photos/'];
const excludes = (indent) => PHOTO_DIRS.map((dir) => `${indent}<exclude domain="file" path="${dir}" />`).join('\n');

const FILES = {
  'data_extraction_rules.xml': `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludes('    ')}
  </cloud-backup>
</data-extraction-rules>
`,
  'full_backup_content.xml': `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${excludes('  ')}
</full-backup-content>
`,
};

const withBackupRuleFiles = (config) =>
  withDangerousMod(config, [
    'android',
    async (config) => {
      const dir = path.join(config.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      await fs.promises.mkdir(dir, { recursive: true });
      for (const [name, xml] of Object.entries(FILES)) {
        await fs.promises.writeFile(path.join(dir, name), xml);
      }
      return config;
    },
  ]);

const withBackupRuleManifest = (config) =>
  withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    app.$['android:allowBackup'] = 'true';
    app.$['android:dataExtractionRules'] = '@xml/data_extraction_rules';
    app.$['android:fullBackupContent'] = '@xml/full_backup_content';
    return config;
  });

module.exports = (config) => withBackupRuleManifest(withBackupRuleFiles(config));
