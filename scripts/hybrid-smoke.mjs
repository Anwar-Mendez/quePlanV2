import './hybrid-transport-smoke.mjs';
import assert from 'node:assert/strict';
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert.ok(url && key, 'Configurar URL y publishable key');
// La cuota por cliente admite 6 solicitudes válidas por minuto: el smoke se espacia
// entre ventanas en lugar de relajar el límite de producción.
const LIMITE_POR_MINUTO = 6;
const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));
let ventana = 0;
let usadas = 0;
async function esperarTurno() {
  for (;;) {
    const ahora = Date.now();
    const inicio = Math.floor(ahora / 60000) * 60000;
    if (inicio !== ventana) { ventana = inicio; usadas = 0; }
    if (usadas < LIMITE_POR_MINUTO) { usadas += 1; return; }
    await dormir(inicio + 60000 - ahora + 100);
  }
}
async function request(body, status = 200) {
  // Las peticiones que se espera rechazar (400) no consumen cuota del servidor.
  const consume = status === 200;
  for (let intento = 0; ; intento += 1) {
    if (consume) await esperarTurno();
    const response = await fetch(url.replace(/\/$/, '') + '/functions/v1/buscar-lugares-hibrido', {
      method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({rankingVersion:2,...body}), signal: AbortSignal.timeout(60000),
    });
    if (consume && response.status === 429 && intento < 2) {
      const espera = Number(response.headers.get('retry-after') ?? 60);
      if (!Number.isFinite(espera) || espera < 0 || espera > 120)
        throw Error('Cuota no disponible para este smoke; Retry-After: ' + espera + 's. Repetir tras el reset.');
      console.warn(`Cuota del cliente agotada; esperando ${espera}s según Retry-After`);
      ventana = 0; usadas = 0;
      await dormir(espera * 1000 + 100);
      continue;
    }
    assert.equal(response.status, status);
    return response.json();
  }
}
const context = await request({audience:'residente',company:'pareja',intention:'comer-conversar',minBudget:150,maxBudget:400,query:'cafetería tranquila para conversar',limit:3});
assert.equal(context.modo,'hibrido');
assert.equal(context.version_ranking,2);
assert.ok(context.resultados.length > 0 && context.resultados.length <= 3);
for (const [i,p] of context.resultados.entries()) {
  assert.ok(Number.isFinite(p.similitud) && p.similitud >= -1 && p.similitud <= 1);
  assert.ok(p.precio_max_mxn <= 400 && p.precio_max_mxn >= 150);
  assert.ok(p.etiquetas_slugs.includes('pareja') && p.etiquetas_slugs.includes('comer-conversar'));
  assert.ok(Number.isFinite(p.score) && p.score >= 0 && p.score <= 1);
  assert.ok(p.razones.some(r=>r.includes('dentro del límite')));
  assert.ok(p.razones.some(r=>r.includes('Intención registrada')));
  if (i) assert.ok(context.resultados[i-1].score >= p.score);
}
const creative = await request({company:'amigos',intention:'crear-aprender',query:'pintar y crear arte'});
assert.equal(creative.modo,'hibrido');
assert.ok(creative.resultados.some(p=>p.nombre.includes('Divino Pinto')));
const cheap = await request({maxBudget:200,query:'café'});
assert.equal(cheap.modo,'hibrido');
assert.ok(cheap.resultados.length && cheap.resultados.every(p=>p.precio_max_mxn !== null && p.precio_max_mxn <= 200));
const empty = await request({maxBudget:0,category:'cafeterias',query:'café'});
assert.equal(empty.modo,'vacio');
assert.deepEqual(empty.resultados,[]);
const free = await request({category:'playas',maxBudget:0,query:'descansar junto al mar',limit:50});
assert.equal(free.modo,'hibrido');
for (const name of ['Playa Delfines','Playa Langosta','Playa del Niño','Playa Marlín']) {
  const place = free.resultados.find(p=>p.nombre===name);
  assert.ok(place && place.precio_max_mxn===0 && Number.isFinite(place.similitud) && place.portada_ruta);
}
assert.ok(free.resultados.every(p=>p.precio_max_mxn===0 && p.categorias_slugs.includes('playas')));
const snacks = await request({category:'restaurantes',maxBudget:200,query:'banderillas coreanas',limit:50});
assert.equal(snacks.modo,'hibrido');
assert.ok(snacks.resultados.some(p=>p.id==='40a613b2-bc21-4f17-a711-68b965e69a04' && p.portada_ruta==='mixao-banderillas.jpg' && Number.isFinite(p.similitud)));
assert.ok(snacks.resultados.every(p=>p.precio_max_mxn!==null && p.precio_max_mxn<=200));
const parks = await request({category:'naturaleza-aventura',maxBudget:0,query:'paseo por un parque',limit:50});
assert.equal(parks.modo,'hibrido');
assert.ok(parks.resultados.some(p=>p.id==='40a613b2-bc21-4f17-a711-68b965e69a06' && Number.isFinite(p.similitud)));
const fallback = await request({limit:50});
assert.equal(fallback.modo,'catalogo');
assert.ok(fallback.resultados.length>=30);
assert.equal(new Set(fallback.resultados.map(p=>p.id)).size,fallback.resultados.length);
assert.equal(fallback.motivo_fallback,'sin_vector_consulta');
assert.ok(fallback.resultados.every(p=>p.similitud===null && p.score===null && p.razones.some(r=>r.includes('sin puntuación vectorial'))));
assert.ok(fallback.resultados.some(p=>p.id==='40a613b3-bc21-4f17-a711-68b965e69a01' && p.precio_min_mxn===400 && p.precio_max_mxn===null));
assert.ok(fallback.resultados.some(p=>p.id==='40a613b3-bc21-4f17-a711-68b965e69a03' && p.precio_max_mxn===null));
assert.ok(parks.resultados.some(p=>p.id==='40a613b3-bc21-4f17-a711-68b965e69a04' && Number.isFinite(p.similitud)));
assert.ok(!fallback.resultados.some(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a07'));
assert.ok(fallback.resultados.some(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a02' && p.precio_max_mxn===null));
assert.ok(snacks.resultados.some(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a05' && p.precio_max_mxn===200 && Number.isFinite(p.similitud)));
assert.ok(!snacks.resultados.some(p=>p.id==='40a613b4-bc21-4f17-a711-68b965e69a06'));
for (const id of ['40a613b4-bc21-4f17-a711-68b965e69a03','40a613b4-bc21-4f17-a711-68b965e69a04']) assert.ok(parks.resultados.some(p=>p.id===id && Number.isFinite(p.similitud)));
await request({minBudget:400,maxBudget:150},400);
await request({embedding:[1,2]},400);
await request({rankingVersion:3},400);
const legacy = await request({rankingVersion:null,query:'café',limit:3});
assert.equal(legacy.version_ranking,undefined);
assert.ok(legacy.resultados.every((p,i,a)=>!i || a[i-1].similitud>=p.similitud));
console.log('Búsqueda híbrida real: contexto, orden, presupuesto, vacío, fallback y validación aprobados.');
