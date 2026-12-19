import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = 'entrega-manual';
const version = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const root = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173';
await mkdir(out + '/figuras', { recursive: true });
await mkdir('artifacts', { recursive: true });
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(root + '/explore');
  const card = page.getByRole('link', { name: /^Ver ficha de / }).first();
  await card.waitFor();
  await page.screenshot({ path: 'artifacts/manual-inicio.png' });
  await card.click();
  const gallery = page.getByRole('region', { name: /^Galería de / });
  await gallery.locator('img[data-ready="true"]').first().waitFor();
  await page.screenshot({ path: 'artifacts/manual-ficha.png' });
  await page.goto(root + '/map');
  await page.getByRole('button', { name: 'Ver ficha del comercio' }).waitFor();
  await page.locator('.leaflet-marker-icon').first().waitFor();
  await page.screenshot({ path: 'artifacts/manual-mapa.png' });

  let html = await readFile('docs/manual-usuario/guia.html', 'utf8');
  const figures = [...html.matchAll(/src="artifacts\/([^"]+\.png)"/g)];
  assert.equal(figures.length, 8);
  for (const [, name] of figures) {
    const bytes = await readFile('artifacts/' + name);
    html = html.replace('src="artifacts/' + name + '"', 'src="data:image/png;base64,' + bytes.toString('base64') + '"');
    await copyFile('artifacts/' + name, out + '/figuras/' + name);
  }
  html = html.replaceAll('<code data-version></code>', '<code>' + version.slice(0, 12) + '</code>');
  await writeFile(out + '/Manual_QuePlan.html', html);
  await writeFile(out + '/VERSION.txt', version + '\n');
  await copyFile('docs/manual-usuario/seccion-5.md', out + '/Seccion_5_para_Fran.md');
  const printPage = await browser.newPage();
  await printPage.setContent(html);
  await printPage.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  const pdf = await printPage.pdf({ path: out + '/Manual_QuePlan.pdf', preferCSSPageSize: true, printBackground: true });
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length, 8, 'Una página por tema');
} finally {
  await browser.close();
}
