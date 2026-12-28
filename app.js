'use strict';

/* ==========================================================================
   LA APP: PANTALLAS, SESIÓN Y BITÁCORA

   El cálculo vive en motor.js y el texto de la lectura en lectura.js. Los tres
   se cargan en ese orden desde index.html.
   ========================================================================== */

// En Node (tests) no hay scripts previos: el motor y la lectura se cargan aquí.
if (typeof window === 'undefined' && typeof require === 'function') {
  Object.assign(globalThis, require('./motor.js'), require('./lectura.js'));
}

// La clave de Gemini la aporta cada usuario y vive solo en su navegador.
const CLAVE_LOCALSTORAGE_API_KEY = 'geomancia_gemini_api_key';

function getApiKey() {
  try {
    return localStorage.getItem(CLAVE_LOCALSTORAGE_API_KEY) || '';
  } catch (err) {
    return '';
  }
}

function setApiKey(clave) {
  try {
    localStorage.setItem(CLAVE_LOCALSTORAGE_API_KEY, clave);
  } catch (err) {
    console.error('No se pudo guardar la clave en localStorage:', err);
  }
}

function borrarApiKey() {
  try {
    localStorage.removeItem(CLAVE_LOCALSTORAGE_API_KEY);
  } catch (err) {
    console.error('No se pudo borrar la clave de localStorage:', err);
  }
}

/* ==========================================================================
   SENTRY: MONITOREO DE ERRORES

   Opcional: sin SENTRY_DSN en config.js no se activa nada.

   El punto delicado es la privacidad. Las preguntas de una consulta son datos
   íntimos, y por defecto Sentry captura mucho contexto: registros de consola,
   URLs de las peticiones y los
   textos de los errores, que en esta app pueden incluir la interpretación.
   Por eso todo pasa por un saneado antes de salir del navegador.
   ========================================================================== */

