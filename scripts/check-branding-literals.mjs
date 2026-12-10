#!/usr/bin/env node
/**
 * BR-1 guard (docs/modules/content/portal_config/01-DATA_MODEL.md v1.1.0).
 * Rejects hardcoded upstream branding in user-visible source files.
 * Exempt: localStorage/sessionStorage keys (runtime contract), copyright
 * headers, historical .bak files, and technical identifiers (package/module).
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCAN_DIRS = ['src', 'public'];
const SCAN_FILES = ['index.html', 'rsbuild.config.ts', 'rsbuild.config.mock.ts'];
const EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.html', '.css', '.svg']);
const BANNED = /\bOrigStudio\b|\bOrigAdmin\b|\borigstudio\.io\b|\borigstudio\.com\b|\borigadmin\.example\b|\borig-media\b/i;
const EXEMPT_LINE = /(Copyright \(c\)|localStorage|sessionStorage|TOKEN_KEY|USER_KEY|STORAGE_KEY|STORAGE_THEME_KEY|_KEY =|key === 'origstudio|key\?\.startsWith|theme: 'origstudio|colorMode: 'origstudio|themeCss:|registryCache:|@tanstack|design system|Design tokens|pagination configuration|ThemeLoader -|ThemeProvider -|Theme system type|useTheme -)/i;

const violations = [];
function scan(file) {
  if (!fs.existsSync(file)) return;
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  if (rel.includes('.bak') || rel.includes('node_modules') || rel.includes('/dist')) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (BANNED.test(line) && !EXEMPT_LINE.test(line)) {
      violations.push(`${rel}:${i + 1}: ${line.trim().slice(0, 160)}`);
    }
  });
}
for (const dir of SCAN_DIRS) {
  const walk = (p) => {
    for (const e of fs.readdirSync(p, {withFileTypes: true})) {
      const full = path.join(p, e.name);
      if (e.isDirectory()) walk(full);
      else if (EXT.has(path.extname(e.name))) scan(full);
    }
  };
  walk(path.join(ROOT, dir));
}
for (const f of SCAN_FILES) scan(path.join(ROOT, f));

if (violations.length) {
  console.error(`[branding-guard] FAIL — ${violations.length} hardcoded branding literal(s):`);
  violations.forEach((v) => console.error('  ' + v));
  process.exit(1);
}
console.log('[branding-guard] PASS — no hardcoded upstream branding in user-visible files');
