'use strict';

/* Lo que se le encarga al modelo y la revisión de lo que devuelve. */

const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const m = require('../motor.js');
const l = require('../lectura.js');

const raiz = path.join(__dirname, '..');
const leer = (ruta) => fs.readFileSync(path.join(raiz, ruta), 'utf8');

// Pareja: 1 Amissio, 2 y 8 Caput Draconis, 7 y 9 Puer, Juez Amissio. Veredicto: Sí.
const escudo = m.calcularEscudo(['1212', '2111', '1221', '1211'].map((f) => f.split('').map(Number)));
const dictamen = m.dictaminar(escudo, 'pareja', 'concretar');
const consulta = { pregunta: '¿Prospera la relación?', fecha: new Date('2026-12-28T15:00:00Z'), escudo, dictamen, hilo: [] };

const lectura = (directa, tecnica) => '## Respuesta directa\n' + directa + '\n\n## La lectura\n' + tecnica;
const BUENA = lectura('**Sí**\nVa bien encaminado, con ayuda de otra persona.',
  'Caput Draconis (comienzo propicio) aparece en la casa 2 y en la casa 8. La casa 7, Puer, muestra empuje. ' +
  'El Juez (la sentencia general) es Amissio: dar. El Testigo Izquierdo, Acquisitio, suma.');

test.describe('Revisión de la lectura', () => {
  test('acepta una lectura fiel a la carta', () => {
    expect(l.problemasDeLectura(BUENA, consulta)).toEqual({ graves: [], leves: [] });
  });

  test('rechaza otro veredicto, aunque el resto esté bien', () => {
    expect(l.problemasDeLectura(BUENA.replace('**Sí**', '**Sí, pero…**'), consulta).graves.join()).toContain('**Sí**');
    // Los puntos suspensivos escritos de otra forma no son otro veredicto.
    const pero = Object.assign({}, consulta, { dictamen: Object.assign({}, dictamen, { etiqueta: 'Sí, pero…' }) });
    expect(l.problemasDeLectura(BUENA.replace('**Sí**', '**Sí, pero...**'), pero).graves).toEqual([]);
  });

  test('rechaza figuras que no están, también con su nombre en español', () => {
    ['Tristitia', 'Fortuna Mayor', 'Cola del Dragón', 'Letitia'].forEach((n) => {
      expect(l.problemasDeLectura(BUENA + ' También ' + n + '.', consulta).graves.join(), n).toContain('no están en esta tirada');
    });
    expect(l.figurasNombradas('Conviene buscar otra vía y sortear la cárcel.')).toEqual([]);
  });

  test('rechaza una figura presente puesta en la casa equivocada', () => {
    [
      'La casa 7, Amissio, pesa.', 'En la casa 7 (Amissio) hay entrega.', 'Amissio está en la casa 7.',
      'El Juez es Puer.', 'El Testigo Derecho, Acquisitio, apoya.', 'La **casa 10** (carrera): **Puella**.',
    ].forEach((frase) => {
      expect(l.asignacionesCruzadas(lectura('**Sí**', frase), escudo), frase).toHaveLength(1);
    });
  });

  test('no confunde frases correctas con cruces', () => {
    [
      'Puer está en la casa 9, Caput Draconis en la casa 8.',
      'La casa 1 se une a la casa 7 gracias a Caput Draconis.',
      'El Juez de la tirada anterior era Rubeus, y el Juez es Amissio.',
      'Amissio, en la casa 12, repite al Juez.',
      'La casa 7 tiene a Puer y la casa 12, Amissio.',
    ].forEach((frase) => {
      expect(l.asignacionesCruzadas(lectura('**Sí**', frase), escudo), frase).toEqual([]);
    });
  });

  test('los tecnicismos en la respuesta directa son una falta leve', () => {
    const r = l.problemasDeLectura(BUENA.replace('con ayuda', 'según el Juez, con ayuda'), consulta);
    expect(r.graves).toEqual([]);
    expect(r.leves).toHaveLength(1);
  });
});

