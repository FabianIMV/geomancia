'use strict';

/* Las reglas que deciden el veredicto. No necesitan navegador. Los casos se
   calcularon a mano con las fuentes de docs/METODO.md. */

const { test, expect } = require('@playwright/test');
const m = require('../motor.js');

const nombre = (puntos) => m.figuraPorPuntos(puntos).nombre;
const escudoDe = (filas) => m.calcularEscudo(filas.map((f) => f.split('').map(Number)));
const FIG = Object.fromEntries(m.FIGURAS.map((f) => [f.nombre, f.puntos]));

// Cartas armadas a mano: aquí solo importa qué figura cae en cada casa.
const RELLENO = ['Via', 'Populus', 'Rubeus', 'Albus', 'Puer', 'Puella', 'Tristitia', 'Laetitia',
  'Carcer', 'Coniunctio', 'Acquisitio', 'Amissio'];
const casasCon = (asignadas) => RELLENO.map((n, i) => FIG[asignadas[i + 1] || n]);

function todasLasTiradas(visitar) {
  for (let k = 0; k < 65536; k++) {
    visitar(m.calcularEscudo([0, 1, 2, 3].map((i) => {
      const nibble = (k >> (i * 4)) & 15;
      return [0, 1, 2, 3].map((b) => ((nibble >> b) & 1 ? 1 : 2));
    })));
  }
}

test.describe('Tablas', () => {
  const NOMBRES = m.FIGURAS.map((f) => f.nombre).sort();

  test('cada tema con casa tiene las 16 figuras, con valor y frase', () => {
    m.TEMAS.filter((t) => t.casa && t.id !== 'objeto').forEach((t) => {
      expect(Object.keys(m.EN_LA_CASA[t.id]).sort(), t.id).toEqual(NOMBRES);
      Object.values(m.EN_LA_CASA[t.id]).forEach(([valor, frase]) => {
        expect([-1, 0, 1]).toContain(valor);
        expect(frase.length).toBeGreaterThan(5);
      });
    });
    expect(Object.keys(m.CALIDAD_GENERAL).sort()).toEqual(NOMBRES);
  });

  test('ocho figuras estables y ocho móviles, y cada una es la inversa de la otra', () => {
    expect(m.FIGURAS.filter((f) => f.estable)).toHaveLength(8);
    m.FIGURAS.forEach((f) => {
      const inversa = m.figuraPorPuntos(f.puntos.slice().reverse());
      if (inversa !== f) expect(inversa.estable, f.nombre + ' / ' + inversa.nombre).toBe(!f.estable);
    });
  });

  test('los temas que ya están en la bitácora conservan su id y su casa', () => {
    const casaDe = Object.fromEntries(m.TEMAS.map((t) => [t.id, t.casa]));
    expect(casaDe).toMatchObject({
      trabajo: 10, dinero: 2, pareja: 7, salud: 6, viaje: 9, hogar: 4, pleito: 7, oculto: 12, general: null,
    });
  });

  test('una figura solo inclina cuando las dos fuentes coinciden', () => {
    expect(m.calidadEnCasaDelTema('Acquisitio', 'dinero')).toMatchObject({ valor: 1, peso: 'firme' });
    expect(m.calidadEnCasaDelTema('Amissio', 'dinero')).toMatchObject({ valor: -1, peso: 'firme' });
    // Amissio en el amor: Greer a favor, Agrippa en contra.
    expect(m.calidadEnCasaDelTema('Amissio', 'pareja')).toMatchObject({ valor: 0, peso: 'dividida' });
    // Populus es neutra en general y mala en la casa 10 según Agrippa.
    expect(m.calidadEnCasaDelTema('Populus', 'trabajo')).toMatchObject({ valor: -1, peso: 'leve' });
  });

  test('en la salud manda lo que Agrippa dice de la casa 6, no la suerte general', () => {
    expect(m.calidadEnCasaDelTema('Amissio', 'salud').valor).toBe(1);
    expect(m.calidadEnCasaDelTema('Puer', 'salud').valor).toBe(1);
    expect(m.calidadEnCasaDelTema('Acquisitio', 'salud').valor).toBe(-1);
    expect(m.calidadEnCasaDelTema('Caput Draconis', 'salud').valor).toBe(-1);
  });
});

