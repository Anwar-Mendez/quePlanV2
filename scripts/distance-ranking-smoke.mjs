import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceKm, rankByProximity } from '../src/app/services/distance-ranking.ts';

const origin = { latitude: 21.15, longitude: -86.83, accuracyMeters: 30 };
const place = (id, latitud, score = 0.8, nombre = id) => ({
  id, nombre, descripcion: '', direccion: '', categorias: [], etiquetas: [],
  latitud, longitud: -86.83, score, razones: ['Motivo original'],
});

test('Haversine en km: origen, grado de latitud y coordenadas ausentes', () => {
  assert.equal(distanceKm(origin, 21.15, -86.83), 0);
  assert.ok(Math.abs(distanceKm(origin, 22.15, -86.83) - 111.195) < 0.01);
  assert.equal(distanceKm(origin, null, -86.83), null);
  assert.equal(distanceKm(origin, 91, -86.83), null);
});

test('Cercanía desempata y puede subir un candidato fuera del top tres', () => {
  const places = [place('far1', 21.4), place('far2', 21.3), place('far3', 21.2), place('near', 21.151)];
  const ranked = rankByProximity(places, origin);
  assert.equal(ranked[0].id, 'near');
  assert.equal(ranked[0].score, 0.8);
  assert.match(ranked[0].razones[1], /km de ti en línea recta/);
  assert.equal(places[0].razones.length, 1);
});

test('Sin vector respeta relevancia textual, luego distancia; no inventa coordenadas', () => {
  const ranked = rankByProximity([place('near', 21.151, null), place('match', 21.3, null, 'Café'), place('unknown', null, null)], origin, 'cafe');
  assert.deepEqual(ranked.map(p => p.id), ['match', 'near', 'unknown']);
  assert.match(ranked[2].razones[1], /no disponible/);
});

test('Afinidad semántica alta sigue ganando ante cercanía con baja afinidad', () => {
  assert.equal(rankByProximity([place('near', 21.15, 0.1), place('relevant', 21.3, 0.95)], origin)[0].id, 'relevant');
});