// Patrones que nunca deben salir del dispositivo.
const PATRONES_SENSIBLES = [
  { re: /([?&]key=)[^&\s"']+/gi, por: '$1[CLAVE]' },          // clave en la URL de Gemini
  { re: /AIza[0-9A-Za-z_\-]{10,}/g, por: '[CLAVE-GOOGLE]' },   // claves de Google
  { re: /eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/g, por: '[TOKEN]' }, // JWT
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/g, por: '[EMAIL]' },
];

/* Quita de un texto las claves, los tokens, los emails y —lo más importante—
   la pregunta y la interpretación de la consulta en curso. */
function limpiarDatosSensibles(texto, contexto) {
  if (typeof texto !== 'string' || !texto) return texto;
  let salida = texto;

  const propios = contexto || {};
  // La pregunta y la interpretación se reemplazan primero, tal cual están.
  [
    { valor: propios.pregunta, etiqueta: '[PREGUNTA]' },
    { valor: propios.interpretacion, etiqueta: '[INTERPRETACION]' },
  ].forEach(function (dato) {
    if (dato.valor && dato.valor.length > 8) {
      salida = salida.split(dato.valor).join(dato.etiqueta);
    }
  });

  PATRONES_SENSIBLES.forEach(function (p) {
    salida = salida.replace(p.re, p.por);
  });
  return salida;
}

// Sanea el evento entero recorriéndolo serializado: es contundente y no deja
// campos sin revisar por haberlos pasado por alto.
function limpiarEventoSentry(evento, contexto) {
  try {
    const crudo = JSON.stringify(evento);
    const limpio = limpiarDatosSensibles(crudo, contexto);
    return JSON.parse(limpio);
  } catch (err) {
    // Ante la duda, no se manda nada.
    return null;
  }
}

/* Reporta a Sentry un fallo que la app ya atrapó.

   Hace falta explícitamente: Sentry solo captura por su cuenta los errores NO
   atrapados, y esta app atrapa casi todo para poder mostrar mensajes claros.
   Sin esto, justamente los fallos que interesan (que el oráculo no responda,
   que no se guarde una consulta) no llegarían nunca.

   El `contexto` es para diagnosticar —modelo, estado HTTP, intentos—, nunca
   para datos de la consulta; y de todos modos el saneado de beforeSend vuelve
   a pasar sobre el evento entero. */
function reportarError(err, dondeOcurrio, contexto) {
  if (typeof window === 'undefined' || !window.Sentry || !window.Sentry.captureException) return;
  try {
    window.Sentry.captureException(err, {
      tags: { donde: dondeOcurrio },
      extra: contexto || {},
    });
  } catch (fallo) {
    console.warn('No se pudo reportar el error a Sentry:', fallo);
  }
}

function iniciarSentry() {
  const cfg = (typeof window !== 'undefined' && window.GEOMANCIA_CONFIG) || {};
  const dsn = cfg.SENTRY_DSN || '';
  if (!dsn || typeof window === 'undefined' || !window.Sentry) return;

  try {
    window.Sentry.init({
      dsn: dsn,
      environment: cfg.SENTRY_ENTORNO || 'produccion',
      // Nada de datos personales automáticos, ni grabación de sesión.
      sendDefaultPii: false,
      // Solo errores: no se instrumenta rendimiento ni se graba la pantalla.
      tracesSampleRate: 0,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,

      beforeBreadcrumb: function (rastro) {
        // Los console.error de esta app llegan a incluir la respuesta completa
        // del modelo, o sea la interpretación: se descartan por completo.
        if (rastro.category === 'console') return null;
        if (rastro.data && rastro.data.url) {
          rastro.data.url = limpiarDatosSensibles(rastro.data.url, {});
        }
        return rastro;
      },

      beforeSend: function (evento) {
        return limpiarEventoSentry(evento, {
          pregunta: (typeof estado !== 'undefined' && estado.pregunta) || '',
          interpretacion: (typeof estado !== 'undefined' && estado.interpretacion) || '',
        });
      },
    });
  } catch (err) {
    console.warn('No se pudo iniciar Sentry:', err);
  }
}

function sentryConfigurado() {
  const cfg = (typeof window !== 'undefined' && window.GEOMANCIA_CONFIG) || {};
  return !!(cfg.SENTRY_DSN || '');
}

/* Muestra u oculta el botón de diagnóstico según haya DSN configurado. Se
   revisa la presencia del DSN, no si window.Sentry ya cargó: el botón debe
   estar visible incluso si el script todavía no llegó (o falló), porque esa
   es justamente una de las cosas que el diagnóstico tiene que poder decir. */
function actualizarUiSentry() {
  const boton = document.getElementById('btn-probar-sentry');
  if (!boton) return;
  boton.hidden = !sentryConfigurado();
}

/* Prueba el circuito completo con la red en su estado normal (a diferencia de
   forzar un fallo en modo avión, que hace que el propio reporte de error
   intente salir sin conexión y se pierda: Sentry no reintenta indefinidamente
   si la app se cierra antes de que vuelva la red).

   Reporta en pantalla, paso a paso, dónde se cortó: si el script no cargó, si
   Sentry.init no corrió, o si el evento no se pudo entregar al servidor. */
async function probarSentry() {
  const estadoEl = document.getElementById('estado-sentry');
  const mostrar = function (texto) {
    estadoEl.hidden = false;
    estadoEl.textContent = texto;
  };

  mostrar('Probando…');

  if (typeof window === 'undefined' || !window.Sentry) {
    mostrar('⚠ El script de Sentry no cargó. Revisa la conexión, o si algo (un bloqueador de anuncios, modo privado) frena browser.sentry-cdn.com.');
    return;
  }
  if (typeof window.Sentry.captureException !== 'function') {
    mostrar('⚠ El script cargó pero no expone captureException: la versión del bundle no es la esperada.');
    return;
  }

  try {
    const idEvento = window.Sentry.captureException(
      new Error('Prueba manual desde Geomancia — ' + new Date().toISOString())
    );

    const cliente = typeof window.Sentry.getClient === 'function' ? window.Sentry.getClient() : null;
    if (cliente && typeof cliente.flush === 'function') {
      const entregado = await cliente.flush(6000);
      mostrar(entregado
        ? '✓ Enviado (id ' + idEvento + '). Debería aparecer en Issues en unos segundos.'
        : '⚠ Sentry no confirmó la entrega en 6s. Puede ser la red, o que el DSN no sea válido.');
      return;
    }

    mostrar('Se generó el evento (id ' + idEvento + ') pero no se pudo confirmar el envío en este SDK.');
  } catch (err) {
    mostrar('⚠ Falló al intentar enviarlo: ' + err.message);
  }
}

/* ==========================================================================
   SUPABASE: SESIÓN Y BITÁCORA PRIVADA

   Todo este módulo es opcional. Si config.js no tiene URL y clave, la app
   funciona exactamente igual que antes: sin cuenta y sin bitácora.
   ========================================================================== */

let supabaseCliente = null;
let usuarioActual = null;

function configSupabase() {
  const cfg = (typeof window !== 'undefined' && window.GEOMANCIA_CONFIG) || {};
  return { url: cfg.SUPABASE_URL || '', anonKey: cfg.SUPABASE_ANON_KEY || '' };
}

function bitacoraDisponible() {
  const { url, anonKey } = configSupabase();
  return !!(url && anonKey && typeof window !== 'undefined' && window.supabase);
}

/* Almacenamiento a prueba de fallos para la sesión.

   Supabase comprueba si localStorage sirve escribiendo una clave diminuta; si
   pasa, usa localStorage crudo. Pero si el espacio está casi lleno esa prueba
   pasa y la escritura real de la sesión (varios KB) lanza QuotaExceededError,
   que nadie atrapa y termina abortando el login ("The quota has been exceeded").

   Este adaptador intenta localStorage y, si falla por lo que sea, sigue en
   memoria: entrar siempre funciona, aunque la sesión no sobreviva al recargar. */
let almacenamientoEnMemoria = false;

function crearAlmacenamientoSeguro() {
  const memoria = Object.create(null);
  return {
    getItem: function (clave) {
      try {
        const valor = window.localStorage.getItem(clave);
        if (valor !== null) return valor;
      } catch (err) { /* sin acceso: se cae a memoria */ }
      return clave in memoria ? memoria[clave] : null;
    },
    setItem: function (clave, valor) {
      try {
        window.localStorage.setItem(clave, valor);
        delete memoria[clave];
        return;
      } catch (err) {
        // Puede ser espacio agotado: se libera lo que ya no sirve y se reintenta.
        try {
          window.localStorage.removeItem(clave);
          window.localStorage.setItem(clave, valor);
          delete memoria[clave];
          return;
        } catch (err2) {
          console.warn('No se pudo guardar la sesión en localStorage; se usa memoria.', err2);
          memoria[clave] = valor;
          almacenamientoEnMemoria = true;
          actualizarUiSesion();
        }
      }
    },
    removeItem: function (clave) {
      try { window.localStorage.removeItem(clave); } catch (err) { /* nada que hacer */ }
      delete memoria[clave];
    },
  };
}

function iniciarSupabase() {
  if (!bitacoraDisponible()) return null;
  if (supabaseCliente) return supabaseCliente;
  const { url, anonKey } = configSupabase();
  supabaseCliente = window.supabase.createClient(url, anonKey, {
    auth: {
      storage: crearAlmacenamientoSeguro(),
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  return supabaseCliente;
}

/* Acceso con email y contraseña. No se manda ningún correo: el servicio de
   correo incluido de Supabase no permite editar las plantillas sin SMTP propio
   y tiene un límite de envío muy bajo, así que el enlace mágico resultaba poco
   fiable. Requiere tener desactivado "Confirm email" en Supabase. */

async function entrarConContrasena(email, contrasena) {
  const cliente = iniciarSupabase();
  if (!cliente) throw new Error('La bitácora no está configurada.');
  const { error } = await cliente.auth.signInWithPassword({
    email: email,
    password: contrasena,
  });
  if (error) throw error;
}

async function crearCuenta(email, contrasena) {
  const cliente = iniciarSupabase();
  if (!cliente) throw new Error('La bitácora no está configurada.');
  const { data, error } = await cliente.auth.signUp({
    email: email,
    password: contrasena,
  });
  if (error) throw error;
  // Con "Confirm email" activado no llega sesión: hay que avisarlo, porque el
  // correo de confirmación depende de la plantilla que no se puede editar.
  if (!data.session) {
    throw new Error(
      'La cuenta se creó pero quedó pendiente de confirmación por correo. ' +
      'Desactiva "Confirm email" en Supabase (Authentication → Sign In / Providers → Email) para entrar directo.'
    );
  }
}

async function cerrarSesion() {
  const cliente = iniciarSupabase();
  if (!cliente) return;
  await cliente.auth.signOut();
  usuarioActual = null;
  actualizarUiSesion();
}

async function guardarConsultaEnBitacora() {
  const cliente = iniciarSupabase();
  if (!cliente || !usuarioActual || !estado.escudo || !estado.interpretacion) return null;

  const e = estado.escudo;
  const fila = {
    user_id: usuarioActual.id,
    // Si se está siguiendo un asunto, la consulta cuelga de la raíz del hilo.
    origen_id: estado.hilo ? estado.hilo.raizId : null,
    pregunta: estado.pregunta,
    tema_id: estado.tema.id,
    tema_etiqueta: estado.tema.etiqueta,
    casa_tema: estado.tema.casa,
    madres: e.madres,
    hijas: e.hijas,
    sobrinas: e.sobrinas,
    testigo_derecho: e.testigoDerecho,
    testigo_izquierdo: e.testigoIzquierdo,
    juez: e.juez,
    reconciliador: e.reconciliador,
    casas: e.casas,
    interpretacion: estado.interpretacion,
    acierto: 'sin_verificar',
  };

  const { data, error } = await cliente.from('consultas').insert(fila).select('id').single();
  if (error) {
    console.error('No se pudo guardar la consulta en la bitácora:', error);
    reportarError(new Error(error.message || 'Fallo al guardar en la bitácora'),
      'bitacora.guardar', { codigo: error.code, detalle: error.details });
    return null;
  }
  return data && data.id;
}

async function listarConsultas() {
  const cliente = iniciarSupabase();
  if (!cliente || !usuarioActual) return [];
  const { data, error } = await cliente
    .from('consultas')
    .select('*')
    .order('creada_en', { ascending: false })
    // 200 y no 100: ahora una misma tirada puede ocupar varias filas, y si el
    // corte cae en medio de un hilo la bitácora muestra seguimientos huérfanos.
    .limit(200);
  if (error) {
    console.error('No se pudo leer la bitácora:', error);
    reportarError(new Error(error.message || 'Fallo al leer la bitácora'),
      'bitacora.leer', { codigo: error.code });
    throw new Error(error.message);
  }
  return data || [];
}

async function borrarConsulta(id) {
  const cliente = iniciarSupabase();
  if (!cliente || !usuarioActual) throw new Error('No hay sesión abierta.');
  const { error } = await cliente.from('consultas').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

async function guardarVerificacion(id, resultadoReal, acierto) {
  const cliente = iniciarSupabase();
  if (!cliente || !usuarioActual) throw new Error('No hay sesión abierta.');
  const { error } = await cliente
    .from('consultas')
    .update({
      resultado_real: resultadoReal,
      acierto: acierto,
      verificada_en: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/* ==========================================================================
   ESTADO EN MEMORIA (sin localStorage / sessionStorage)
   ========================================================================== */

const estado = {
  pregunta: '',
  tema: TEMAS[TEMAS.length - 1],
  sentido: 'concretar', // qué significa un "sí": 'concretar' o 'terminar'
  lineas: [],           // 16 valores (1|2), en orden de generación
  puntosPorLinea: [],   // cuántos puntos se trazaron en cada línea
  escudo: null,
  dictamen: null,       // el veredicto calculado por motor.js
  interpretacion: '',   // la lectura redactada, con el cálculo al final
  idConsultaGuardada: null, // id en la bitácora, si el consultante la guardó
  fecha: null,
  // true cuando la pregunta ya se usó en una tirada: al volver a la pantalla de
  // pregunta se limpia el campo en vez de arrastrar la consulta anterior.
  preguntaConsumida: false,
  // El asunto que se está siguiendo, o null si la consulta es suelta.
  // `consultas` son las del hilo, de la más vieja a la más nueva.
  hilo: null, // { raizId, consultas: [fila, …] }
};

/* ==========================================================================
   NAVEGACIÓN ENTRE PANTALLAS
   ========================================================================== */

/* Oculta un elemento sin romperse si falta (ver alTocar). */
function ocultar(id) {
  const el = document.getElementById(id);
  if (el) el.hidden = true;
}

function mostrarPantalla(id) {
  document.querySelectorAll('.pantalla').forEach(function (el) {
    el.classList.toggle('activa', el.id === id);
  });
  window.scrollTo(0, 0);
}

/* ==========================================================================
   RENDER: FIGURAS Y DOTS
   ========================================================================== */

function crearElementoFigura(puntos, opciones) {
  opciones = opciones || {};
  const cont = document.createElement('div');
  cont.className = 'figura';

  if (opciones.etiqueta) {
    const etiqueta = document.createElement('div');
    etiqueta.className = 'figura-etiqueta';
    etiqueta.textContent = opciones.etiqueta;
    cont.appendChild(etiqueta);
  }

  const lineasWrap = document.createElement('div');
  lineasWrap.className = 'figura-lineas';
  puntos.forEach(function (n) {
    const fila = document.createElement('div');
    fila.className = 'figura-linea';
    for (let i = 0; i < n; i++) {
      const punto = document.createElement('span');
      punto.className = 'punto';
      fila.appendChild(punto);
    }
    lineasWrap.appendChild(fila);
  });
  cont.appendChild(lineasWrap);

  if (opciones.mostrarNombre !== false) {
    const figura = figuraPorPuntos(puntos);
    const nombre = document.createElement('div');
    nombre.className = 'figura-nombre';
    nombre.textContent = figura.nombre + (opciones.mostrarTraduccion === false ? '' : ' · ' + figura.traduccion);
    cont.appendChild(nombre);
  }

  return cont;
}

/* ==========================================================================
   PANTALLA 2: PREGUNTA
   ========================================================================== */

function poblarSelectTemas() {
  const select = document.getElementById('select-tema');
  select.innerHTML = '';
  // Sin tema por defecto: el tema define qué casa responde, y una casa elegida
  // sin querer cambia el veredicto entero.
  const vacia = document.createElement('option');
  vacia.value = '';
  vacia.textContent = 'Elige el tema…';
  select.appendChild(vacia);
  TEMAS.forEach(function (t) {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.etiqueta;
    select.appendChild(opt);
  });
}

/* Qué significa un "sí". En "¿me van a despedir?", que el vínculo con el
   trabajo se mantenga es un NO: sin este dato el veredicto saldría al revés. */
let sentidoElegidoAMano = false;

function claseDeTema(temaId) {
  return ['salud', 'objeto', 'oculto', 'general'].indexOf(temaId) !== -1 ? temaId : 'asunto';
}

function actualizarSentido() {
  const select = document.getElementById('select-sentido');
  const bloque = document.getElementById('bloque-sentido');
  if (!select || !bloque) return;
  if (!sentidoElegidoAMano) {
    select.value = sentidoSugerido(document.getElementById('input-pregunta').value);
  }
  const opciones = SIGNIFICADO_DEL_SI[claseDeTema(document.getElementById('select-tema').value)];
  Array.from(select.options).forEach(function (o) { o.textContent = opciones[o.value] || ''; });
  bloque.hidden = !opciones.terminar;
}

/* ==========================================================================
   PANTALLA 3: GENERACIÓN DE LÍNEAS
   ========================================================================== */

/* Bytes de un generador criptográficamente seguro (CSPRNG). A diferencia de
   Math.random(), que en varios motores es un PRNG rápido pero de baja calidad
   y con semilla predecible, crypto.getRandomValues toma entropía del sistema
   operativo. */
function bytesAleatorios(cantidad) {
  const cripto = typeof crypto !== 'undefined' ? crypto : null;
  if (cripto && typeof cripto.getRandomValues === 'function') {
    return cripto.getRandomValues(new Uint8Array(cantidad));
  }
  // Solo para navegadores sin Web Crypto. No debería alcanzarse en la práctica.
  console.warn('crypto.getRandomValues no está disponible; se recurre a Math.random().');
  const salida = new Uint8Array(cantidad);
  for (let i = 0; i < cantidad; i++) salida[i] = Math.floor(Math.random() * 256);
  return salida;
}

/* Traza las 16 líneas como se hacían en la arena: cada línea es una hilera de
   puntos y lo que decide su valor es la PARIDAD de cuántos hay. Se sortea un
   número de puntos por línea y se toma su paridad.

   Sobre el sesgo: se sortean puntos en el rango 8..23 (16 valores posibles,
   mitad pares y mitad impares) usando el byte completo módulo 16. Como 256 es
   múltiplo exacto de 16, no hay sesgo de módulo: cada cantidad —y por lo tanto
   cada paridad— sale con probabilidad idéntica. */
const PUNTOS_MINIMOS_POR_LINEA = 8;
const RANGO_PUNTOS_POR_LINEA = 16; // divide exacto a 256 ⇒ sin sesgo de módulo

function trazarLineas() {
  const bytes = bytesAleatorios(16);
  const lineas = [];
  const puntosPorLinea = [];
  for (let i = 0; i < 16; i++) {
    const puntos = PUNTOS_MINIMOS_POR_LINEA + (bytes[i] % RANGO_PUNTOS_POR_LINEA);
    puntosPorLinea.push(puntos);
    lineas.push(puntos % 2 === 1 ? 1 : 2); // impar ⇒ punto simple, par ⇒ doble
  }
  return { lineas: lineas, puntosPorLinea: puntosPorLinea };
}

const DEMORA_REVELADO_MADRE_MS = 420;
let reveladoIntervalo = null;

function iniciarGeneracion() {
  clearTimeout(reveladoIntervalo);
  const trazado = trazarLineas();
  estado.lineas = trazado.lineas;
  estado.puntosPorLinea = trazado.puntosPorLinea;

  const cont = document.getElementById('madres-formandose');
  cont.innerHTML = '';

  // Las Madres se revelan de a una, para que la tirada se lea formándose.
  let reveladas = 0;
  const revelar = function () {
    reveladas++;
    mostrarMadresFormadas(reveladas);
    if (reveladas >= 4) {
      reveladoIntervalo = setTimeout(irAPantallaCalculo, DEMORA_REVELADO_MADRE_MS);
      return;
    }
    reveladoIntervalo = setTimeout(revelar, DEMORA_REVELADO_MADRE_MS);
  };
  reveladoIntervalo = setTimeout(revelar, 250);
}

function mostrarMadresFormadas(cuantas) {
  const cont = document.getElementById('madres-formandose');
  cont.innerHTML = '';
  const disponibles = Math.floor(estado.lineas.length / 4);
  const numMadres = typeof cuantas === 'number' ? Math.min(cuantas, disponibles) : disponibles;
  for (let m = 0; m < numMadres; m++) {
    const puntos = estado.lineas.slice(m * 4, m * 4 + 4);
    cont.appendChild(crearElementoFigura(puntos, { etiqueta: 'Madre ' + (m + 1) }));
  }
}

/* ==========================================================================
   PANTALLA 4: CÁLCULO ANIMADO DEL ESCUDO
   ========================================================================== */

function irAPantallaCalculo() {
  mostrarPantalla('pantalla-calculo');

  const madres = [
    estado.lineas.slice(0, 4),
    estado.lineas.slice(4, 8),
    estado.lineas.slice(8, 12),
    estado.lineas.slice(12, 16),
  ];
  estado.escudo = calcularEscudo(madres);
  estado.dictamen = dictaminar(estado.escudo, estado.tema.id, estado.sentido);
  estado.fecha = new Date();

  const pasos = ['Madres…', 'Hijas…', 'Sobrinas…', 'Testigos…', 'El Juez…'];
  const pasoEl = document.getElementById('paso-calculo');
  const barraEl = document.getElementById('barra-calculo-relleno');
  let i = 0;

  const avanzar = function () {
    if (i >= pasos.length) {
      setTimeout(irAPantallaResultado, 350);
      return;
    }
    pasoEl.textContent = pasos[i];
    barraEl.style.width = (100 * (i + 1) / pasos.length) + '%';
    i++;
    setTimeout(avanzar, 480);
  };
  barraEl.style.width = '0%';
  setTimeout(avanzar, 200);
}

/* ==========================================================================
   PANTALLA 5: RESULTADO
   ========================================================================== */

function irAPantallaResultado() {
  mostrarPantalla('pantalla-resultado');
  actualizarCartelHilo();
  pintarDictamenEn(document.getElementById('dictamen'), estado.dictamen);
  renderizarJuezDestacado();
  renderizarEscudoCompleto();
  renderizarCartaCasas();
  document.getElementById('aviso-copiado').hidden = true;
  solicitarInterpretacion();
}

/* El veredicto calculado, con sus razones en orden de peso. No depende del
   modelo: se ve aunque la lectura no llegue. */
function pintarDictamenEn(cont, dictamen) {
  cont.innerHTML = '';
  const agregar = function (padre, etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto) el.textContent = texto;
    padre.appendChild(el);
    return el;
  };
  agregar(cont, 'p', 'dictamen-etiqueta ' + dictamen.nivel, dictamen.etiqueta);
  agregar(cont, 'p', 'dictamen-frase', dictamen.frase);
  agregar(cont, 'p', 'dictamen-sentido',
    'Un «sí» significa que ' + SIGNIFICADO_DEL_SI[dictamen.clase][dictamen.sentido] + '.');
  const detalle = agregar(cont, 'details', 'dictamen-razones');
  agregar(detalle, 'summary', '', 'Por qué');
  const lista = agregar(detalle, 'ol');
  dictamen.razones.forEach(function (r) {
    const item = agregar(lista, 'li');
    agregar(item, 'strong', '', r.titulo + '. ');
    item.appendChild(document.createTextNode(r.texto));
  });
}

function renderizarJuezDestacado() {
  const cont = document.getElementById('juez-destacado');
  cont.innerHTML = '';
  const el = crearElementoFigura(estado.escudo.juez, { etiqueta: 'Juez' });
  const calidad = document.createElement('div');
  const texto = nombreDeCalidad(estado.dictamen.corte.juez.valor);
  calidad.className = 'naturaleza ' + texto;
  calidad.textContent = texto;
  el.appendChild(calidad);
  cont.appendChild(el);
}

/* Dibuja el escudo dentro de un contenedor. Sirve tanto para el resultado
   recién calculado como para una consulta guardada en la bitácora. */
function pintarEscudoEn(cont, escudo) {
  cont.innerHTML = '';

  function tituloFila(texto) {
    const t = document.createElement('div');
    t.className = 'escudo-fila-titulo';
    t.textContent = texto;
    cont.appendChild(t);
  }
  function filaDe(figuras, etiquetas) {
    const fila = document.createElement('div');
    fila.className = 'escudo-fila';
    figuras.forEach(function (f, i) {
      fila.appendChild(crearElementoFigura(f, { etiqueta: etiquetas[i] }));
    });
    cont.appendChild(fila);
  }

  // Se leen de derecha a izquierda, como en el escudo tradicional. Madres e
  // Hijas van en dos filas de cuatro: ocho en una no caben en un teléfono.
  tituloFila('Madres (de derecha a izquierda)');
  filaDe(escudo.madres.slice().reverse(), ['Madre 4', 'Madre 3', 'Madre 2', 'Madre 1']);

  tituloFila('Hijas');
  filaDe(escudo.hijas.slice().reverse(), ['Hija 4', 'Hija 3', 'Hija 2', 'Hija 1']);

  tituloFila('Sobrinas');
  filaDe(escudo.sobrinas.slice().reverse(), ['Sobrina 4', 'Sobrina 3', 'Sobrina 2', 'Sobrina 1']);

  tituloFila('Testigos');
  filaDe([escudo.testigoIzquierdo, escudo.testigoDerecho], ['Testigo Izquierdo', 'Testigo Derecho']);

  tituloFila('Juez y Reconciliador');
  filaDe([escudo.juez, escudo.reconciliador], ['Juez', 'Reconciliador']);
}

/* Dibuja la carta de 12 casas, marcando la casa del tema consultado. */
function pintarCartaCasasEn(cont, casas, casaRelevante, temaId) {
  cont.innerHTML = '';
  CASAS.forEach(function (casaInfo, idx) {
    const figura = figuraPorPuntos(casas[idx]);
    const div = document.createElement('div');
    div.className = 'casa' + (casaInfo.numero === casaRelevante ? ' relevante' : '');

    const num = document.createElement('div');
    num.className = 'casa-numero';
    num.textContent = 'Casa ' + casaInfo.numero;
    div.appendChild(num);

    const nombre = document.createElement('div');
    nombre.className = 'casa-nombre';
    nombre.textContent = casaInfo.significado;
    div.appendChild(nombre);

    const fig = document.createElement('div');
    fig.className = 'casa-figura';
    fig.textContent = figura.nombre + ' · ' + nombreDeCalidad(casaInfo.numero === casaRelevante
      ? calidadEnCasaDelTema(figura.nombre, temaId).valor
      : calidadGeneral(figura.nombre, temaId));
    div.appendChild(fig);

    cont.appendChild(div);
  });
}

function renderizarEscudoCompleto() {
  pintarEscudoEn(document.getElementById('escudo-completo'), estado.escudo);
}

function renderizarCartaCasas() {
  pintarCartaCasasEn(document.getElementById('carta-casas'), estado.escudo.casas, estado.tema.casa, estado.tema.id);
}

/* ==========================================================================
   PEDIR LA LECTURA
   ========================================================================== */

async function revisarPregunta(pregunta) {
  const revision = normalizarRevision(extraerJson(await llamarGemini(construirPromptRevision(pregunta))));
  if (!revision) throw new Error('El oráculo no devolvió una revisión legible.');
  return revision;
}

// La función del servidor se da 140 s como máximo; el cliente espera un poco más.
const TIMEOUT_PROXY_MS = 150000;

/* Pide el texto a la función del servidor, donde vive la clave de Gemini.
   Devuelve null si no hay sesión o si la función no está desplegada, para
   seguir con la clave propia. Los rechazos que no se arreglan insistiendo
   (límite diario, sesión vencida) salen marcados como definitivos. */
async function llamarProxyInterpretacion(prompt) {
  const cliente = iniciarSupabase();
  if (!cliente || !usuarioActual) return null;

  const res = await cliente.auth.getSession().catch(function () { return null; });
  const sesion = res && res.data && res.data.session;
  if (!sesion || !sesion.access_token) return null;

  const controlador = new AbortController();
  const temporizador = setTimeout(function () { controlador.abort(); }, TIMEOUT_PROXY_MS);
  let respuesta;
  try {
    respuesta = await fetch(configSupabase().url.replace(/\/$/, '') + '/functions/v1/interpretar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sesion.access_token },
      body: JSON.stringify({ prompt: prompt }),
      signal: controlador.signal,
    });
  } catch (err) {
    console.warn('No se pudo contactar al servidor del oráculo:', err);
    if (getApiKey()) return null;
    throw new Error('No se pudo contactar al servidor del oráculo. Revisa tu conexión.');
  } finally {
    clearTimeout(temporizador);
  }

  if (respuesta.status === 404) return null;
  const datos = await respuesta.json().catch(function () { return {}; });
  if (!respuesta.ok) {
    const mensaje = datos.error || ('El servidor del oráculo respondió con estado ' + respuesta.status + '.');
    throw respuesta.status < 500 ? errorDefinitivo(mensaje) : new Error(mensaje);
  }
  if (!datos.texto || !datos.texto.trim()) throw new Error('El servidor devolvió una lectura vacía.');
  return datos.texto;
}

async function llamarGemini(prompt) {
  const porProxy = await llamarProxyInterpretacion(prompt);
  if (porProxy) return porProxy;
  const apiKey = getApiKey();
  if (!apiKey) throw errorDefinitivo('Entra con tu cuenta o agrega tu clave de Gemini para recibir la lectura.');
  return llamarGeminiConClavePropia(apiKey, prompt);
}

const MAX_INTENTOS_INTERPRETACION = 3;

/* Animación de espera: en vez de un texto fijo, se dibuja una figura geomántica
   que va mutando entre las 16, como si el oráculo estuviera tanteando. */
let animacionOraculo = null;

function arrancarAnimacionOraculo() {
  const cont = document.getElementById('figura-cargando');
  if (!cont) return;
  detenerAnimacionOraculo();

  const filas = [];
  cont.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const fila = document.createElement('div');
    fila.className = 'figura-linea';
    cont.appendChild(fila);
    filas.push(fila);
  }

  const pintar = function (puntos) {
    puntos.forEach(function (n, i) {
      const fila = filas[i];
      fila.innerHTML = '';
      for (let p = 0; p < n; p++) {
        const punto = document.createElement('span');
        punto.className = 'punto';
        fila.appendChild(punto);
      }
    });
  };

  let indice = Math.floor(Math.random() * FIGURAS.length);
  pintar(FIGURAS[indice].puntos);
  animacionOraculo = setInterval(function () {
    indice = (indice + 1 + Math.floor(Math.random() * 5)) % FIGURAS.length;
    pintar(FIGURAS[indice].puntos);
  }, 420);
}

function detenerAnimacionOraculo() {
  if (animacionOraculo) {
    clearInterval(animacionOraculo);
    animacionOraculo = null;
  }
}

function mostrarCargando(mostrar, mensaje) {
  const bloque = document.getElementById('interpretacion-cargando');
  const texto = document.getElementById('texto-cargando');
  if (!bloque) return;
  bloque.hidden = !mostrar;
  if (mostrar) {
    if (texto && mensaje) texto.textContent = mensaje;
    arrancarAnimacionOraculo();
  } else {
    detenerAnimacionOraculo();
  }
}

/* Ofrece guardar la lectura si hay sesión e interpretación válida. */
function actualizarOfertaDeGuardado() {
  const bloque = document.getElementById('bloque-guardado');
  const boton = document.getElementById('btn-guardar-bitacora');
  const aviso = document.getElementById('aviso-guardado');
  if (!bloque || !boton) return;

  const puede = !!(usuarioActual && estado.interpretacion);
  bloque.hidden = !puede;
  if (!puede) return;

  if (estado.idConsultaGuardada) {
    boton.textContent = 'Quitar de mi bitácora';
    boton.classList.add('btn-quitar');
    if (aviso) { aviso.textContent = 'Guardado en tu bitácora.'; aviso.hidden = false; }
  } else {
    boton.textContent = 'Guardar en mi bitácora';
    boton.classList.remove('btn-quitar');
    if (aviso) aviso.hidden = true;
  }
  boton.disabled = false;
}

async function alternarGuardadoDeConsulta() {
  const boton = document.getElementById('btn-guardar-bitacora');
  const aviso = document.getElementById('aviso-guardado');
  boton.disabled = true;

  try {
    if (estado.idConsultaGuardada) {
      await borrarConsulta(estado.idConsultaGuardada);
      estado.idConsultaGuardada = null;
    } else {
      const id = await guardarConsultaEnBitacora();
      if (!id) throw new Error('No se pudo guardar.');
      estado.idConsultaGuardada = id;
    }
    actualizarOfertaDeGuardado();
  } catch (err) {
    console.error('Fallo al guardar o quitar la consulta:', err);
    if (aviso) {
      aviso.textContent = 'No se pudo completar: ' + err.message;
      aviso.hidden = false;
    }
    boton.disabled = false;
  }
}

/* Cada pedido lleva un número. Si mientras se espera la respuesta empieza otra
   consulta u otra interpretación, la respuesta vieja se descarta: sin esto, la
   lectura de una tirada podía aparecer (y guardarse) sobre otra. */
let turnoDeInterpretacion = 0;

/* Pide la lectura y la revisa. Si el texto contradice la carta o el veredicto,
   se devuelve al modelo con los problemas señalados. Con fallos graves nunca
   se muestra; con un detalle de estilo se acepta solo en el último intento. */
async function obtenerLectura(consulta, sigueVigente) {
  const promptBase = construirPrompt(consulta);
  let correccion = '';
  let ultimoError = null;
  let aceptable = null;
  let fallosDeServicio = 0;

  for (let intento = 1; intento <= MAX_INTENTOS_INTERPRETACION; intento++) {
    mostrarCargando(true, intento === 1
      ? 'Consultando al oráculo…'
      : 'Revisando la lectura (intento ' + intento + ' de ' + MAX_INTENTOS_INTERPRETACION + ')…');
    let texto;
    try {
      texto = (await llamarGemini(promptBase + correccion)).trim();
    } catch (err) {
      if (!sigueVigente()) return null;
      console.error('Intento ' + intento + ' de lectura fallido:', err);
      ultimoError = err;
      fallosDeServicio++;
      if (err.definitivo || fallosDeServicio === 2) break;
      continue;
    }
    if (!sigueVigente()) return null;

    const problemas = problemasDeLectura(texto, consulta);
    if (!problemas.graves.length && !problemas.leves.length) return texto;
    if (!problemas.graves.length) aceptable = texto;
    const todos = problemas.graves.concat(problemas.leves);
    console.warn('La lectura no pasó la revisión:', todos);
    ultimoError = new Error('La lectura no respetó la carta: ' + todos.join('; ') + '.');
    correccion = '\n\nATENCIÓN: tu versión anterior tenía estos problemas. Escríbela de nuevo sin ellos:\n- ' + todos.join('\n- ');
  }
  if (aceptable) return aceptable;
  throw ultimoError;
}

async function solicitarInterpretacion() {
  const estadoEl = document.getElementById('interpretacion-estado');
  const textoEl = document.getElementById('interpretacion-texto');
  const reintentarBtn = document.getElementById('btn-reintentar');
  const turno = ++turnoDeInterpretacion;
  const sigueVigente = function () { return turno === turnoDeInterpretacion; };

  estadoEl.hidden = true;
  textoEl.innerHTML = '';
  reintentarBtn.hidden = true;
  estado.interpretacion = '';
  estado.idConsultaGuardada = null;
  actualizarOfertaDeGuardado();

  const consulta = {
    pregunta: estado.pregunta,
    fecha: estado.fecha,
    escudo: estado.escudo,
    dictamen: estado.dictamen,
    hilo: estado.hilo ? estado.hilo.consultas : [],
  };

  try {
    const texto = await obtenerLectura(consulta, sigueVigente);
    if (!sigueVigente()) return;
    // El cálculo se guarda junto con la lectura: así la bitácora dice con qué
    // reglas se llegó a cada veredicto, aunque las reglas cambien después.
    estado.interpretacion = texto + '\n\n' + dictamenEnMarkdown(consulta.dictamen);
    textoEl.innerHTML = renderizarMarkdownBasico(texto);
  } catch (ultimoError) {
    if (!sigueVigente()) return;
    // No hay lectura de respaldo: se muestra el error y se deja reintentar. El
    // veredicto calculado sigue en pantalla, porque no depende del modelo.
    reportarError(ultimoError, 'interpretacion', {
      hubo_sesion: !!usuarioActual,
      hubo_clave_propia: !!getApiKey(),
    });
    estadoEl.hidden = false;
    estadoEl.textContent = 'No se pudo obtener la lectura. ' + ultimoError.message +
      ' El veredicto de arriba está calculado y es válido.';
    reintentarBtn.hidden = false;
  }
  mostrarCargando(false);
  actualizarOfertaDeGuardado();
}

/* Marcas dentro de una línea: negritas, cursivas y código. Las negritas se
   resuelven antes que las cursivas para que ** no se confunda con *. */
function renderizarInline(texto) {
  return texto
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\n]+)_(?![_\w])/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/* Renderiza el Markdown que devuelve el modelo. Antes solo entendía negritas,
   así que los títulos (###) y las reglas (---) salían literales en pantalla. */
function renderizarMarkdownBasico(texto) {
  const escapado = String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const salida = [];
  let listaAbierta = null;   // 'ul' | 'ol' | null
  let parrafo = [];

  function cerrarParrafo() {
    if (!parrafo.length) return;
    salida.push('<p>' + renderizarInline(parrafo.join('<br>')) + '</p>');
    parrafo = [];
  }
  function cerrarLista() {
    if (!listaAbierta) return;
    salida.push('</' + listaAbierta + '>');
    listaAbierta = null;
  }
  function abrirLista(tipo) {
    if (listaAbierta === tipo) return;
    cerrarLista();
    salida.push('<' + tipo + '>');
    listaAbierta = tipo;
  }

  escapado.split('\n').forEach(function (crudo) {
    const linea = crudo.trim();

    if (!linea) {
      cerrarParrafo();
      cerrarLista();
      return;
    }

    // Regla horizontal: --- *** ___
    if (/^([-*_])\1{2,}$/.test(linea)) {
      cerrarParrafo();
      cerrarLista();
      salida.push('<hr>');
      return;
    }

    // Títulos: # a ######. Se mapean a h4/h5 para no competir con los de la app.
    const titulo = linea.match(/^(#{1,6})\s+(.*)$/);
    if (titulo) {
      cerrarParrafo();
      cerrarLista();
      const nivel = titulo[1].length <= 3 ? 4 : 5;
      salida.push('<h' + nivel + '>' + renderizarInline(titulo[2]) + '</h' + nivel + '>');
      return;
    }

    // Cita
    const cita = linea.match(/^&gt;\s?(.*)$/);
    if (cita) {
      cerrarParrafo();
      cerrarLista();
      salida.push('<blockquote>' + renderizarInline(cita[1]) + '</blockquote>');
      return;
    }

    // Lista con viñetas: "- algo" o "* algo" (no confundir con *cursiva*)
    const vineta = linea.match(/^[-*+]\s+(.*)$/);
    if (vineta) {
      cerrarParrafo();
      abrirLista('ul');
      salida.push('<li>' + renderizarInline(vineta[1]) + '</li>');
      return;
    }

    // Lista numerada: "1. algo"
    const numerada = linea.match(/^\d+[.)]\s+(.*)$/);
    if (numerada) {
      cerrarParrafo();
      abrirLista('ol');
      salida.push('<li>' + renderizarInline(numerada[1]) + '</li>');
      return;
    }

    cerrarLista();
    parrafo.push(linea);
  });

  cerrarParrafo();
  cerrarLista();
  return salida.join('');
}

/* ==========================================================================
   EXPORTAR A MARKDOWN
   ========================================================================== */

function figuraConCalidad(puntos, temaId) {
  const nombre = figuraPorPuntos(puntos).nombre;
  return nombre + ' (' + nombreDeCalidad(calidadGeneral(nombre, temaId)) + ')';
}

function construirMarkdownExport() {
  const e = estado.escudo;
  const fechaTexto = estado.fecha.toLocaleString('es-ES');
  const nombreDe = function (puntos) { return figuraConCalidad(puntos, estado.tema.id); };

  const lineas = [];
  lineas.push('# Consulta de geomancia');
  lineas.push('');
  lineas.push('**Fecha:** ' + fechaTexto);
  lineas.push('**Pregunta:** ' + estado.pregunta);
  lineas.push('**Tema:** ' + estado.tema.etiqueta + (estado.tema.casa ? ' (casa ' + estado.tema.casa + ')' : ''));
  lineas.push('');
  lineas.push('## Semilla (las 4 Madres)');
  e.madres.forEach(function (m, i) {
    lineas.push('- Madre ' + (i + 1) + ': ' + m.join(',') + ' → ' + nombreDe(m));
  });
  lineas.push('');
  lineas.push('## Hijas');
  e.hijas.forEach(function (h, i) {
    lineas.push('- Hija ' + (i + 1) + ': ' + h.join(',') + ' → ' + nombreDe(h));
  });
  lineas.push('');
  lineas.push('## Escudo resumido');
  e.sobrinas.forEach(function (s, i) {
    lineas.push('- Sobrina ' + (i + 1) + ': ' + nombreDe(s));
  });
  lineas.push('- Testigo Derecho: ' + nombreDe(e.testigoDerecho));
  lineas.push('- Testigo Izquierdo: ' + nombreDe(e.testigoIzquierdo));
  lineas.push('- **Juez: ' + nombreDe(e.juez) + '**');
  lineas.push('- Reconciliador: ' + nombreDe(e.reconciliador));
  lineas.push('');
  lineas.push('## Carta de 12 casas');
  CASAS.forEach(function (casaInfo, idx) {
    const marca = casaInfo.numero === estado.tema.casa ? ' ← **casa del tema**' : '';
    lineas.push('- Casa ' + casaInfo.numero + ' (' + casaInfo.significado + '): ' + nombreDe(e.casas[idx]) + marca);
  });
  lineas.push('');
  lineas.push('## Interpretación');
  lineas.push('');
  lineas.push(estado.interpretacion ||
    '⚠ (sin lectura: la consulta al modelo no terminó o falló)\n\n' + dictamenEnMarkdown(estado.dictamen));
  lineas.push('');
  lineas.push('## Verificación posterior');
  lineas.push('');
  lineas.push('(Completar en la bitácora: qué ocurrió realmente, qué acertó el veredicto y qué no)');

  return lineas.join('\n');
}

/* El copiado entrega el contenido ya renderizado (text/html) para que las apps
   de notas del celular lo peguen con formato, más una versión en texto plano
   sin símbolos de Markdown para las apps que no aceptan texto enriquecido. */

function markdownAHtmlExport(md) {
  // Se reutiliza el mismo renderizador que la pantalla, para que lo copiado
  // salga con el formato que se ve (títulos incluidos).
  return renderizarMarkdownBasico(md);
}

function markdownATextoPlano(md) {
  return md
    .replace(/^\s*([-*_])\1{2,}\s*$/gm, '')      // reglas horizontales
    .replace(/^#{1,6}\s*/gm, '')                   // títulos
    .replace(/^>\s*/gm, '')                        // citas
    .replace(/^[-*+] /gm, '• ')                    // viñetas
    .replace(/\*\*(.+?)\*\*/g, '$1')              // negritas
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?![*\w])/g, '$1$2')  // cursivas
    .replace(/`([^`]+)`/g, '$1');                  // código
}

async function copiarLectura() {
  const md = construirMarkdownExport();
  const html = markdownAHtmlExport(md);
  const plano = markdownATextoPlano(md);
  const aviso = document.getElementById('aviso-copiado');
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plano], { type: 'text/plain' }),
        }),
      ]);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(plano);
    } else {
      throw new Error('API de portapapeles no disponible.');
    }
  } catch (err) {
    const area = document.createElement('textarea');
    area.value = plano;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    document.body.removeChild(area);
  }
  aviso.hidden = false;
  setTimeout(function () { aviso.hidden = true; }, 2500);
}

/* ==========================================================================
   PANTALLA: CLAVE DE LA API DE GEMINI
   ========================================================================== */

let pantallaSiguienteTrasClave = 'pantalla-pregunta';

function abrirPantallaClave(siguientePantalla) {
  pantallaSiguienteTrasClave = siguientePantalla;
  const claveActual = getApiKey();
  const esEdicion = !!claveActual;

  document.getElementById('input-api-key').value = '';
  document.getElementById('input-api-key').placeholder = esEdicion
    ? 'Ya hay una clave guardada — pega una nueva para reemplazarla'
    : 'Pega tu API key de Gemini';
  document.getElementById('error-api-key').hidden = true;
  document.getElementById('btn-cancelar-api-key').hidden = !esEdicion;
  document.getElementById('btn-borrar-api-key').hidden = !esEdicion;

  mostrarPantalla('pantalla-clave');
}

function guardarApiKeyDesdeFormulario() {
  const input = document.getElementById('input-api-key');
  const errorEl = document.getElementById('error-api-key');
  const valor = input.value.trim();
  if (!valor) {
    errorEl.hidden = false;
    return;
  }
  errorEl.hidden = true;
  setApiKey(valor);
  salirDePantallaClave();
}

// Sale de la pantalla de clave hacia su destino, respetando el limpiado del
// textarea cuando ese destino es la pantalla de pregunta.
function salirDePantallaClave() {
  if (pantallaSiguienteTrasClave === 'pantalla-pregunta') {
    irAPantallaPregunta();
    return;
  }
  mostrarPantalla(pantallaSiguienteTrasClave);
}

/* ==========================================================================
   UI DE SESIÓN Y BITÁCORA
   ========================================================================== */

/* Lee los parámetros que Supabase devuelve al volver del enlace de acceso.
   Pueden venir en el fragmento (#) o en la query (?). */
function parametrosDeRetornoAuth() {
  const salida = {};
  ['hash', 'search'].forEach(function (parte) {
    const crudo = window.location[parte] || '';
    if (crudo.length < 2) return;
    new URLSearchParams(crudo.slice(1)).forEach(function (valor, clave) {
      salida[clave] = valor;
    });
  });
  return salida;
}

function limpiarUrlDeAuth() {
  history.replaceState(null, '', window.location.pathname);
}

/* Muestra en pantalla lo que pasó al volver del enlace. Sin esto, un enlace
   vencido o un redirect no autorizado dejaban la app en la pantalla inicial
   sin ninguna explicación. */
function mostrarErrorSesion(mensaje) {
  const el = document.getElementById('error-sesion');
  if (!el) return;
  if (!mensaje) {
    el.hidden = true;
    return;
  }
  el.textContent = mensaje;
  el.hidden = false;
}

const MENSAJES_ERROR_AUTH = {
  otp_expired: 'Ese enlace ya venció o fue usado. Entra con tu email y contraseña.',
  access_denied: 'El enlace no pudo validarse. Entra con tu email y contraseña.',
};

// Recupera la sesión existente (el enlace de acceso vuelve con el token en la
// URL) y queda escuchando los cambios de sesión.
let sesionLista = Promise.resolve();

function inicializarSesion() {
  const cliente = iniciarSupabase();
  if (!cliente) {
    actualizarUiSesion();
    return;
  }

  cliente.auth.onAuthStateChange(function (evento, sesion) {
    usuarioActual = (sesion && sesion.user) || null;
    actualizarUiSesion();
  });

  const params = parametrosDeRetornoAuth();
  const veniaDeUnEnlace = !!(params.access_token || params.code || params.error || params.error_code);

  sesionLista = cliente.auth.getSession().then(function (res) {
    usuarioActual = (res && res.data && res.data.session && res.data.session.user) || null;
    actualizarUiSesion();

    if (usuarioActual) {
      mostrarErrorSesion('');
      if (veniaDeUnEnlace) limpiarUrlDeAuth();
      return;
    }

    if (!veniaDeUnEnlace) return;

    // Se volvió de un enlace pero no hay sesión: hay que decir por qué.
    const codigo = params.error_code || params.error || '';
    const detalle = params.error_description ? decodeURIComponent(params.error_description.replace(/\+/g, ' ')) : '';
    const conocido = MENSAJES_ERROR_AUTH[codigo];
    console.error('Retorno de enlace sin sesión. Parámetros:', params, 'getSession:', res);
    mostrarErrorSesion(
      conocido ||
      ('No se pudo iniciar sesión con el enlace' + (codigo ? ' (' + codigo + ')' : '') + '. ' +
       (detalle || 'Entra con tu email y contraseña.'))
    );
    mostrarPantalla('pantalla-sesion');
    limpiarUrlDeAuth();
  }).catch(function (err) {
    console.warn('No se pudo recuperar la sesión:', err);
  });
}


function actualizarUiSesion() {
  const btnBitacora = document.getElementById('btn-bitacora');
  const btnSesion = document.getElementById('btn-sesion');
  const estadoEl = document.getElementById('estado-sesion');
  if (!btnBitacora || !btnSesion || !estadoEl) return;

  if (!bitacoraDisponible()) {
    btnBitacora.hidden = true;
    btnSesion.hidden = true;
    estadoEl.hidden = true;
    return;
  }

  const dentro = !!usuarioActual;
  btnBitacora.hidden = !dentro;
  btnSesion.hidden = dentro;
  estadoEl.hidden = !dentro;
  if (dentro) {
    estadoEl.textContent = 'Sesión de ' + usuarioActual.email +
      (almacenamientoEnMemoria ? ' · no se pudo guardar en este navegador: al recargar habrá que entrar de nuevo' : '');
  }
}

/* Un solo formulario para entrar o crear la cuenta. */
function credencialesDelFormulario() {
  const email = document.getElementById('input-email').value.trim();
  const contrasena = document.getElementById('input-password').value;
  const errorEl = document.getElementById('error-email');

  if (!email || email.indexOf('@') < 1 || email.indexOf('.') < 0) {
    errorEl.textContent = 'Escribe un email válido.';
    errorEl.hidden = false;
    return null;
  }
  if (contrasena.length < 6) {
    errorEl.textContent = 'La contraseña necesita al menos 6 caracteres.';
    errorEl.hidden = false;
    return null;
  }
  errorEl.hidden = true;
  mostrarErrorSesion('');
  return { email: email, contrasena: contrasena };
}

// Traduce los errores de Supabase a algo accionable en castellano.
function mensajeDeErrorAuth(err) {
  const codigo = (err && err.code) || '';
  const texto = (err && err.message) || '';
  if (codigo === 'invalid_credentials' || /Invalid login credentials/i.test(texto)) {
    return 'Email o contraseña incorrectos. Si todavía no tienes cuenta, toca "crear una".';
  }
  if (codigo === 'user_already_exists' || /already registered/i.test(texto)) {
    return 'Ya existe una cuenta con ese email. Entra con su contraseña. ' +
      'Si la cuenta vieja se creó con enlace mágico y no tiene contraseña, bórrala en Supabase (Authentication → Users) y vuelve a crearla.';
  }
  if (codigo === 'weak_password' || /Password should be/i.test(texto)) {
    return 'La contraseña es demasiado débil: usa al menos 6 caracteres.';
  }
  if (codigo === 'email_address_invalid' || /invalid.*email/i.test(texto)) {
    return 'Supabase rechazó ese email. Prueba con otra dirección.';
  }
  if (/signups not allowed|Signup is disabled/i.test(texto)) {
    return 'El registro está desactivado en Supabase. Activa "Allow new users to sign up" en Authentication → Sign In / Providers.';
  }
  if ((err && err.name === 'QuotaExceededError') || /quota has been exceeded|exceeded the quota/i.test(texto)) {
    return 'El almacenamiento de este navegador está lleno, así que no se pudo guardar la sesión. ' +
      'Prueba de nuevo: ahora la sesión sigue en memoria. Para que quede guardada, libera espacio del navegador.';
  }
  if (codigo === 'over_request_rate_limit' || /rate limit/i.test(texto) || (err && err.status === 429)) {
    return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.';
  }
  return texto || 'No se pudo completar la operación.';
}

async function conBotonOcupado(boton, textoOcupado, accion) {
  const original = boton.textContent;
  boton.disabled = true;
  boton.textContent = textoOcupado;
  try {
    await accion();
  } finally {
    boton.disabled = false;
    boton.textContent = original;
  }
}

async function entrarDesdeFormulario() {
  const cred = credencialesDelFormulario();
  if (!cred) return;
  const boton = document.getElementById('btn-entrar');
  await conBotonOcupado(boton, 'Entrando…', async function () {
    try {
      await entrarConContrasena(cred.email, cred.contrasena);
      mostrarPantalla('pantalla-inicio');
    } catch (err) {
      console.error('No se pudo entrar:', err);
      mostrarErrorSesion(mensajeDeErrorAuth(err));
    }
  });
}

async function crearCuentaDesdeFormulario() {
  const cred = credencialesDelFormulario();
  if (!cred) return;
  const boton = document.getElementById('btn-crear-cuenta');
  await conBotonOcupado(boton, 'Creando…', async function () {
    try {
      await crearCuenta(cred.email, cred.contrasena);
      mostrarPantalla('pantalla-inicio');
    } catch (err) {
      console.error('No se pudo crear la cuenta:', err);
      mostrarErrorSesion(mensajeDeErrorAuth(err));
    }
  });
}

function fechaLegible(iso) {
  try {
    return new Date(iso).toLocaleString('es-ES');
  } catch (err) {
    return iso;
  }
}

/* Filtro y orden elegidos. Viven en memoria a propósito: la app no guarda
   estado de lectura en localStorage. */
let filtroTemaBitacora = '';
let ordenBitacora = 'recientes';

const ORDEN_ACIERTO = ['acerto', 'parcial', 'fallo', 'sin_verificar'];

/* Arma los hilos a partir de la lista plana: cada tirada original con sus
   seguimientos colgando. Una sola pasada, y si la tirada madre quedó fuera de
   las 200 filas leídas, el seguimiento se muestra igual como si fuera raíz —
   antes que desaparecer de la bitácora. */
function agruparEnHilos(consultas) {
  const nodos = {};
  consultas.forEach(function (c) {
    nodos[c.id] = { raiz: c, seguimientos: [], ultimaActividad: c.creada_en };
  });

  const hilos = [];
  consultas.forEach(function (c) {
    const padre = c.origen_id ? nodos[c.origen_id] : null;
    if (padre) padre.seguimientos.push(c);
    else hilos.push(nodos[c.id]);
  });

  hilos.forEach(function (h) {
    // Dentro del hilo se lee como una conversación: del más viejo al más nuevo.
    h.seguimientos.sort(function (a, b) {
      return new Date(a.creada_en) - new Date(b.creada_en);
    });
    h.ultimaActividad = h.seguimientos.length
      ? h.seguimientos[h.seguimientos.length - 1].creada_en
      : h.raiz.creada_en;
  });

  return hilos;
}

/* Ordena por la última actividad del hilo, no por la fecha de la tirada: una
   consulta vieja que se acaba de retomar vuelve arriba, que es donde se
   la busca. */
function ordenarHilos(hilos, orden) {
  const copia = hilos.slice();
  if (orden === 'antiguas') {
    return copia.sort(function (a, b) {
      return new Date(a.ultimaActividad) - new Date(b.ultimaActividad);
    });
  }
  if (orden === 'acierto') {
    return copia.sort(function (a, b) {
      const ra = ORDEN_ACIERTO.indexOf(a.raiz.acierto || 'sin_verificar');
      const rb = ORDEN_ACIERTO.indexOf(b.raiz.acierto || 'sin_verificar');
      if (ra !== rb) return ra - rb;
      return new Date(b.ultimaActividad) - new Date(a.ultimaActividad);
    });
  }
  return copia.sort(function (a, b) {
    return new Date(b.ultimaActividad) - new Date(a.ultimaActividad);
  });
}

async function abrirBitacora() {
  mostrarPantalla('pantalla-bitacora');
  const estadoEl = document.getElementById('estado-bitacora');
  const listaEl = document.getElementById('lista-bitacora');
  estadoEl.hidden = false;
  estadoEl.textContent = 'Cargando…';
  listaEl.innerHTML = '';

  ocultar('bloque-exportar');
  ocultar('controles-bitacora');

  let consultas;
  try {
    consultas = await listarConsultas();
  } catch (err) {
    estadoEl.textContent = 'No se pudo cargar la bitácora: ' + err.message;
    return;
  }

  consultasCargadas = consultas;
  renderizarBitacora();
}

/* Repinta la lista con el filtro y el orden vigentes, sin volver a pedir nada:
   con 200 filas como techo, filtrar y ordenar en el navegador alcanza. */
function renderizarBitacora() {
  const estadoEl = document.getElementById('estado-bitacora');
  const listaEl = document.getElementById('lista-bitacora');
  const controles = document.getElementById('controles-bitacora');
  const bloqueExportar = document.getElementById('bloque-exportar');

  const verSi = function (el, visible) { if (el) el.hidden = !visible; };

  listaEl.innerHTML = '';
  estadoEl.hidden = false;

  if (!consultasCargadas.length) {
    estadoEl.textContent = 'Todavía no hay consultas guardadas.';
    verSi(controles, false);
    verSi(bloqueExportar, false);
    return;
  }

  verSi(controles, true);
  verSi(bloqueExportar, true);

  const hilos = agruparEnHilos(consultasCargadas);
  // El filtro mira siempre la tirada original: filtrar fila por fila dejaría
  // seguimientos sueltos sin su madre.
  const visibles = filtroTemaBitacora
    ? hilos.filter(function (h) { return h.raiz.tema_id === filtroTemaBitacora; })
    : hilos;

  if (!visibles.length) {
    estadoEl.textContent = 'Ninguna consulta de ese tema.';
    return;
  }

  estadoEl.textContent = resumenDeBitacora(hilos, visibles);

  const ordenados = ordenarHilos(visibles, ordenBitacora);
  let grupoActual = null;

  ordenados.forEach(function (h) {
    if (ordenBitacora === 'acierto') {
      const acierto = h.raiz.acierto || 'sin_verificar';
      if (acierto !== grupoActual) {
        grupoActual = acierto;
        const titulo = document.createElement('h3');
        titulo.className = 'grupo-bitacora';
        titulo.textContent = ETIQUETAS_ACIERTO[acierto];
        listaEl.appendChild(titulo);
      }
    }
    listaEl.appendChild(crearTarjetaBitacora(h.raiz, h.seguimientos));
  });
}

/* Una línea con el estado de la bitácora: cuántas tiradas hay, cuántas
   repreguntas, y cómo viene el acierto. */
function resumenDeBitacora(hilos, visibles) {
  const mostrados = visibles || hilos;
  const seguimientos = mostrados.reduce(function (n, h) { return n + h.seguimientos.length; }, 0);

  let base = mostrados.length + (mostrados.length === 1 ? ' tirada' : ' tiradas');
  if (mostrados.length !== hilos.length) base += ' de ' + hilos.length;
  if (seguimientos) {
    base += ' · ' + seguimientos + (seguimientos === 1 ? ' seguimiento' : ' seguimientos');
  }

  const raices = mostrados.map(function (h) { return h.raiz; });
  const verificadas = raices.filter(function (c) { return c.acierto && c.acierto !== 'sin_verificar'; });
  if (!verificadas.length) {
    return base + ' · ninguna verificada todavía';
  }
  const aciertos = verificadas.filter(function (c) { return c.acierto === 'acerto'; }).length;
  const parciales = verificadas.filter(function (c) { return c.acierto === 'parcial'; }).length;
  return base + ' · ' + verificadas.length + ' verificadas · ' +
    aciertos + ' acertó, ' + parciales + ' parcial, ' +
    (verificadas.length - aciertos - parciales) + ' falló';
}

function poblarFiltroTemas() {
  const select = document.getElementById('filtro-tema');
  if (!select) return;
  select.innerHTML = '';

  const todos = document.createElement('option');
  todos.value = '';
  todos.textContent = 'Todos los temas';
  select.appendChild(todos);

  TEMAS.forEach(function (t) {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = t.etiqueta;
    select.appendChild(opt);
  });
}

/* `cuantos` son las consultas que siguieron; el hilo las cuenta con la raíz. */
function textoDeSeguimientos(cuantos) {
  if (!cuantos) return '';
  return ' · hilo de ' + (cuantos + 1) + ' consultas';
}

function crearTarjetaBitacora(consulta, seguimientos) {
  const hilo = seguimientos || [];
  const juez = figuraPorPuntos(consulta.juez);
  const item = document.createElement('details');
  item.className = 'entrada-bitacora';

  const resumen = document.createElement('summary');
  const acierto = consulta.acierto || 'sin_verificar';
  resumen.innerHTML =
    '<span class="entrada-pregunta"></span>' +
    '<span class="entrada-meta"></span>' +
    '<span class="marca-acierto ' + acierto + '"></span>';
  resumen.querySelector('.entrada-pregunta').textContent = consulta.pregunta;
  resumen.querySelector('.entrada-meta').textContent =
    fechaLegible(consulta.creada_en) + ' · Juez: ' + juez.nombre + textoDeSeguimientos(hilo.length);
  resumen.querySelector('.marca-acierto').textContent = ETIQUETAS_ACIERTO[acierto];
  item.appendChild(resumen);

  const cuerpo = document.createElement('div');
  cuerpo.className = 'entrada-cuerpo';

  const meta = document.createElement('p');
  meta.className = 'entrada-tema';
  meta.textContent = 'Tema: ' + consulta.tema_etiqueta +
    (consulta.casa_tema ? ' (casa ' + consulta.casa_tema + ')' : '');
  cuerpo.appendChild(meta);

  cuerpo.appendChild(crearBotonSeguirAsunto(consulta));

  const interp = document.createElement('div');
  interp.className = 'interpretacion-texto';
  interp.innerHTML = renderizarMarkdownBasico(consulta.interpretacion);
  cuerpo.appendChild(interp);

  agregarNotasDeLecturaAntigua(cuerpo, consulta);
  cuerpo.appendChild(crearEscudoDeConsulta(consulta));
  cuerpo.appendChild(crearFormularioVerificacion(consulta));

  // Las consultas siguientes del asunto, de la más vieja a la más nueva.
  if (hilo.length) {
    const contenedorHilo = document.createElement('div');
    contenedorHilo.className = 'hilo';

    const titulo = document.createElement('h4');
    titulo.className = 'titulo-hilo';
    titulo.textContent = 'Después, en este mismo asunto';
    contenedorHilo.appendChild(titulo);

    hilo.forEach(function (s) {
      crearTarjetaSeguimiento(s, contenedorHilo);
    });
    cuerpo.appendChild(contenedorHilo);
  }

  cuerpo.appendChild(crearBorradoDeEntrada(consulta, item));
  item.appendChild(cuerpo);
  return item;
}

/* Las lecturas anteriores al dictamen calculado no se tocan: se muestran tal
   cual, con el veredicto de las reglas actuales al lado y, si nombran figuras
   que no están en su escudo, con un aviso. */
function agregarNotasDeLecturaAntigua(cuerpo, consulta) {
  if ((consulta.interpretacion || '').indexOf('## Cómo se calculó') !== -1) return;

  const ajenas = figurasAjenasEnGuardada(consulta);
  if (ajenas.length) {
    const aviso = document.createElement('p');
    aviso.className = 'aviso-lectura-antigua';
    aviso.textContent = 'Esta lectura se escribió con la tabla de figuras antigua y nombra figuras que no están en tu escudo (' +
      ajenas.join(', ') + '). El escudo guardado es correcto.';
    cuerpo.appendChild(aviso);
  }

  try {
    const escudo = escudoDeConsulta(consulta);
    if (verificarEscudo(escudo).length) return;
    const bloque = document.createElement('details');
    bloque.className = 'bloque-recalculo';
    const titulo = document.createElement('summary');
    titulo.textContent = 'Veredicto con las reglas actuales';
    bloque.appendChild(titulo);
    const cont = document.createElement('div');
    cont.className = 'dictamen';
    pintarDictamenEn(cont, dictaminar(escudo, consulta.tema_id, sentidoSugerido(consulta.pregunta)));
    bloque.appendChild(cont);
    cuerpo.appendChild(bloque);
  } catch (err) {
    console.warn('No se pudo recalcular el veredicto de la consulta', consulta.id, err);
  }
}

/* Tarjeta de un paso del hilo. Clase distinta de la tarjeta raíz a propósito:
   anidar `.entrada-bitacora` dentro de sí misma rompería los selectores de la
   lista. Lleva su propio escudo, porque cada paso es una tirada de verdad. */
function crearTarjetaSeguimiento(consulta, contenedorHilo) {
  const juez = figuraPorPuntos(consulta.juez);
  const item = document.createElement('details');
  item.className = 'entrada-hilo';

  const resumen = document.createElement('summary');
  const acierto = consulta.acierto || 'sin_verificar';
  resumen.innerHTML =
    '<span class="entrada-pregunta"></span>' +
    '<span class="entrada-meta"></span>' +
    '<span class="marca-acierto ' + acierto + '"></span>';
  resumen.querySelector('.entrada-pregunta').textContent = consulta.pregunta;
  resumen.querySelector('.entrada-meta').textContent =
    fechaLegible(consulta.creada_en) + ' · Juez: ' + juez.nombre;
  resumen.querySelector('.marca-acierto').textContent = ETIQUETAS_ACIERTO[acierto];
  item.appendChild(resumen);

  const cuerpo = document.createElement('div');
  cuerpo.className = 'entrada-cuerpo';

  cuerpo.appendChild(crearBotonSeguirAsunto(consulta));

  const interp = document.createElement('div');
  interp.className = 'interpretacion-texto';
  interp.innerHTML = renderizarMarkdownBasico(consulta.interpretacion);
  cuerpo.appendChild(interp);

  agregarNotasDeLecturaAntigua(cuerpo, consulta);
  cuerpo.appendChild(crearEscudoDeConsulta(consulta));
  cuerpo.appendChild(crearFormularioVerificacion(consulta));
  cuerpo.appendChild(crearBorradoDeEntrada(consulta, item));
  item.appendChild(cuerpo);

  if (contenedorHilo) contenedorHilo.appendChild(item);
  return item;
}

/* Las consultas del asunto al que pertenece una fila, de la más vieja a la más
   nueva, empezando por la raíz. */
function pasosDelHilo(consulta) {
  const raizId = consulta.origen_id || consulta.id;
  const pasos = consultasCargadas
    .filter(function (c) { return c.id === raizId || c.origen_id === raizId; })
    .sort(function (a, b) { return new Date(a.creada_en) - new Date(b.creada_en); });

  // Estos escudos vienen de Supabase, no de un calcularEscudo() recién
  // corrido: a diferencia de la consulta en vivo, sí pueden estar
  // desalineados (fila corrupta, migración vieja). No bloquea el hilo —
  // solo lo deja anotado, igual que el resto de los fallos de datos de la app.
  pasos.forEach(function (paso) {
    const problemas = verificarEscudo(escudoDeConsulta(paso));
    if (problemas.length) {
      console.warn('El escudo de la consulta ' + paso.id + ' no cuadra matemáticamente:', problemas);
      reportarError(new Error('Escudo inconsistente en un paso del hilo'), 'hilo.verificarEscudo',
        { id: paso.id, problemas: problemas });
    }
  });

  return pasos;
}

/* Seguir un asunto abre el flujo normal de consulta con el hilo cargado: se
   traza un escudo nuevo, pero la interpretación se pide sabiendo lo anterior.
   Va arriba del cuerpo de la tarjeta y no al final: enterrado bajo el escudo y
   la verificación, nadie lo encontraba. */
function crearBotonSeguirAsunto(consulta) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'btn btn-secundario btn-seguir-asunto';
  boton.textContent = 'Seguir este asunto';

  boton.addEventListener('click', function () {
    const pasos = pasosDelHilo(consulta);
    estado.hilo = {
      raizId: consulta.origen_id || consulta.id,
      consultas: pasos,
    };
    estado.tema = TEMAS.find(function (t) { return t.id === consulta.tema_id; }) || estado.tema;

    const select = document.getElementById('select-tema');
    if (select) select.value = estado.tema.id;

    // La pregunta anterior no se arrastra: la nueva es otra.
    // irAPantallaPregunta la limpia y ya refresca el cartel del hilo.
    estado.preguntaConsumida = true;
    irAPantallaPregunta();
  });

  return boton;
}

/* ==========================================================================
   RESPALDO: EXPORTAR LA BITÁCORA ENTERA
   ========================================================================== */

// Consultas de la última carga, para exportar sin volver a pedirlas.
let consultasCargadas = [];

function bitacoraAMarkdown(consultas) {
  const hilos = agruparEnHilos(consultas);
  const cuantosSeguimientos = hilos.reduce(function (n, h) { return n + h.seguimientos.length; }, 0);

  const lineas = [];
  lineas.push('# Bitácora de geomancia');
  lineas.push('');
  lineas.push('**Exportada:** ' + new Date().toLocaleString('es-ES'));
  lineas.push('**Consultas:** ' + hilos.length + ' tiradas' +
    (cuantosSeguimientos ? ' · ' + cuantosSeguimientos + ' seguimientos' : ''));

  const verificadas = consultas.filter(function (c) { return c.acierto && c.acierto !== 'sin_verificar'; });
  if (verificadas.length) {
    const aciertos = verificadas.filter(function (c) { return c.acierto === 'acerto'; }).length;
    const parciales = verificadas.filter(function (c) { return c.acierto === 'parcial'; }).length;
    const fallos = verificadas.filter(function (c) { return c.acierto === 'fallo'; }).length;
    lineas.push('**Verificadas:** ' + verificadas.length +
      ' — acertó ' + aciertos + ', parcial ' + parciales + ', falló ' + fallos);
  }
  lineas.push('');

  /* Cada paso de un hilo es una tirada propia, así que se escribe con el mismo
     detalle que una consulta suelta. `titulo` distingue la raíz del seguimiento. */
  const escribirConsulta = function (c, titulo) {
    const nombreDe = function (puntos) { return figuraConCalidad(puntos, c.tema_id); };
    lineas.push(titulo);
    lineas.push('');
    lineas.push('**Fecha:** ' + fechaLegible(c.creada_en));
    lineas.push('**Tema:** ' + c.tema_etiqueta + (c.casa_tema ? ' (casa ' + c.casa_tema + ')' : ''));
    lineas.push('**Resultado registrado:** ' + (ETIQUETAS_ACIERTO[c.acierto || 'sin_verificar']));
    lineas.push('');

    lineas.push('### Madres');
    c.madres.forEach(function (m, n) { lineas.push('- Madre ' + (n + 1) + ': ' + nombreDe(m)); });
    lineas.push('');
    lineas.push('### Hijas');
    c.hijas.forEach(function (h, n) { lineas.push('- Hija ' + (n + 1) + ': ' + nombreDe(h)); });
    lineas.push('');
    lineas.push('### Escudo');
    c.sobrinas.forEach(function (s, n) { lineas.push('- Sobrina ' + (n + 1) + ': ' + nombreDe(s)); });
    lineas.push('- Testigo Derecho: ' + nombreDe(c.testigo_derecho));
    lineas.push('- Testigo Izquierdo: ' + nombreDe(c.testigo_izquierdo));
    lineas.push('- **Juez: ' + nombreDe(c.juez) + '**');
    lineas.push('- Reconciliador: ' + nombreDe(c.reconciliador));
    lineas.push('');
    lineas.push('### Carta de 12 casas');
    CASAS.forEach(function (casaInfo, idx) {
      const marca = casaInfo.numero === c.casa_tema ? ' ← **casa del tema**' : '';
      lineas.push('- Casa ' + casaInfo.numero + ' (' + casaInfo.significado + '): ' + nombreDe(c.casas[idx]) + marca);
    });
    lineas.push('');
    lineas.push('### Interpretación');
    lineas.push('');
    lineas.push(c.interpretacion || '(sin interpretación)');
    lineas.push('');
    lineas.push('### Qué ocurrió realmente');
    lineas.push('');
    lineas.push(c.resultado_real || '(sin verificar)');
    lineas.push('');
  };

  hilos.forEach(function (h, i) {
    lineas.push('---');
    lineas.push('');
    escribirConsulta(h.raiz, '## ' + (i + 1) + '. ' + h.raiz.pregunta);

    h.seguimientos.forEach(function (s, j) {
      escribirConsulta(s, '## ' + (i + 1) + '.' + (j + 1) +
        ' — Seguimiento de «' + h.raiz.pregunta + '»: ' + s.pregunta);
    });
  });

  return lineas.join('\n');
}

function descargarArchivo(nombre, contenido, tipo) {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function sufijoDeFecha() {
  const d = new Date();
  const dos = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
}

function avisarExportacion(mensaje) {
  const aviso = document.getElementById('aviso-exportado');
  if (!aviso) return;
  aviso.textContent = mensaje;
  aviso.hidden = false;
  setTimeout(function () { aviso.hidden = true; }, 4000);
}

function exportarBitacoraMarkdown() {
  if (!consultasCargadas.length) return;
  descargarArchivo('bitacora-geomancia-' + sufijoDeFecha() + '.md',
    bitacoraAMarkdown(consultasCargadas), 'text/markdown;charset=utf-8');
  avisarExportacion('Markdown generado (' + consultasCargadas.length + ' consultas).');
}

function exportarBitacoraJson() {
  if (!consultasCargadas.length) return;
  const datos = {
    exportado_en: new Date().toISOString(),
    total: consultasCargadas.length,
    consultas: consultasCargadas,
  };
  descargarArchivo('bitacora-geomancia-' + sufijoDeFecha() + '.json',
    JSON.stringify(datos, null, 2), 'application/json;charset=utf-8');
  avisarExportacion('JSON generado (' + consultasCargadas.length + ' consultas).');
}

/* Redibuja el escudo y las 12 casas de una consulta guardada, para poder
   auditar contra qué figuras se escribió la interpretación. */
function crearEscudoDeConsulta(consulta) {
  const escudo = escudoDeConsulta(consulta);

  const envoltorio = document.createElement('div');

  const detEscudo = document.createElement('details');
  detEscudo.className = 'bloque-escudo';
  const resEscudo = document.createElement('summary');
  resEscudo.textContent = 'Escudo completo';
  detEscudo.appendChild(resEscudo);
  const contEscudo = document.createElement('div');
  detEscudo.appendChild(contEscudo);
  envoltorio.appendChild(detEscudo);

  const detCasas = document.createElement('details');
  detCasas.className = 'bloque-casas';
  const resCasas = document.createElement('summary');
  resCasas.textContent = 'Carta de casas';
  detCasas.appendChild(resCasas);
  const contCasas = document.createElement('div');
  contCasas.className = 'carta-casas';
  detCasas.appendChild(contCasas);
  envoltorio.appendChild(detCasas);

  // Se dibuja recién al abrir: con muchas entradas, pintarlas todas de entrada
  // haría lenta la bitácora.
  let escudoPintado = false;
  detEscudo.addEventListener('toggle', function () {
    if (detEscudo.open && !escudoPintado) {
      try {
        pintarEscudoEn(contEscudo, escudo);
        escudoPintado = true;
      } catch (err) {
        contEscudo.textContent = 'No se pudo dibujar el escudo guardado.';
        console.error('Escudo inválido en la consulta', consulta.id, err);
      }
    }
  });

  let casasPintadas = false;
  detCasas.addEventListener('toggle', function () {
    if (detCasas.open && !casasPintadas) {
      try {
        pintarCartaCasasEn(contCasas, consulta.casas, consulta.casa_tema, consulta.tema_id);
        casasPintadas = true;
      } catch (err) {
        contCasas.textContent = 'No se pudo dibujar la carta de casas guardada.';
        console.error('Casas inválidas en la consulta', consulta.id, err);
      }
    }
  });

  return envoltorio;
}

/* Borrado de una entrada, con confirmación en dos pasos para no perder una
   lectura por un toque accidental en el celular. */
function crearBorradoDeEntrada(consulta, item) {
  const zona = document.createElement('div');
  zona.className = 'zona-borrado';

  // Se cuenta al momento de confirmar y no al crear la tarjeta: el hilo puede
  // haber crecido en esta misma visita, y el aviso tiene que decir la verdad.
  const seguimientosDeAhora = function () {
    return consultasCargadas.filter(function (c) { return c.origen_id === consulta.id; });
  };

  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'btn-enlace btn-enlace-peligro';
  boton.textContent = consulta.origen_id ? 'Eliminar este seguimiento' : 'Eliminar esta consulta';

  const confirmar = document.createElement('div');
  confirmar.className = 'confirmar-borrado';
  confirmar.hidden = true;

  const pregunta = document.createElement('p');
  pregunta.className = 'entrada-tema';
  confirmar.appendChild(pregunta);

  const fila = document.createElement('div');
  fila.className = 'fila-botones';

  const cancelar = document.createElement('button');
  cancelar.type = 'button';
  cancelar.className = 'btn btn-secundario';
  cancelar.textContent = 'Cancelar';
  cancelar.addEventListener('click', function () {
    confirmar.hidden = true;
    boton.hidden = false;
  });

  const eliminar = document.createElement('button');
  eliminar.type = 'button';
  eliminar.className = 'btn btn-secundario btn-quitar';
  eliminar.textContent = 'Sí, eliminar';
  eliminar.addEventListener('click', async function () {
    eliminar.disabled = true;
    eliminar.textContent = 'Eliminando…';
    try {
      await borrarConsulta(consulta.id);
      if (estado.idConsultaGuardada === consulta.id) {
        estado.idConsultaGuardada = null;
        actualizarOfertaDeGuardado();
      }
      // La base borra el hilo en cascada; aquí hay que sacarlo de la copia local.
      consultasCargadas = consultasCargadas.filter(function (c) {
        return c.id !== consulta.id && c.origen_id !== consulta.id;
      });
      item.remove();
      if (!consultasCargadas.length) {
        const estadoEl = document.getElementById('estado-bitacora');
        estadoEl.textContent = 'Todavía no hay consultas guardadas.';
        estadoEl.hidden = false;
        ocultar('controles-bitacora');
        ocultar('bloque-exportar');
      }
    } catch (err) {
      console.error('No se pudo eliminar la consulta:', err);
      pregunta.textContent = 'No se pudo eliminar: ' + err.message;
      eliminar.disabled = false;
      eliminar.textContent = 'Sí, eliminar';
    }
  });

  fila.appendChild(cancelar);
  fila.appendChild(eliminar);
  confirmar.appendChild(fila);

  boton.addEventListener('click', function () {
    // Se avisa del arrastre: en la base el borrado de la madre es en cascada.
    const cuantos = seguimientosDeAhora().length;
    pregunta.textContent = cuantos
      ? '¿Eliminar esta consulta de tu bitácora? Se eliminarán también sus ' +
        cuantos + (cuantos === 1 ? ' seguimiento' : ' seguimientos') + '. No se puede deshacer.'
      : '¿Eliminar esta consulta de tu bitácora? No se puede deshacer.';
    boton.hidden = true;
    confirmar.hidden = false;
  });

  zona.appendChild(boton);
  zona.appendChild(confirmar);
  return zona;
}

function crearFormularioVerificacion(consulta) {
  const form = document.createElement('div');
  form.className = 'verificacion';

  const titulo = document.createElement('h4');
  titulo.textContent = 'Verificación posterior';
  form.appendChild(titulo);

  const area = document.createElement('textarea');
  area.rows = 3;
  area.placeholder = 'Qué ocurrió realmente…';
  area.value = consulta.resultado_real || '';
  form.appendChild(area);

  const fila = document.createElement('div');
  fila.className = 'fila-acierto';
  const seleccion = { valor: consulta.acierto || 'sin_verificar' };
  const botones = [];

  ['acerto', 'parcial', 'fallo'].forEach(function (valor) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-acierto' + (seleccion.valor === valor ? ' activo' : '');
    btn.textContent = ETIQUETAS_ACIERTO[valor];
    btn.addEventListener('click', function () {
      seleccion.valor = valor;
      botones.forEach(function (b) { b.classList.remove('activo'); });
      btn.classList.add('activo');
    });
    botones.push(btn);
    fila.appendChild(btn);
  });
  form.appendChild(fila);

  const guardar = document.createElement('button');
  guardar.type = 'button';
  guardar.className = 'btn btn-secundario';
  guardar.textContent = 'Guardar verificación';
  const aviso = document.createElement('p');
  aviso.className = 'aviso-guardado';
  aviso.hidden = true;

  guardar.addEventListener('click', async function () {
    guardar.disabled = true;
    guardar.textContent = 'Guardando…';
    try {
      await guardarVerificacion(consulta.id, area.value.trim(), seleccion.valor);
      // La copia en memoria también, para que el orden por resultado y el
      // export reflejen esto sin recargar la bitácora.
      consulta.resultado_real = area.value.trim();
      consulta.acierto = seleccion.valor;
      aviso.textContent = 'Verificación guardada.';
      aviso.hidden = false;
      const marca = form.closest('.entrada-bitacora, .entrada-hilo').querySelector('.marca-acierto');
      marca.className = 'marca-acierto ' + seleccion.valor;
      marca.textContent = ETIQUETAS_ACIERTO[seleccion.valor];
    } catch (err) {
      aviso.textContent = 'No se pudo guardar: ' + err.message;
      aviso.hidden = false;
    } finally {
      guardar.disabled = false;
      guardar.textContent = 'Guardar verificación';
    }
  });

  form.appendChild(guardar);
  form.appendChild(aviso);
  return form;
}

/* ==========================================================================
   REINICIO DE CONSULTA
   ========================================================================== */

// Se llama cada vez que cambia el texto (al escribir o al limpiarlo a mano).
/* ==========================================================================
   UI DE LA REVISIÓN DE LA PREGUNTA
   ========================================================================== */

function ocultarPanelRevision() {
  const panel = document.getElementById('panel-revision');
  if (panel) {
    panel.hidden = true;
    panel.innerHTML = '';
  }
}

function crearBotonAplicar(texto, alAplicar) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-secundario';
  btn.textContent = texto;
  btn.addEventListener('click', function () {
    alAplicar();
    btn.disabled = true;
    btn.textContent = 'Aplicado ✓';
  });
  return btn;
}

function mostrarPanelRevision(revision) {
  const panel = document.getElementById('panel-revision');
  panel.innerHTML = '';
  panel.hidden = false;

  const titulo = document.createElement('p');
  titulo.className = 'revision-titulo ' + (revision.apta ? 'apta' : 'reformular');
  titulo.textContent = revision.apta
    ? '✓ La pregunta sirve tal como está'
    : '⚠ Conviene reformularla';
  panel.appendChild(titulo);

  if (revision.motivo) {
    const motivo = document.createElement('p');
    motivo.className = 'revision-motivo';
    motivo.textContent = revision.motivo;
    panel.appendChild(motivo);
  }

  // Reformulación sugerida: se ofrece, nunca se aplica sola.
  if (revision.reformulada && revision.reformulada !== document.getElementById('input-pregunta').value.trim()) {
    const etiqueta = document.createElement('p');
    etiqueta.className = 'revision-etiqueta';
    etiqueta.textContent = 'Pregunta sugerida';
    panel.appendChild(etiqueta);

    const sugerida = document.createElement('blockquote');
    sugerida.className = 'revision-sugerida';
    sugerida.textContent = revision.reformulada;
    panel.appendChild(sugerida);

    panel.appendChild(crearBotonAplicar('Usar esta pregunta', function () {
      const input = document.getElementById('input-pregunta');
      input.value = revision.reformulada;
      actualizarContadorPregunta();
      if (revision.sentido) fijarSentido(revision.sentido);
      else actualizarSentido();
    }));
  }

  // Tema sugerido, solo si difiere del elegido.
  const select = document.getElementById('select-tema');
  if (revision.tema && revision.tema.id !== select.value) {
    const etiquetaTema = document.createElement('p');
    etiquetaTema.className = 'revision-etiqueta';
    etiquetaTema.textContent = 'Tema sugerido';
    panel.appendChild(etiquetaTema);

    const tema = document.createElement('p');
    tema.className = 'revision-motivo';
    tema.textContent = revision.tema.etiqueta +
      (revision.tema.casa ? ' (casa ' + revision.tema.casa + ')' : '') +
      (revision.motivoTema ? ' — ' + revision.motivoTema : '');
    panel.appendChild(tema);

    panel.appendChild(crearBotonAplicar('Usar este tema', function () {
      select.value = revision.tema.id;
      actualizarSentido();
    }));
  }

  // Sin reformulación, el sentido del "sí" se corrige solo: queda a la vista.
  if (!revision.reformulada && revision.sentido) fijarSentido(revision.sentido);
}

function fijarSentido(sentido) {
  sentidoElegidoAMano = true;
  document.getElementById('select-sentido').value = sentido;
  actualizarSentido();
}

async function revisarPreguntaDesdeFormulario() {
  const input = document.getElementById('input-pregunta');
  const errorEl = document.getElementById('error-pregunta');
  const boton = document.getElementById('btn-revisar-pregunta');
  const texto = input.value.trim();

  if (!texto) {
    errorEl.textContent = 'Escribe una pregunta antes de revisarla.';
    errorEl.hidden = false;
    return;
  }
  errorEl.hidden = true;
  ocultarPanelRevision();

  boton.disabled = true;
  boton.textContent = 'Consultando…';
  try {
    const revision = await revisarPregunta(texto);
    mostrarPanelRevision(revision);
  } catch (err) {
    console.error('No se pudo revisar la pregunta:', err);
    reportarError(err, 'revision-pregunta', {});
    const panel = document.getElementById('panel-revision');
    panel.hidden = false;
    panel.innerHTML = '';
    const aviso = document.createElement('p');
    aviso.className = 'revision-motivo';
    // La revisión es opcional: si falla, la consulta puede seguir igual.
    aviso.textContent = 'No se pudo revisar la pregunta (' + err.message +
      '). Puedes tirar igual con la pregunta tal como está.';
    panel.appendChild(aviso);
  } finally {
    boton.disabled = false;
    boton.textContent = 'Revisar mi pregunta antes de tirar';
  }
}

function actualizarContadorPregunta() {
  const input = document.getElementById('input-pregunta');
  const contador = document.getElementById('contador-pregunta');
  if (!input || !contador) return;
  contador.textContent = input.value.length + ' / ' + input.maxLength;
}

/* Entra a la pantalla de pregunta limpiando el textarea si la pregunta anterior
   ya se usó en una tirada. Si el usuario solo fue y volvió sin consultar, se
   conserva lo que estaba escribiendo. */
function irAPantallaPregunta() {
  if (estado.preguntaConsumida) {
    estado.pregunta = '';
    estado.preguntaConsumida = false;
    document.getElementById('input-pregunta').value = '';
    actualizarContadorPregunta();
    // La revisión anterior ya no aplica a una pregunta nueva.
    ocultarPanelRevision();
    sentidoElegidoAMano = false;
  }
  actualizarSentido();
  document.getElementById('error-pregunta').hidden = true;
  actualizarCartelHilo();
  mostrarPantalla('pantalla-pregunta');
}

function reiniciarConsulta(mantenerPregunta) {
  if (!mantenerPregunta) {
    estado.pregunta = '';
    estado.preguntaConsumida = false;
    document.getElementById('input-pregunta').value = '';
    actualizarContadorPregunta();
    ocultarPanelRevision();
    // Una consulta nueva de cero sale del hilo. Reintentar la interpretación
    // (mantenerPregunta) no: eso sigue siendo el mismo paso del asunto.
    salirDelHilo();
  }
  turnoDeInterpretacion++; // lo que venga en camino ya no corresponde
  estado.lineas = [];
  estado.escudo = null;
  estado.dictamen = null;
  estado.interpretacion = '';
  estado.idConsultaGuardada = null;
  estado.fecha = null;
  mostrarCargando(false);
  document.getElementById('barra-calculo-relleno').style.width = '0%';
  mostrarPantalla('pantalla-inicio');
}

/* ==========================================================================
   EL CARTEL DEL HILO

   Cuando se sigue un asunto, la pantalla de pregunta y la de resultado dicen
   cuál es. Sin esto no habría forma de saber que la consulta en curso arrastra
   el contexto de las anteriores.
   ========================================================================== */

function salirDelHilo() {
  estado.hilo = null;
  actualizarCartelHilo();
}

function actualizarCartelHilo() {
  ['cartel-hilo-pregunta', 'cartel-hilo-resultado'].forEach(function (id) {
    const cartel = document.getElementById(id);
    if (!cartel) return;

    if (!estado.hilo || !estado.hilo.consultas.length) {
      cartel.hidden = true;
      cartel.innerHTML = '';
      return;
    }

    const pasos = estado.hilo.consultas;
    const raiz = pasos[0];
    const ultima = pasos[pasos.length - 1];

    cartel.innerHTML =
      '<p class="cartel-hilo-titulo">Sigues este asunto</p>' +
      '<p class="cartel-hilo-pregunta"></p>' +
      '<p class="cartel-hilo-meta"></p>';
    cartel.querySelector('.cartel-hilo-pregunta').textContent = '«' + raiz.pregunta + '»';
    cartel.querySelector('.cartel-hilo-meta').textContent =
      pasos.length + (pasos.length === 1 ? ' consulta previa · ' : ' consultas previas · ') +
      'la última el ' + fechaCortaDeIso(ultima.creada_en);

    const salir = document.createElement('button');
    salir.type = 'button';
    salir.className = 'btn-enlace';
    salir.textContent = 'Salir del hilo';
    salir.addEventListener('click', salirDelHilo);
    cartel.appendChild(salir);

    cartel.hidden = false;
  });
}

/* ==========================================================================
   PANTALLA PREVIA

   Un laberinto fijo hay que cruzar antes de entrar. Sin texto ni indicación
   alguna: se toca la celda vecina libre para moverse hasta llegar al final.
   ========================================================================== */

const LAB_COLS = 5;
const LAB_FILAS = 6;
const LAB_SEMILLA = 20260813;
const LAB_CELDA_PX = 48;

function generadorPseudoAleatorio(semilla) {
  let s = semilla >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generarLaberinto(cols, filas, aleatorio) {
  const paredes = [];
  for (let r = 0; r < filas; r++) {
    const fila = [];
    for (let c = 0; c < cols; c++) fila.push({ n: true, s: true, e: true, o: true });
    paredes.push(fila);
  }
  const visitado = paredes.map(function (fila) { return fila.map(function () { return false; }); });

  function vecinos(r, c) {
    const lista = [];
    if (r > 0) lista.push([r - 1, c, 'n', 's']);
    if (r < filas - 1) lista.push([r + 1, c, 's', 'n']);
    if (c > 0) lista.push([r, c - 1, 'o', 'e']);
    if (c < cols - 1) lista.push([r, c + 1, 'e', 'o']);
    return lista;
  }

  const pila = [[0, 0]];
  visitado[0][0] = true;
  while (pila.length) {
    const [r, c] = pila[pila.length - 1];
    const opciones = vecinos(r, c).filter(function (v) { return !visitado[v[0]][v[1]]; });
    if (!opciones.length) { pila.pop(); continue; }
    const [nr, nc, ladoActual, ladoVecino] = opciones[Math.floor(aleatorio() * opciones.length)];
    paredes[r][c][ladoActual] = false;
    paredes[nr][nc][ladoVecino] = false;
    visitado[nr][nc] = true;
    pila.push([nr, nc]);
  }
  return paredes;
}

let laberintoParedes = null;
let laberintoPosicion = { r: 0, c: 0 };
const LABERINTO_META = { r: LAB_FILAS - 1, c: LAB_COLS - 1 };

function renderLaberinto() {
  const cont = document.getElementById('laberinto');
  if (!cont) return;
  cont.innerHTML = '';
  cont.style.gridTemplateColumns = 'repeat(' + LAB_COLS + ', ' + LAB_CELDA_PX + 'px)';

  for (let r = 0; r < LAB_FILAS; r++) {
    for (let c = 0; c < LAB_COLS; c++) {
      const celda = document.createElement('div');
      const paredesCelda = laberintoParedes[r][c];
      let clase = 'celda-laberinto';
      if (paredesCelda.n) clase += ' pared-n';
      if (paredesCelda.s) clase += ' pared-s';
      if (paredesCelda.e) clase += ' pared-e';
      if (paredesCelda.o) clase += ' pared-o';
      if (r === LABERINTO_META.r && c === LABERINTO_META.c) clase += ' meta-laberinto';
      celda.className = clase;
      celda.dataset.r = r;
      celda.dataset.c = c;
      if (r === laberintoPosicion.r && c === laberintoPosicion.c) {
        const token = document.createElement('span');
        token.className = 'token-laberinto';
        celda.appendChild(token);
      }
      cont.appendChild(celda);
    }
  }
}

function moverLaberinto(dr, dc) {
  const r = laberintoPosicion.r;
  const c = laberintoPosicion.c;
  const nr = r + dr;
  const nc = c + dc;
  if (nr < 0 || nr >= LAB_FILAS || nc < 0 || nc >= LAB_COLS) return;

  const paredesCelda = laberintoParedes[r][c];
  if (dr === -1 && paredesCelda.n) return;
  if (dr === 1 && paredesCelda.s) return;
  if (dc === -1 && paredesCelda.o) return;
  if (dc === 1 && paredesCelda.e) return;

  laberintoPosicion = { r: nr, c: nc };
  renderLaberinto();

  if (nr === LABERINTO_META.r && nc === LABERINTO_META.c) {
    mostrarPantalla('pantalla-inicio');
  }
}

function inicializarPortal() {
  laberintoParedes = generarLaberinto(LAB_COLS, LAB_FILAS, generadorPseudoAleatorio(LAB_SEMILLA));
  laberintoPosicion = { r: 0, c: 0 };
  renderLaberinto();

  const cont = document.getElementById('laberinto');
  if (cont) {
    cont.addEventListener('click', function (ev) {
      const celda = ev.target.closest('.celda-laberinto');
      if (!celda) return;
      const dr = Number(celda.dataset.r) - laberintoPosicion.r;
      const dc = Number(celda.dataset.c) - laberintoPosicion.c;
      if (Math.abs(dr) + Math.abs(dc) !== 1) return;
      moverLaberinto(dr, dc);
    });
  }

  document.addEventListener('keydown', function (ev) {
    if (!document.getElementById('pantalla-portal').classList.contains('activa')) return;
    if (ev.key === 'ArrowUp') moverLaberinto(-1, 0);
    else if (ev.key === 'ArrowDown') moverLaberinto(1, 0);
    else if (ev.key === 'ArrowLeft') moverLaberinto(0, -1);
    else if (ev.key === 'ArrowRight') moverLaberinto(0, 1);
  });

  alTocar('lab-arriba', function () { moverLaberinto(-1, 0); });
  alTocar('lab-abajo', function () { moverLaberinto(1, 0); });
  alTocar('lab-izquierda', function () { moverLaberinto(0, -1); });
  alTocar('lab-derecha', function () { moverLaberinto(0, 1); });
}

/* ==========================================================================
   EVENTOS
   ========================================================================== */

/* Engancha un manejador sin que un elemento ausente tumbe el resto del arranque.

   `inicializar()` encadena decenas de addEventListener. Si el service worker
   sirve un index.html viejo junto a un app.js nuevo, un solo getElementById que
   devuelva null tira TypeError y TODOS los listeners siguientes quedan sin
   registrar: botones que están en la pantalla y no responden a nada. */
function alTocar(id, manejador, evento) {
  const el = document.getElementById(id);
  if (!el) {
    console.warn('Falta el elemento', id, '— no se pudo enganchar su manejador.');
    return;
  }
  el.addEventListener(evento || 'click', manejador);
}

function inicializar() {
  inicializarPortal();
  iniciarSentry();
  actualizarUiSentry();
  alTocar('btn-probar-sentry', probarSentry);
  poblarSelectTemas();
  inicializarSesion();

  alTocar('input-pregunta', function () {
    actualizarContadorPregunta();
    actualizarSentido();
  }, 'input');
  alTocar('select-tema', actualizarSentido, 'change');
  alTocar('select-sentido', function () { sentidoElegidoAMano = true; }, 'change');
  alTocar('btn-revisar-pregunta', revisarPreguntaDesdeFormulario);
  actualizarContadorPregunta();

  alTocar('btn-sesion', function () {
    document.getElementById('error-email').hidden = true;
    mostrarErrorSesion('');
    mostrarPantalla('pantalla-sesion');
  });

  alTocar('btn-volver-sesion', function () {
    mostrarPantalla('pantalla-inicio');
  });

  alTocar('btn-entrar', entrarDesdeFormulario);
  alTocar('btn-crear-cuenta', crearCuentaDesdeFormulario);

  // Para ver si el celular autocompletó una contraseña distinta a la esperada
  // (Safari y Chrome guardan credenciales por separado).
  alTocar('btn-ver-password', function () {
    const input = document.getElementById('input-password');
    const verlo = input.type === 'password';
    input.type = verlo ? 'text' : 'password';
    this.textContent = verlo ? 'Ocultar' : 'Ver';
    this.setAttribute('aria-label', verlo ? 'Ocultar contraseña' : 'Mostrar contraseña');
  });

  // Enter en cualquiera de los dos campos entra directo.
  ['input-email', 'input-password'].forEach(function (id) {
    alTocar(id, function (ev) {
      if (ev.key === 'Enter') entrarDesdeFormulario();
    }, 'keydown');
  });

  alTocar('btn-bitacora', abrirBitacora);

  poblarFiltroTemas();
  alTocar('filtro-tema', function () {
    filtroTemaBitacora = this.value;
    renderizarBitacora();
  }, 'change');
  alTocar('orden-bitacora', function () {
    ordenBitacora = this.value;
    renderizarBitacora();
  }, 'change');

  alTocar('btn-volver-bitacora', function () {
    mostrarPantalla('pantalla-inicio');
  });

  alTocar('btn-exportar-md', exportarBitacoraMarkdown);
  alTocar('btn-exportar-json', exportarBitacoraJson);

  alTocar('btn-cerrar-sesion', async function () {
    await cerrarSesion();
    mostrarPantalla('pantalla-inicio');
  });

  alTocar('btn-comenzar', async function () {
    // Empezar de cero desde el inicio nunca continúa un asunto.
    salirDelHilo();
    // Con cuenta no hace falta clave: la lectura pasa por el servidor. Si la
    // sesión todavía se está recuperando, se espera un momento.
    if (!usuarioActual && !getApiKey()) {
      await Promise.race([sesionLista, new Promise(function (r) { setTimeout(r, 2500); })]);
    }
    if (!usuarioActual && !getApiKey()) {
      abrirPantallaClave('pantalla-pregunta');
      return;
    }
    irAPantallaPregunta();
  });

  alTocar('btn-config-api-key', function () {
    abrirPantallaClave('pantalla-inicio');
  });

  alTocar('btn-guardar-api-key', guardarApiKeyDesdeFormulario);

  alTocar('btn-cancelar-api-key', salirDePantallaClave);

  alTocar('btn-borrar-api-key', function () {
    borrarApiKey();
    mostrarPantalla('pantalla-inicio');
  });

  alTocar('btn-atras-pregunta', function () {
    mostrarPantalla('pantalla-inicio');
  });

  alTocar('btn-a-generacion', function () {
    const texto = document.getElementById('input-pregunta').value.trim();
    const errorEl = document.getElementById('error-pregunta');
    const temaId = document.getElementById('select-tema').value;
    if (!texto || !temaId) {
      errorEl.textContent = !texto
        ? 'Escribe una pregunta antes de continuar.'
        : 'Elige el tema: define qué casa responde tu pregunta.';
      errorEl.hidden = false;
      return;
    }
    errorEl.hidden = true;
    estado.pregunta = texto;
    estado.preguntaConsumida = true;
    estado.tema = TEMAS.find(function (t) { return t.id === temaId; }) || TEMAS[TEMAS.length - 1];
    estado.sentido = document.getElementById('select-sentido').value || 'concretar';
    mostrarPantalla('pantalla-generacion');
    iniciarGeneracion();
  });

  alTocar('btn-reintentar', solicitarInterpretacion);
  alTocar('btn-nueva-interpretacion', solicitarInterpretacion);
  alTocar('btn-copiar-md', copiarLectura);
  alTocar('btn-guardar-bitacora', alternarGuardadoDeConsulta);
  alTocar('btn-nueva-consulta', function () { reiniciarConsulta(false); });
}

/* Service worker: hace que la app abra sin conexión y se pueda instalar en la
   pantalla de inicio. Si falla, la app funciona igual. */
function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('sw.js').catch(function (err) {
    console.warn('No se pudo registrar el service worker:', err);
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', inicializar);
  window.addEventListener('load', registrarServiceWorker);

  // Los navegadores móviles restauran el valor del textarea al volver desde el
  // bfcache o al restaurar la sesión, aunque el estado JS se haya reiniciado.
  // Si no hay una consulta en curso, se limpia para no arrastrar la pregunta anterior.
  window.addEventListener('pageshow', function () {
    const input = document.getElementById('input-pregunta');
    if (input && !estado.pregunta) {
      input.value = '';
      actualizarContadorPregunta();
    }
  });
}

/* Para los tests en Node. No afecta al navegador. */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    limpiarDatosSensibles: limpiarDatosSensibles,
    limpiarEventoSentry: limpiarEventoSentry,
  };
}
