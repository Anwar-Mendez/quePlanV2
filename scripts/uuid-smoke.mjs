import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createUuid } from '../src/app/services/uuid.ts';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('createUuid usa randomUUID cuando está disponible', () => {
  const fixed = '11111111-1111-4111-8111-111111111111';
  assert.equal(createUuid({ randomUUID: () => fixed }), fixed);
});

test('createUuid genera un UUID v4 con getRandomValues en contexto no seguro', () => {
  let seed = 0;
  const source = {
    getRandomValues(array) {
      for (let index = 0; index < array.length; index += 1) array[index] = seed++ & 0xff;
      return array;
    },
  };
  const id = createUuid(source);
  assert.match(id, UUID_V4);
  assert.notEqual(createUuid(source), id);
});

test('createUuid falla con un mensaje controlado si no hay fuente aleatoria', () => {
  assert.throws(() => createUuid({}), /No se pudo generar un identificador único/);
});