test.describe('Perfección', () => {
  test('ocupación: la misma figura en la 1 y en la casa del tema', () => {
    const casas = casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Major' });
    expect(m.calcularPerfeccion(casas, 7)).toEqual({ modo: 'ocupacion', figura: 'Fortuna Major', casas: [1, 7] });
  });

  test('conjunción: dice quién se mueve, que es quien pone el esfuerzo', () => {
    expect(m.calcularPerfeccion(casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 8: 'Fortuna Major' }), 7))
      .toEqual({ modo: 'conjuncion', figura: 'Fortuna Major', casas: [8], mueve: 'consultante' });
    // La casa 12 es vecina de la 1.
    expect(m.calcularPerfeccion(casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 12: 'Fortuna Minor' }), 7))
      .toEqual({ modo: 'conjuncion', figura: 'Fortuna Minor', casas: [12], mueve: 'asunto' });
  });

  test('mutación: los dos significadores juntos en otra parte', () => {
    const casas = casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 4: 'Fortuna Minor', 5: 'Fortuna Major' });
    expect(m.calcularPerfeccion(casas, 7)).toEqual({ modo: 'mutacion', figura: null, casas: [4, 5] });
  });

  test('traslación: una tercera figura junto a los dos', () => {
    const casas = casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 2: 'Caput Draconis', 8: 'Caput Draconis' });
    expect(m.calcularPerfeccion(casas, 7)).toEqual({ modo: 'traslacion', figura: 'Caput Draconis', casas: [2, 8] });
  });

  test('la casa 2, vecina natural de la 1, no perfecciona sola', () => {
    const casas = casasCon({ 1: 'Fortuna Major', 2: 'Fortuna Minor' });
    expect(m.calcularPerfeccion(casas, 2).modo).toBe('negacion');
  });

  test('junta todos los modos, no solo el primero', () => {
    const casas = casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 8: 'Fortuna Major', 2: 'Fortuna Minor' });
    expect(m.modosDePerfeccion(casas, 7).map((x) => x.mueve)).toEqual(['consultante', 'asunto']);
  });

  test('cuatro cartas completas', () => {
    const modo = (filas, casa) => m.calcularPerfeccion(escudoDe(filas).casas, casa);
    expect(modo(['2222', '1222', '1112', '1211'], 10)).toMatchObject({ modo: 'traslacion', figura: 'Laetitia', casas: [2, 9] });
    expect(modo(['2122', '1221', '1211', '1111'], 7)).toMatchObject({ modo: 'traslacion', figura: 'Carcer', casas: [2, 6] });
    expect(modo(['1111', '2112', '2111', '2121'], 9).modo).toBe('negacion');
    expect(modo(['1212', '2111', '1221', '1211'], 7)).toMatchObject({ modo: 'traslacion', figura: 'Caput Draconis', casas: [2, 8] });
  });
});

test.describe('Aspectos', () => {
  test('cuentan desde la casa a la que pasa una figura hasta la del otro', () => {
    // Fortuna Major (casa 1) pasa a la 5: sextil con la 7. A la 10: cuadratura.
    const sextil = m.calcularAspectos(casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 5: 'Fortuna Major' }), 7);
    expect(sextil).toMatchObject({ tono: 'favorable', lista: [{ nombre: 'sextil', casa: 5, hacia: 7 }] });
    const cuadratura = m.calcularAspectos(casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor', 10: 'Fortuna Major' }), 7);
    expect(cuadratura).toMatchObject({ tono: 'desfavorable', lista: [{ nombre: 'cuadratura' }] });
  });

  test('sin que ninguna figura pase no hay aspecto, aunque las casas estén enfrentadas', () => {
    const quietas = m.calcularAspectos(casasCon({ 1: 'Fortuna Major', 7: 'Fortuna Minor' }), 7);
    expect(quietas).toEqual({ lista: [], tono: 'ninguno' });
  });

  test('un aspecto favorable no concreta el asunto por sí solo', () => {
    let vistos = 0;
    todasLasTiradas((e) => {
      const d = m.dictaminar(e, 'trabajo');
      if (!d.perfecciona && d.aspectos.tono === 'favorable') {
        vistos++;
        if (d.nivel === 'si' || d.nivel === 'si_pero') throw new Error('Se concretó sin perfección');
      }
    });
    expect(vistos).toBeGreaterThan(1000);
  });
});

test.describe('Juez con Testigos', () => {
  const corte = (juez, td, ti) => m.juzgarCorte({ juez: FIG[juez], testigoDerecho: FIG[td], testigoIzquierdo: FIG[ti] }, 'general').nivel;

  test('sigue la tabla de Greer', () => {
    expect(corte('Fortuna Major', 'Acquisitio', 'Albus')).toBe(2);
    expect(corte('Fortuna Major', 'Acquisitio', 'Rubeus')).toBe(1);
    expect(corte('Fortuna Major', 'Carcer', 'Rubeus')).toBe(-1);
    expect(corte('Carcer', 'Acquisitio', 'Albus')).toBe(1);
    expect(corte('Carcer', 'Acquisitio', 'Rubeus')).toBe(-1);
    expect(corte('Carcer', 'Tristitia', 'Rubeus')).toBe(-2);
  });

  test('los Jueces neutros toman el color de los Testigos, y Via lo da vuelta', () => {
    expect(corte('Populus', 'Acquisitio', 'Acquisitio')).toBe(1);
    expect(corte('Coniunctio', 'Carcer', 'Rubeus')).toBe(-1);
    expect(corte('Populus', 'Acquisitio', 'Rubeus')).toBe(0);
    expect(corte('Via', 'Carcer', 'Rubeus')).toBe(1);
  });

  test('el Reconciliador no se interpreta cuando no puede aportar', () => {
    expect(m.reconciliadorInformativo(escudoDe(['2222', '1222', '1112', '1211'])).informativo).toBe(false);
    expect(m.reconciliadorInformativo(escudoDe(['1212', '2111', '1221', '1211'])).informativo).toBe(false);
    expect(m.reconciliadorInformativo(escudoDe(['2122', '1221', '1211', '1111'])).informativo).toBe(true);
  });
});