test.describe('El encargo', () => {
  const prompt = l.construirPrompt(consulta);

  test('lleva el veredicto resuelto, las razones y qué significa un sí', () => {
    expect(prompt).toContain('Etiqueta: Sí\n');
    expect(prompt).toContain('Traslación. Caput Draconis aparece en la casa 2 y la casa 8');
    expect(prompt).toContain('un "sí" quiere decir que el asunto se concreta');
    expect(prompt).toContain('Casa 7 (Pareja, socios, contratos, adversarios declarados.): Puer (favorable leve)  ← CASA DEL TEMA');
    expect(prompt).toContain('No aporta en esta carta');
  });

  test('prohíbe exactamente las figuras ausentes y solo explica las presentes', () => {
    const presentes = m.figurasPresentes(escudo);
    const ausentes = prompt.split('--- FIGURAS AUSENTES (prohibido nombrarlas) ---\n')[1].split('\n')[0].split(', ');
    expect(ausentes.concat(presentes).sort()).toEqual(m.FIGURAS.map((f) => f.nombre).sort());
  });

  test('un hilo muy largo se recorta sin tocar lo de hoy', () => {
    const paso = {
      creada_en: '2026-08-01T12:00:00Z', pregunta: 'p'.repeat(1000), juez: escudo.juez,
      interpretacion: '## Respuesta directa\n' + 'v'.repeat(2000), acierto: 'parcial', resultado_real: 'r'.repeat(900),
    };
    const largo = l.construirPrompt(Object.assign({}, consulta, { hilo: Array(40).fill(paso) }));
    expect(largo.length).toBeLessThanOrEqual(l.TOPE_PROMPT);
    expect(largo).toContain('¿Prospera la relación?');
    expect(largo).toContain('--- CARTA DE 12 CASAS ---');
  });

  test('lo que se guarda dice con qué reglas se decidió', () => {
    const md = l.dictamenEnMarkdown(dictamen);
    expect(md).toContain('## Cómo se calculó');
    expect(md).toContain('**Veredicto:** Sí. El asunto se concreta.');
    // El veredicto de un hilo sale de la respuesta directa, no de este bloque.
    expect(l.respuestaDirectaDe(BUENA + '\n\n' + md)).not.toContain('Cómo se calculó');
  });
});

test.describe('Servidor y navegador llaman igual al modelo', () => {
  const funcion = leer('supabase/functions/interpretar/index.ts');

  test('mismos modelos y mismos parámetros', () => {
    expect(funcion).toContain('const MODELOS = [' + l.MODELOS_GEMINI.map((x) => "'" + x + "'").join(', ') + '];');
    expect(funcion).toContain("const NIVEL_DE_RAZONAMIENTO = '" + l.NIVEL_DE_RAZONAMIENTO + "';");
    expect(funcion).toContain('const TOPE_DE_SALIDA = ' + l.TOPE_DE_SALIDA + ';');
  });

  test('sin parámetros que Google retiró', () => {
    [funcion, leer('lectura.js')].forEach((fuente) => {
      expect(fuente).not.toMatch(/thinkingBudget|temperature\s*:|topP\s*:/);
    });
  });

  test('el encargo más largo cabe en lo que acepta el servidor', () => {
    const maximo = Number(funcion.match(/LARGO_MAXIMO_PROMPT = (\d+)/)[1]);
    expect(l.TOPE_PROMPT).toBeLessThan(maximo);
  });
});

test.describe('Respaldo y publicación de la base', () => {
  test('apuntan a la base remota con una versión fija de la CLI', () => {
    const respaldo = leer('.github/workflows/backup.yml');
    const publicar = leer('.github/workflows/supabase.yml');
    expect(respaldo).toContain('supabase db dump --remote');
    expect(publicar).toContain('supabase db push --remote');
    [respaldo, publicar].forEach((y) => {
      expect(y).toMatch(/version: \d+\.\d+\.\d+/);
      expect(y).not.toContain('version: latest');
    });
  });
});
