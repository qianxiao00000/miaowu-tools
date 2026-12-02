const RECENT_TOOLS_KEY = 'miaowu_recent_tools';
const MAX_RECENT_TOOLS = 8;

export function getRecentToolPaths(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_TOOLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function recordRecentToolPath(path: string): void {
  const clean = path.replace(/^\/+/, '');
  if (!clean || clean.startsWith('categories/')) return;
  const existing = getRecentToolPaths().filter((p) => p !== clean);
  const updated = [clean, ...existing].slice(0, MAX_RECENT_TOOLS);
  try {
    localStorage.setItem(RECENT_TOOLS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event('miaowu-recent-updated'));
  } catch {
    // 忽略存储配额错误
  }
}

export function clearRecentToolPaths(): void {
  try {
    localStorage.removeItem(RECENT_TOOLS_KEY);
    window.dispatchEvent(new Event('miaowu-recent-updated'));
  } catch {
    // 忽略错误
  }
}