test.describe('El dictamen', () => {
  test('todas las tiradas y todos los temas dan un veredicto con etiqueta, frase y razones', () => {
    const cuenta = {};
    todasLasTiradas((e) => {
      m.TEMAS.forEach((t) => {
        const d = m.dictaminar(e, t.id, 'terminar');
        if (!d.etiqueta || !d.frase || !d.razones.length || d.razones.some((r) => !r.texto || /undefined|null/.test(r.texto))) {
          throw new Error(t.id + ' ' + JSON.stringify(e.madres));
        }
        if (t.id === 'trabajo') cuenta[d.nivel] = (cuenta[d.nivel] || 0) + 1;
      });
    });
    // Ningún veredicto se come a los demás.
    Object.values(cuenta).forEach((n) => expect(n / 65536).toBeGreaterThan(0.08));
    expect(Object.keys(cuenta)).toHaveLength(5);
  });

  test('perfección y calidad son dos preguntas distintas', () => {
    todasLasTiradas((e) => {
      const d = m.dictaminar(e, 'pareja');
      const concreta = d.nivel === 'si' || d.nivel === 'si_pero';
      if (concreta !== d.perfecciona) throw new Error(JSON.stringify(e.madres));
    });
  });

  test('si un sí significa que algo termina, la respuesta se da vuelta y las razones no', () => {
    const e = escudoDe(['1212', '2111', '1221', '1211']);
    const sigue = m.dictaminar(e, 'pareja', 'concretar');
    const termina = m.dictaminar(e, 'pareja', 'terminar');
    expect(sigue.etiqueta).toBe('Sí');
    expect(termina.etiqueta).toBe('No');
    expect(termina.razones).toEqual(sigue.razones);
  });

  test('salud: quedar unido a la enfermedad no es una buena noticia', () => {
    todasLasTiradas((e) => {
      const d = m.dictaminar(e, 'salud');
      if (d.casa.valor < 0 && (d.nivel === 'si' || d.nivel === 'si_pero')) throw new Error(JSON.stringify(e.madres));
    });
    const textos = JSON.stringify(m.dictaminar(escudoDe(['1111', '2112', '2111', '2121']), 'salud'));
    expect(textos).not.toMatch(/muerte|morir|muere/i);
  });

  test('objeto perdido: una figura estable en la casa 4 lo encuentra, una móvil no', () => {
    todasLasTiradas((e) => {
      const d = m.dictaminar(e, 'objeto');
      const estable = m.FIGURAS.find((f) => f.nombre === d.casa.figura).estable;
      if (estable !== (d.nivel === 'si' || d.nivel === 'si_pero')) throw new Error(JSON.stringify(e.madres));
    });
  });

  test('un puente desfavorable concreta el asunto, pero no gratis', () => {
    const d = m.dictaminar(escudoDe(['2122', '1221', '1211', '1111']), 'pareja');
    expect(d.modos[0]).toMatchObject({ modo: 'traslacion', figura: 'Carcer' });
    expect(d.nivel).toBe('si_pero');
    expect(d.razones[0].texto).toContain('trae malos ratos');
  });

  test('un tema desconocido cae a la consulta general, no rompe la bitácora', () => {
    expect(m.dictaminar(escudoDe(['1111', '2112', '2111', '2121']), 'tema-viejo').tema.id).toBe('general');
  });
});

test.describe('Sentido sugerido', () => {
  test('reconoce las preguntas en que un sí significa un corte', () => {
    ['¿Me van a despedir?', '¿Vamos a terminar la relación?', '¿Voy a perder la plata?', '¿Se acaba lo nuestro?', '¿Me va a dejar?',
      '¿Van a cancelar el viaje?'].forEach((q) => expect(m.sentidoSugerido(q), q).toBe('terminar'));
  });

  test('no se confunde con palabras parecidas ni con negaciones', () => {
    ['¿Conseguiré el trabajo?', '¿Terminaré el proyecto a tiempo?', '¿Me dejarán entrar?', '¿No me van a despedir?', '']
      .forEach((q) => expect(m.sentidoSugerido(q), q).toBe('concretar'));
  });
});

test.describe('Verificación de escudos guardados', () => {
  test('acepta un escudo correcto y señala uno dañado', () => {
    const e = escudoDe(['1212', '2111', '1221', '1211']);
    expect(m.verificarEscudo(e)).toEqual([]);
    const dañado = Object.assign({}, e, { juez: [1, 1, 1, 1] });
    expect(m.verificarEscudo(dañado).join()).toContain('Juez');
    expect(nombre(e.juez)).toBe('Amissio');
  });
});
