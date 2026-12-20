// "Download" buttons start the download straight away: every release carries version-free copies of the
// installers (see .github/workflows/release.yml), so releases/latest/download/<name> is always the newest file.
import { currentOs, type Os } from './os';

const LATEST = 'https://github.com/rsd-06/codecritter/releases/latest/download/';

/** the main installer for each desktop system */
export const PRIMARY: Partial<Record<Os, string>> = {
  windows: 'CodeCritter_x64-setup.exe',
  macos: 'CodeCritter_universal.dmg',
  linux: 'CodeCritter_amd64.AppImage',
};

export const latestUrl = (file: string): string => LATEST + encodeURIComponent(file);

/**
 * Points every `[data-dl-direct]` link at the visitor's installer. After the click the page moves to the
 * download page (install steps, other systems) while the file downloads. Phones and unknown systems keep
 * the plain link to the download page.
 */
export function wireDirectDownloads(onDownloadPage = false): void {
  const os = currentOs();
  const file = PRIMARY[os];
  if (!file) return;
  document.querySelectorAll<HTMLAnchorElement>('[data-dl-direct]').forEach((a) => {
    a.href = latestUrl(file);
    a.addEventListener('click', () => {
      if (onDownloadPage) document.dispatchEvent(new CustomEvent('critter:download-started'));
      else setTimeout(() => location.assign(`/download?started=${os}`), 600);
    });
  });
}
