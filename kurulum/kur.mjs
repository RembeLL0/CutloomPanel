// Kurulum programının son adımı: servisi panele ve Claude'a tanıtır. --kaldir ile geri alır.
// Kurulum klasöründeki node.exe ile çalışır: node kur.mjs [--kaldir]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KALDIR = process.argv.includes('--kaldir');
const APPDATA = process.env.APPDATA, LOCAL = process.env.LOCALAPPDATA;
const node = process.execPath, giris = path.join(KOK, 'sunucu', 'index.js');
const yaz = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2));
const oku = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')) || {}; } catch { return null; } };

// panelin servisi bulup başlatabilmesi için
const ayar = path.join(APPDATA, 'Cutloom', 'ayar.json');
if (KALDIR) fs.rmSync(ayar, { force: true });
else { fs.mkdirSync(path.dirname(ayar), { recursive: true }); yaz(ayar, { node, servis: path.join(KOK, 'sunucu', 'servis.js') }); }

// Claude Desktop (normal kurulum + Microsoft Store sürümü)
const ayarlar = [path.join(APPDATA, 'Claude', 'claude_desktop_config.json')];
try {
  for (const d of fs.readdirSync(path.join(LOCAL, 'Packages'))) if (d.startsWith('Claude_'))
    ayarlar.push(path.join(LOCAL, 'Packages', d, 'LocalCache', 'Roaming', 'Claude', 'claude_desktop_config.json'));
} catch {}
let eklendi = 0;
for (const f of ayarlar) {
  if (!fs.existsSync(path.dirname(f))) continue;
  const var_ = fs.existsSync(f), a = var_ ? oku(f) : {};
  if (a === null) { console.log('Okunamadı, dokunulmadı: ' + f); continue; }
  if (KALDIR) {
    if (a.mcpServers && a.mcpServers.cutloom) { delete a.mcpServers.cutloom; yaz(f, a); }
    continue;
  }
  if (var_) fs.copyFileSync(f, f + '.cutloom-yedek');
  a.mcpServers = a.mcpServers || {};
  a.mcpServers.cutloom = { command: node, args: [giris] };
  yaz(f, a);
  console.log('Claude Desktop: ' + f);
  eklendi++;
}

// Claude Code (kuruluysa)
const claude = (args) => spawnSync('claude', args, { shell: true, stdio: 'ignore', windowsHide: true }).status;
if (claude(['--version']) === 0) {
  claude(['mcp', 'remove', '--scope', 'user', 'cutloom']);
  if (!KALDIR && claude(['mcp', 'add', '--scope', 'user', 'cutloom', '--', `"${node}"`, `"${giris}"`]) === 0) { console.log('Claude Code: eklendi'); eklendi++; }
}
if (!KALDIR && !eklendi) console.log('Claude bulunamadı (panel yine de çalışır).');
