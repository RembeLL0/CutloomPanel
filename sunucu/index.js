#!/usr/bin/env node
// Cutloom: Claude'u Premiere Pro'ya bağlayan MCP sunucusu.
// Cutloom servisi zaten çalışıyorsa (panel başlatmış ya da başka bir Claude oturumu) araçları ona yaptırır.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { merkezKur } from './merkez.js';
import { istemciKur } from './kopru.js';
import { TALIMAT } from './araclar.js';

const kayit = (m) => process.stderr.write(`[cutloom] ${m}\n`);

let merkez = merkezKur({ kayit }), istemci = null;
try {
  await merkez.hazir;
} catch (e) {
  if (e.code !== 'EADDRINUSE') throw e;
  istemci = istemciKur();
  kayit('Cutloom servisi zaten açık; araçlar ona yönlendiriliyor.');
}
const araclar = merkez.araclar;

// istemciyken servis kapanırsa merkez olmayı dene
async function calistir(ad, arg) {
  if (!istemci) return araclar.get(ad).calistir(arg);
  try { return await istemci.cagir(ad, arg); } catch (e) {
    if (istemci.bagli()) throw e;
    const yeni = merkezKur({ kayit });
    try { await yeni.hazir; } catch { throw e; }
    merkez = yeni; istemci = null;
    return merkez.araclar.get(ad).calistir(arg);
  }
}

const server = new McpServer({ name: 'cutloom', version: '0.2.0' }, { instructions: TALIMAT });
for (const t of araclar.values()) {
  server.registerTool(t.ad, { title: t.baslik, description: t.aciklama, inputSchema: t.sema }, async (arg) => {
    try {
      const v = await calistir(t.ad, arg);
      return { content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 1) }] };
    } catch (e) {
      return { content: [{ type: 'text', text: `Hata: ${e.message}` }], isError: true };
    }
  });
}

await server.connect(new StdioServerTransport());
kayit('Claude bağlantısı hazır; panel bekleniyor.');
