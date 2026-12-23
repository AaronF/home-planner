// "Is there a newer version?" from the GitHub releases of the repo in package.json. No installing:
// that needs the app signed with an Apple Developer ID; this just points people at the download.

// '1.2.10' > '1.2.9'; a leading v is ignored.
export function isNewer(latest, current) {
  const parse = v => v.replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
  const [a, b] = [parse(latest), parse(current)];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
}

// The latest release as { version, url }, or null if GitHub won't say (offline, or a private repo).
export async function latestRelease(repo) {
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const r = await res.json();
    return { version: r.tag_name.replace(/^v/, ''), url: r.html_url };
  } catch {
    return null;
  }
}
