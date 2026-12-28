'use strict';

/* ==========================================================================
   MOTOR GEOMÁNTICO

   Todo lo que decide el veredicto vive aquí, en funciones puras: sin pantalla,
   sin red y sin modelo de lenguaje. La misma tirada da siempre el mismo
   dictamen, y cada paso se puede probar y auditar.

   Las reglas y las tablas vienen de fuentes concretas, explicadas con sus
   desacuerdos en docs/METODO.md:
     [A]  H. C. Agrippa, "Of Geomancy" (trad. R. Turner, 1655): qué dice cada
          figura en cada una de las doce casas.
     [G]  J. M. Greer, "Medieval Methods of Geomancy", partes 1 y 2: modos de
          perfección, aspectos, Juez con Testigos, Reconciliador, objeto perdido.
     [W]  "Geomantic figures" (Wikipedia, que resume a Greer 2009): excepciones
          por tema (Amissio en el amor, Via en los viajes, etc.).
     [DA] S. Block, "The Digital Ambler": perfección y calidad son dos
          preguntas distintas; los aspectos matizan, no concretan.
   ========================================================================== */

/* --------------------------------------------------------------------------
   FIGURAS

   Cuatro filas [cabeza, cuello, cuerpo, pies]: 1 = un punto (impar, activa),
   2 = dos puntos (par, pasiva). scripts/verify-figures.js comprueba la tabla.

   `estable` separa las figuras que retienen (entrantes) de las que sueltan
   (salientes). Lista corregida por el propio Greer en [G], parte 2.
   -------------------------------------------------------------------------- */

const FIGURAS = [
  {
    id: 'via', nombre: 'Via', traduccion: 'El Camino', puntos: [1, 1, 1, 1], estable: false,
    significado: 'Cambio y tránsito. Lo que hay se mueve: da vuelta tanto lo bueno como lo malo.',
  },
  {
    id: 'populus', nombre: 'Populus', traduccion: 'El Pueblo', puntos: [2, 2, 2, 2], estable: true,
    significado: 'Una masa pasiva que refleja lo que la rodea. No decide por sí sola: es buena con lo bueno y mala con lo malo.',
  },
  {
    id: 'fortuna-major', nombre: 'Fortuna Major', traduccion: 'La Fortuna Mayor', puntos: [2, 2, 1, 1], estable: true,
    significado: 'Éxito sólido, con fuerza propia. Puede costar al principio, pero se sostiene.',
  },
  {
    id: 'fortuna-minor', nombre: 'Fortuna Minor', traduccion: 'La Fortuna Menor', puntos: [1, 1, 2, 2], estable: false,
    significado: 'Éxito rápido que depende de ayuda externa y dura poco. Sirve para cerrar algo o resolver lo urgente.',
  },
  {
    id: 'acquisitio', nombre: 'Acquisitio', traduccion: 'La Ganancia', puntos: [2, 1, 2, 1], estable: true,
    significado: 'Obtener y acumular. Favorable salvo cuando lo que se busca es soltar o perder algo.',
  },
  {
    id: 'amissio', nombre: 'Amissio', traduccion: 'La Pérdida', puntos: [1, 2, 1, 2], estable: false,
    significado: 'Lo que se tiene se va de las manos. Mala para retener; buena para dar, entregarse o soltar una carga.',
  },
  {
    id: 'albus', nombre: 'Albus', traduccion: 'El Blanco', puntos: [2, 2, 1, 2], estable: true,
    significado: 'Calma, claridad y prudencia. Buena, pero débil: ayuda a pensar más que a empujar.',
  },
  {
    id: 'rubeus', nombre: 'Rubeus', traduccion: 'El Rojo', puntos: [2, 1, 2, 2], estable: false,
    significado: 'Pasión, arrebato y engaño. Aconseja frenar antes de actuar en caliente.',
  },
  {
    id: 'puella', nombre: 'Puella', traduccion: 'La Niña', puntos: [1, 2, 1, 1], estable: true,
    significado: 'Armonía, gusto y buen trato. Favorable, aunque cambiante y algo superficial.',
  },
  {
    id: 'puer', nombre: 'Puer', traduccion: 'El Niño', puntos: [1, 1, 2, 1], estable: false,
    significado: 'Empuje, osadía y pelea. Buena para el amor y la confrontación; en lo demás, precipita.',
  },
  {
    id: 'coniunctio', nombre: 'Coniunctio', traduccion: 'La Unión', puntos: [2, 1, 1, 2], estable: false,
    significado: 'Encuentro de dos fuerzas, para bien o para mal según lo que se une. Ayuda a juntar y a recuperar.',
  },
  {
    id: 'carcer', nombre: 'Carcer', traduccion: 'La Cárcel', puntos: [1, 2, 2, 1], estable: true,
    significado: 'Límite, demora y encierro. Traba lo que quiere avanzar y conserva lo que debe quedarse quieto.',
  },
  {
    id: 'tristitia', nombre: 'Tristitia', traduccion: 'La Tristeza', puntos: [2, 2, 2, 1], estable: true,
    significado: 'Peso, pena y lentitud. Mala en casi todo, salvo en lo que se construye o se asienta en la tierra.',
  },
  {
    id: 'laetitia', nombre: 'Laetitia', traduccion: 'La Alegría', puntos: [1, 2, 2, 2], estable: false,
    significado: 'Alegría, alivio y salud. Algo se levanta; favorable en casi todo.',
  },
  {
    id: 'caput-draconis', nombre: 'Caput Draconis', traduccion: 'Cabeza del Dragón', puntos: [2, 1, 1, 1], estable: true,
    significado: 'Comienzo propicio. Abre una puerta y favorece lo que recién parte.',
  },
  {
    id: 'cauda-draconis', nombre: 'Cauda Draconis', traduccion: 'Cola del Dragón', puntos: [1, 1, 1, 2], estable: false,
    significado: 'Final y salida. Mala para empezar o sostener; buena solo para terminar algo.',
  },
];

const FIGURAS_POR_PATRON = {};
const FIGURAS_POR_NOMBRE = {};
FIGURAS.forEach(function (f) {
  FIGURAS_POR_PATRON[f.puntos.join('')] = f;
  FIGURAS_POR_NOMBRE[f.nombre] = f;
});

function figuraPorPuntos(puntos) {
  const clave = puntos.join('');
  const figura = FIGURAS_POR_PATRON[clave];
  if (!figura) throw new Error('Patrón de figura desconocido: ' + clave);
  return figura;
}

/* --------------------------------------------------------------------------
   CASAS Y TEMAS
   -------------------------------------------------------------------------- */

const CASAS = [
  { numero: 1, nombre: 'El consultante', significado: 'El consultante, su cuerpo y su estado actual.' },
  { numero: 2, nombre: 'Dinero', significado: 'Dinero, posesiones, ganancias y pérdidas.' },
  { numero: 3, nombre: 'Hermanos y viajes cortos', significado: 'Hermanos, vecinos, comunicaciones, viajes cortos.' },
  { numero: 4, nombre: 'Hogar', significado: 'Hogar, padres, propiedades, lo escondido, final del asunto.' },
  { numero: 5, nombre: 'Hijos y placer', significado: 'Hijos, placer, creatividad, noticias.' },
  { numero: 6, nombre: 'Salud y trabajo diario', significado: 'Enfermedad, trabajo cotidiano, subordinados, mascotas.' },
  { numero: 7, nombre: 'Pareja y socios', significado: 'Pareja, socios, contratos, adversarios declarados.' },
  { numero: 8, nombre: 'Dinero ajeno y herencias', significado: 'Muerte, herencias, deudas, dinero ajeno.' },
  { numero: 9, nombre: 'Viajes largos y estudios', significado: 'Viajes largos, estudios superiores, espiritualidad.' },
  { numero: 10, nombre: 'Carrera', significado: 'Carrera, cargos, reputación, autoridad.' },
  { numero: 11, nombre: 'Amistades', significado: 'Amistades, redes, ayudas, lo que se desea.' },
  { numero: 12, nombre: 'Lo oculto', significado: 'Enemigos ocultos, encierro, temores, lo escondido.' },
];

/* Los `id` se guardan en la bitácora: se pueden agregar temas y cambiar
   etiquetas, pero nunca renombrar ni borrar un id que ya exista. */
const TEMAS = [
  { id: 'trabajo', etiqueta: 'Trabajo / carrera', casa: 10 },
  { id: 'dinero', etiqueta: 'Dinero', casa: 2 },
  { id: 'objeto', etiqueta: 'Objeto perdido', casa: 4 },
  { id: 'pareja', etiqueta: 'Pareja / socio', casa: 7 },
  { id: 'pleito', etiqueta: 'Pleito / contrato', casa: 7 },
  { id: 'salud', etiqueta: 'Salud', casa: 6 },
  { id: 'estudios', etiqueta: 'Estudios / exámenes', casa: 9 },
  { id: 'viaje', etiqueta: 'Viaje largo', casa: 9 },
  { id: 'hermanos', etiqueta: 'Hermanos / viaje corto / trámite', casa: 3 },
  { id: 'hogar', etiqueta: 'Hogar / familia / propiedad', casa: 4 },
  { id: 'hijos', etiqueta: 'Hijos / proyecto creativo', casa: 5 },
  { id: 'herencia', etiqueta: 'Herencia / deuda / dinero ajeno', casa: 8 },
  { id: 'amistad', etiqueta: 'Amistades / redes / apoyos', casa: 11 },
  { id: 'oculto', etiqueta: 'Asunto oculto', casa: 12 },
  { id: 'general', etiqueta: 'General (solo el Juez)', casa: null },
];

/* --------------------------------------------------------------------------
   CALIDAD DE CADA FIGURA

   Dos tablas independientes. La figura de la casa del tema se juzga con
   ambas, y solo inclina el veredicto cuando las dos fuentes coinciden: así un
   desacuerdo entre autores no se convierte en un "sí" o un "no" inventado.
   -------------------------------------------------------------------------- */

/* Calidad general y excepciones por tema, según [G] y [W].
   1 = favorable, 0 = neutra, -1 = desfavorable. */
const CALIDAD_GENERAL = {
  'Via': { base: -1, temas: { viaje: 1, hermanos: 1 } },
  'Populus': { base: 0, temas: {} },
  'Fortuna Major': { base: 1, temas: {} },
  'Fortuna Minor': { base: 1, temas: {} },
  'Acquisitio': { base: 1, temas: {} },
  'Amissio': { base: -1, temas: { pareja: 1 } },
  'Albus': { base: 1, temas: {} },
  'Rubeus': { base: -1, temas: { pleito: 1 } },
  'Puella': { base: 1, temas: {} },
  'Puer': { base: -1, temas: { pareja: 1, pleito: 1 } },
  'Coniunctio': { base: 0, temas: { pareja: 1 } },
  'Carcer': { base: -1, temas: { hogar: 1 } },
  'Tristitia': { base: -1, temas: { hogar: 1 } },
  'Laetitia': { base: 1, temas: {} },
  'Caput Draconis': { base: 1, temas: {} },
  'Cauda Draconis': { base: -1, temas: {} },
};

/* Lo que dice [A] de cada figura en la casa de cada tema: valor y frase. Las
   casas 6, 7 y 9 cubren asuntos distintos en el texto, así que se separan por
   tema (salud, pareja y pleito, viaje y estudios). La frase resume a Agrippa
   en palabras de hoy; los augurios de muerte se dejaron fuera a propósito. */
const EN_LA_CASA = {
  trabajo: {
    'Via': [1, 'cargos y autoridades favorables, sin conflicto'],
    'Populus': [-1, 'puestos inestables y decisiones lentas de quien manda'],
    'Fortuna Major': [1, 'honores, autoridades justas y victoria'],
    'Fortuna Minor': [0, 'cargos que se ganan peleando y no quedan firmes'],
    'Acquisitio': [1, 'puestos provechosos y una autoridad favorable, aunque hay que mantenerla contenta'],
    'Amissio': [-1, 'cargos que perjudican y autoridades adversas'],
    'Albus': [-1, 'puestos menores y autoridades poco leales'],
    'Rubeus': [-1, 'autoridades duras o corruptas'],
    'Puella': [1, 'autoridades amables y puestos que llegan por buenas relaciones'],
    'Puer': [0, 'puestos ganados con lucha, bajo autoridades duras'],
    'Coniunctio': [1, 'autoridades justas y generosas'],
    'Carcer': [-1, 'autoridades injustas'],
    'Tristitia': [0, 'autoridad severa pero justa y lenta; un cargo alto que no dura'],
    'Laetitia': [1, 'cargos honestos y buena fama, con jueces exigentes'],
    'Caput Draconis': [1, 'grandes cargos y puestos provechosos'],
    'Cauda Draconis': [-1, 'cargos menores y sin provecho'],
  },
  dinero: {
    'Via': [1, 'la riqueza aumenta y se recupera lo perdido'],
    'Populus': [-1, 'poco dinero y ganado con esfuerzo'],
    'Fortuna Major': [1, 'riqueza, ganancia y recuperación de lo perdido'],
    'Fortuna Minor': [-1, 'el dinero se va en gastos'],
    'Acquisitio': [1, 'grandes ganancias'],
    'Amissio': [-1, 'consume lo que hay'],
    'Albus': [1, 'ganancia por vías menores'],
    'Rubeus': [-1, 'pobreza y ganancias mal habidas'],
    'Puella': [0, 'ni aumenta ni quita'],
    'Puer': [0, 'ganancia a la fuerza, no tranquila'],
    'Coniunctio': [0, 'no trae riqueza nueva, pero libra de la escasez'],
    'Carcer': [-1, 'escasez dura'],
    'Tristitia': [0, 'hay dinero, pero se guarda y no se disfruta'],
    'Laetitia': [1, 'ganancias, con gastos grandes y altibajos'],
    'Caput Draconis': [1, 'la riqueza aumenta'],
    'Cauda Draconis': [-1, 'la riqueza disminuye'],
  },
  pareja: {
    'Via': [1, 'un vínculo grato y duradero'],
    'Populus': [-1, 'mucho atractivo y afectos poco sinceros'],
    'Fortuna Major': [1, 'una buena pareja'],
    'Fortuna Minor': [0, 'buena persona, vínculo inestable'],
    'Acquisitio': [1, 'una unión provechosa, con alguien maduro'],
    'Amissio': [-1, 'conflicto y desgaste en la unión'],
    'Albus': [0, 'atractivo, con poco fruto'],
    'Rubeus': [-1, 'peleas y engaño'],
    'Puella': [1, 'una pareja agradable y pacífica'],
    'Puer': [0, 'alguien leal y de carácter fuerte'],
    'Coniunctio': [1, 'una pareja despierta y bien dispuesta'],
    'Carcer': [-1, 'rechazo dentro del vínculo'],
    'Tristitia': [-1, 'el vínculo se apaga'],
    'Laetitia': [1, 'una pareja alegre'],
    'Caput Draconis': [0, 'muchos vínculos, más que uno firme'],
    'Cauda Draconis': [0, 'pocos vínculos o ninguno'],
  },
  pleito: {
    'Via': [1, 'se resuelve rápido y de buena manera'],
    'Populus': [1, 'rivales débiles que se retiran'],
    'Fortuna Major': [1, 'victoria, aunque el rival es fuerte'],
    'Fortuna Minor': [1, 'una disputa larga que termina en victoria'],
    'Acquisitio': [0, 'pleitos largos y grandes'],
    'Amissio': [0, 'la disputa termina, con desgaste'],
    'Albus': [0, 'pocos pleitos, pero muy largos'],
    'Rubeus': [-1, 'un rival que usa trucos legales'],
    'Puella': [1, 'roces menores que se arreglan fácil'],
    'Puer': [-1, 'un rival difícil de contener'],
    'Coniunctio': [-1, 'un rival sutil y un pleito difícil'],
    'Carcer': [-1, 'la disputa termina mal'],
    'Tristitia': [-1, 'el pleito perjudica al consultante'],
    'Laetitia': [1, 'la disputa se supera y termina en paz'],
    'Caput Draconis': [-1, 'atrae rivales y pleitos'],
    'Cauda Draconis': [1, 'menos rivales y menos pleitos'],
  },
  hogar: {
    'Via': [1, 'un patrimonio que crece'],
    'Populus': [-1, 'pérdida de propiedad'],
    'Fortuna Major': [1, 'propiedades que se agrandan y familia respetada'],
    'Fortuna Minor': [-1, 'un patrimonio dañado por los gastos'],
    'Acquisitio': [1, 'un patrimonio rico'],
    'Amissio': [-1, 'ruina del patrimonio'],
    'Albus': [-1, 'poca o ninguna herencia'],
    'Rubeus': [-1, 'el patrimonio se destruye'],
    'Puella': [0, 'patrimonio pequeño en tierra fértil'],
    'Puer': [0, 'patrimonio dudoso, ganado a la fuerza'],
    'Coniunctio': [0, 'patrimonio modesto y gente honesta'],
    'Carcer': [-1, 'sin posesiones ni herencia'],
    'Tristitia': [-1, 'la propiedad se consume'],
    'Laetitia': [1, 'un patrimonio feliz y una familia honrada'],
    'Caput Draconis': [1, 'herencia y familia prósperas'],
    'Cauda Draconis': [-1, 'poca herencia'],
  },
  hermanos: {
    'Via': [1, 'viajes frecuentes y provechosos'],
    'Populus': [-1, 'traslados pesados y compañía que engaña'],
    'Fortuna Major': [1, 'viajes provechosos y gente leal'],
    'Fortuna Minor': [-1, 'discordia entre hermanos'],
    'Acquisitio': [1, 'cercanos prósperos y viajes con ganancia'],
    'Amissio': [-1, 'distancia con los cercanos y engaños'],
    'Albus': [-1, 'trayectos pesados y gente que engaña'],
    'Rubeus': [-1, 'rencor y traición'],
    'Puella': [1, 'amistad duradera y viajes gratos'],
    'Puer': [0, 'trayectos con riesgo y compañía confiable'],
    'Coniunctio': [0, 'viajes con altos y bajos, de buena fe'],
    'Carcer': [-1, 'discordia y malos viajes'],
    'Tristitia': [-1, 'trayectos infelices'],
    'Laetitia': [1, 'trato amable y viajes gratos'],
    'Caput Draconis': [1, 'cercanía, viajes y buen crédito'],
    'Cauda Draconis': [-1, 'distancia con los cercanos y poco crédito'],
  },
  hijos: {
    'Via': [1, 'fruto y honores'],
    'Populus': [-1, 'noticias falsas y poco fruto'],
    'Fortuna Major': [1, 'hijos u obras que llegan lejos'],
    'Fortuna Minor': [0, 'poco fruto y honores modestos'],
    'Acquisitio': [1, 'mucho fruto y noticias ciertas'],
    'Amissio': [-1, 'poco fruto y rumores falsos'],
    'Albus': [-1, 'poco fruto y rumores falsos'],
    'Rubeus': [-1, 'frutos que traen vergüenza'],
    'Puella': [0, 'fruto discreto'],
    'Puer': [1, 'buenos frutos, que ganan honores'],
    'Coniunctio': [1, 'frutos ingeniosos y noticias ciertas'],
    'Carcer': [-1, 'sin honores y con rumores falsos'],
    'Tristitia': [-1, 'poco fruto y sin reconocimiento'],
    'Laetitia': [1, 'hijos u obras que dan alegría'],
    'Caput Draconis': [1, 'mucho fruto y buena fama'],
    'Cauda Draconis': [-1, 'poco fruto y sin fama'],
  },
  // En la salud, 1 quiere decir que el malestar cede.
  salud: {
    'Via': [1, 'protección y recuperación rápida'],
    'Populus': [-1, 'un malestar que se alarga'],
    'Fortuna Major': [1, 'recuperación y buena atención'],
    'Fortuna Minor': [0, 'algo serio, pero con cura'],
    'Acquisitio': [-1, 'el malestar crece o se alarga'],
    'Amissio': [1, 'el malestar se va'],
    'Albus': [-1, 'un malestar tedioso'],
    'Rubeus': [-1, 'un cuadro intenso'],
    'Puella': [1, 'cuerpo débil que se repone pronto'],
    'Puer': [1, 'algo agudo que se cura con facilidad'],
    'Coniunctio': [-1, 'un malestar largo, con buena atención'],
    'Carcer': [-1, 'un malestar largo'],
    'Tristitia': [-1, 'un cuadro pesado'],
    'Laetitia': [1, 'recuperación'],
    'Caput Draconis': [-1, 'el malestar aumenta'],
    'Cauda Draconis': [1, 'el malestar disminuye'],
  },
  herencia: {
    'Via': [1, 'legados grandes'],
    'Populus': [-1, 'no llega nada'],
    'Fortuna Major': [1, 'recuperación y buen aporte'],
    'Fortuna Minor': [0, 'un legado que cuesta y dura poco'],
    'Acquisitio': [1, 'legados muy provechosos'],
    'Amissio': [-1, 'sin legados ni aportes'],
    'Albus': [-1, 'poco y muy disputado'],
    'Rubeus': [-1, 'no llega nada'],
    'Puella': [0, 'poco, pero alcanza'],
    'Puer': [-1, 'sin legado'],
    'Coniunctio': [0, 'un monto modesto'],
    'Carcer': [-1, 'sin legados ni aportes'],
    'Tristitia': [1, 'el legado se recibe'],
    'Laetitia': [1, 'legados y bienes'],
    'Caput Draconis': [1, 'los legados aumentan'],
    'Cauda Draconis': [-1, 'los legados se reducen'],
  },
  viaje: {
    'Via': [1, 'viajes provechosos, sobre todo por mar'],
    'Populus': [0, 'sin señal clara sobre el viaje'],
    'Fortuna Major': [1, 'un viaje próspero'],
    'Fortuna Minor': [-1, 'viaje riesgoso y regreso lento'],
    'Acquisitio': [1, 'un viaje largo y provechoso, con regreso pronto'],
    'Amissio': [-1, 'el viaje trae pérdida'],
    'Albus': [-1, 'un viaje con poco provecho'],
    'Rubeus': [-1, 'percances en el camino'],
    'Puella': [0, 'pocos viajes'],
    'Puer': [0, 'un viaje con riesgo que termina bien'],
    'Coniunctio': [0, 'pocos viajes, pero largos'],
    'Carcer': [-1, 'tropiezos y demora en volver'],
    'Tristitia': [-1, 'un viaje con mala suerte'],
    'Laetitia': [0, 'pocos viajes'],
    'Caput Draconis': [1, 'muchos viajes y regreso pronto'],
    'Cauda Draconis': [-1, 'pocos viajes y regreso lento'],
  },
  estudios: {
    'Via': [1, 'aprendizaje y buena fe'],
    'Populus': [-1, 'poco aprendizaje'],
    'Fortuna Major': [1, 'conocimiento verdadero y constancia'],
    'Fortuna Minor': [0, 'un aprendizaje incompleto'],
    'Acquisitio': [1, 'conocimiento verdadero y provecho entre gente de estudio'],
    'Amissio': [-1, 'falta de base y de constancia'],
    'Albus': [-1, 'conocimientos poco firmes'],
    'Rubeus': [-1, 'conocimientos falsos'],
    'Puella': [0, 'un aprendizaje modesto, mejor en lo artístico'],
    'Puer': [1, 'conocimiento práctico'],
    'Coniunctio': [1, 'ayuda al aprendizaje'],
    'Carcer': [-1, 'poco aprendizaje'],
    'Tristitia': [1, 'estudio serio'],
    'Laetitia': [1, 'comprensión rápida'],
    'Caput Draconis': [1, 'avance en los estudios'],
    'Cauda Draconis': [-1, 'poco estudio'],
  },
  amistad: {
    'Via': [1, 'amigos leales, incluso lejos'],
    'Populus': [-1, 'pocos amigos y muchos aduladores'],
    'Fortuna Major': [1, 'amigos verdaderos y útiles'],
    'Fortuna Minor': [0, 'muchos amigos y favores cortos'],
    'Acquisitio': [1, 'amigos que traen provecho'],
    'Amissio': [-1, 'pocos amigos, fáciles de perder'],
    'Albus': [-1, 'afectos inestables'],
    'Rubeus': [-1, 'mala compañía'],
    'Puella': [1, 'muchos amigos'],
    'Puer': [0, 'amigos influyentes y favor dudoso'],
    'Coniunctio': [1, 'muchos amigos y favor de gente con poder'],
    'Carcer': [-1, 'falta de apoyo'],
    'Tristitia': [-1, 'pocos amigos'],
    'Laetitia': [1, 'más amigos y más favor'],
    'Caput Draconis': [1, 'aprecio general'],
    'Cauda Draconis': [-1, 'pocos amigos y poco confiables'],
  },
  // En lo oculto, 1 quiere decir que lo escondido hace poco daño.
  oculto: {
    'Via': [1, 'muchos rivales y poco peligro'],
    'Populus': [0, 'rivales débiles, pero cuesta salir del asunto'],
    'Fortuna Major': [0, 'rivales poderosos a los que se puede resistir'],
    'Fortuna Minor': [0, 'rivales astutos; el encierro termina'],
    'Acquisitio': [-1, 'rivales poderosos'],
    'Amissio': [1, 'los rivales se deshacen'],
    'Albus': [0, 'rivales débiles y varias molestias'],
    'Rubeus': [-1, 'traición'],
    'Puella': [1, 'pocos rivales y ayuda de amistades'],
    'Puer': [0, 'rivales duros, pero el peligro se evita'],
    'Coniunctio': [0, 'rivales astutos, pero el peligro se evita'],
    'Carcer': [-1, 'levanta rivales y encierra'],
    'Tristitia': [0, 'sin rivales, pero con tropiezos'],
    'Laetitia': [1, 'victoria sobre los rivales'],
    'Caput Draconis': [-1, 'muchos rivales'],
    'Cauda Draconis': [1, 'menos rivales'],
  },
};

/* Para la salud, "buena suerte en general" no equivale a sanar. Greer solo se
   pronuncia sobre dos figuras; en el resto manda Agrippa. */
const SALUD_SEGUN_GREER = { 'Laetitia': 1, 'Tristitia': -1 };

/* Calidad general de una figura para un tema. Es la que se usa para el Juez,
   los Testigos y las casas que no son la del tema. */
function calidadGeneral(nombre, temaId) {
  const c = CALIDAD_GENERAL[nombre];
  return temaId && c.temas[temaId] !== undefined ? c.temas[temaId] : c.base;
}

/* Calidad de la figura que ocupa la casa del tema, contrastando dos fuentes.
     firme    — las dos coinciden (o solo una trata el tema, como pasa en la
                salud): es lo único que inclina el veredicto.
     leve     — una se pronuncia y la otra es neutra: se menciona como matiz.
     dividida — se contradicen: queda neutra y se dice por qué.
   Devuelve { valor, peso, frase }. */
function calidadEnCasaDelTema(nombre, temaId) {
  const tabla = EN_LA_CASA[temaId];
  if (!tabla) return { valor: calidadGeneral(nombre, temaId), peso: 'general', frase: '' };
  const agrippa = tabla[nombre][0];
  const frase = tabla[nombre][1];

  const greer = temaId === 'salud' ? SALUD_SEGUN_GREER[nombre] : calidadGeneral(nombre, temaId);
  if (greer === undefined) return { valor: agrippa, peso: 'firme', frase: frase, fuenteUnica: true };
  if (greer === agrippa) return { valor: agrippa, peso: 'firme', frase: frase };
  if (agrippa === 0 || greer === 0) return { valor: agrippa || greer, peso: 'leve', frase: frase };
  return { valor: 0, peso: 'dividida', frase: frase, general: greer };
}

const NOMBRE_DE_CALIDAD = { '1': 'favorable', '0': 'neutra', '-1': 'desfavorable' };

function nombreDeCalidad(valor) {
  return NOMBRE_DE_CALIDAD[String(Math.sign(valor))];
}

/* --------------------------------------------------------------------------
   EL ESCUDO
   -------------------------------------------------------------------------- */

function sumaFila(a, b) {
  return a % 2 === b % 2 ? 2 : 1;
}

function sumaFiguras(figA, figB) {
  return figA.map(function (v, i) { return sumaFila(v, figB[i]); });
}

function transponerHijas(madres) {
  return [0, 1, 2, 3].map(function (fila) {
    return madres.map(function (m) { return m[fila]; });
  });
}

function calcularEscudo(madres) {
  const hijas = transponerHijas(madres);
  const sobrinas = [
    sumaFiguras(madres[0], madres[1]),
    sumaFiguras(madres[2], madres[3]),
    sumaFiguras(hijas[0], hijas[1]),
    sumaFiguras(hijas[2], hijas[3]),
  ];
  const testigoDerecho = sumaFiguras(sobrinas[0], sobrinas[1]);
  const testigoIzquierdo = sumaFiguras(sobrinas[2], sobrinas[3]);
  const juez = sumaFiguras(testigoDerecho, testigoIzquierdo);

  // El Juez siempre suma puntos pares. Si no, hay un error de aritmética y la
  // tirada se corta: seguir sería leer una carta que no existe.
  const totalPuntosJuez = juez.reduce(function (a, b) { return a + b; }, 0);
  if (totalPuntosJuez % 2 !== 0) {
    throw new Error('Verificación de escudo fallida: el Juez suma ' + totalPuntosJuez + ' puntos, un total impar.');
  }

  return {
    madres: madres,
    hijas: hijas,
    sobrinas: sobrinas,
    testigoDerecho: testigoDerecho,
    testigoIzquierdo: testigoIzquierdo,
    juez: juez,
    reconciliador: sumaFiguras(juez, madres[0]),
    casas: madres.concat(hijas, sobrinas),
  };
}

/* Recalcula el escudo desde las Madres y lo compara con el que se entrega.
   Sirve para filas de la bitácora, que vienen de la base y podrían estar
   dañadas. Devuelve la lista de diferencias, vacía si todo cuadra. */
function verificarEscudo(escudo) {
  let esperado;
  try {
    esperado = calcularEscudo(escudo.madres);
  } catch (err) {
    return ['No se pudo recalcular el escudo: ' + err.message];
  }
  const problemas = [];
  const comparar = function (etiqueta, real, calculada) {
    if (!real) problemas.push(etiqueta + ': falta en los datos.');
    else if (real.join('') !== calculada.join('')) {
      problemas.push(etiqueta + ': guardado ' + real.join('') + ', pero corresponde ' +
        calculada.join('') + ' (' + figuraPorPuntos(calculada).nombre + ').');
    }
  };
  const compararLista = function (etiqueta, reales, calculadas) {
    calculadas.forEach(function (f, i) { comparar(etiqueta + ' ' + (i + 1), (reales || [])[i], f); });
  };
  compararLista('Hija', escudo.hijas, esperado.hijas);
  compararLista('Sobrina', escudo.sobrinas, esperado.sobrinas);
  comparar('Testigo Derecho', escudo.testigoDerecho, esperado.testigoDerecho);
  comparar('Testigo Izquierdo', escudo.testigoIzquierdo, esperado.testigoIzquierdo);
  comparar('Juez', escudo.juez, esperado.juez);
  comparar('Reconciliador', escudo.reconciliador, esperado.reconciliador);
  if (escudo.casas) compararLista('Casa', escudo.casas, esperado.casas);
  return problemas;
}

/* Los nombres de las figuras presentes en un escudo, sin repetir. Las 12 casas
   ya contienen a Madres, Hijas y Sobrinas. */
function figurasPresentes(escudo) {
  const todas = escudo.madres.concat(escudo.hijas, escudo.sobrinas,
    [escudo.testigoDerecho, escudo.testigoIzquierdo, escudo.juez, escudo.reconciliador]);
  return Array.from(new Set(todas.map(function (p) { return figuraPorPuntos(p).nombre; })));
}

/* --------------------------------------------------------------------------
   PERFECCIÓN: ¿se encuentran el consultante y el asunto?

   El consultante es la figura de la casa 1; el asunto, la de la casa del
   tema (Q). Una figura "pasa" cuando aparece además en otra casa.
   -------------------------------------------------------------------------- */

/* Las dos casas vecinas, con vuelta: la 12 es vecina de la 1. */
function casasAdyacentes(casa) {
  return [casa === 1 ? 12 : casa - 1, casa === 12 ? 1 : casa + 1];
}

/* Las casas a las que pasa una figura, sin contar la 1 ni la Q. */
function casasALasQuePasa(casas, nombre, casaTema) {
  const salida = [];
  casas.forEach(function (puntos, i) {
    const n = i + 1;
    if (n !== 1 && n !== casaTema && figuraPorPuntos(puntos).nombre === nombre) salida.push(n);
  });
  return salida;
}

/* Todos los modos de perfección que se cumplen, del más fuerte al más débil:
     ocupación  — la misma figura en la 1 y en la Q;
     conjunción — un significador pasa a una vecina de la casa del otro;
                  `mueve` dice cuál: es quien pone el esfuerzo;
     mutación   — los dos pasan a casas vecinas entre sí en otro lugar;
     traslación — una tercera figura aparece junto a la 1 y junto a la Q.
   Con la lista vacía no hay perfección. */
function modosDePerfeccion(casas, casaTema) {
  if (!casaTema || casaTema === 1) return [];
  const fig = function (n) { return figuraPorPuntos(casas[n - 1]).nombre; };
  const libre = function (n) { return n !== 1 && n !== casaTema; };
  const consultante = fig(1);
  const asunto = fig(casaTema);

  if (consultante === asunto) return [{ modo: 'ocupacion', figura: consultante, casas: [1, casaTema] }];

  const modos = [];
  const vecinasDeQ = casasAdyacentes(casaTema).filter(libre).sort(function (a, b) { return a - b; });
  const vecinasDe1 = casasAdyacentes(1).filter(libre).sort(function (a, b) { return a - b; });

  vecinasDeQ.filter(function (n) { return fig(n) === consultante; }).forEach(function (n) {
    modos.push({ modo: 'conjuncion', figura: consultante, casas: [n], mueve: 'consultante' });
  });
  vecinasDe1.filter(function (n) { return fig(n) === asunto; }).forEach(function (n) {
    modos.push({ modo: 'conjuncion', figura: asunto, casas: [n], mueve: 'asunto' });
  });

  for (let n = 2; n <= 11; n++) {
    if (!libre(n) || !libre(n + 1)) continue;
    const par = [fig(n), fig(n + 1)];
    if (par.indexOf(consultante) !== -1 && par.indexOf(asunto) !== -1) {
      modos.push({ modo: 'mutacion', figura: null, casas: [n, n + 1] });
    }
  }

  vecinasDe1.forEach(function (a) {
    const puente = fig(a);
    if (puente === consultante || puente === asunto) return;
    vecinasDeQ.forEach(function (b) {
      if (b !== a && fig(b) === puente) {
        modos.push({ modo: 'traslacion', figura: puente, casas: [a, b].sort(function (x, y) { return x - y; }) });
      }
    });
  });

  return modos;
}

/* El modo más fuerte, con los datos justos para mostrarlo. */
function calcularPerfeccion(casas, casaTema) {
  if (!casaTema || casaTema === 1) return { modo: 'no_aplica', figura: null, casas: [] };
  const modos = modosDePerfeccion(casas, casaTema);
  return modos[0] || { modo: 'negacion', figura: null, casas: [] };
}

/* --------------------------------------------------------------------------
   ASPECTOS

   Un significador tiene que pasar a otra casa para formar aspecto con la casa
   del otro. Se cuenta la distancia más corta en la rueda: 2 casas = sextil,
   3 = cuadratura, 4 = trígono, 6 = oposición. Aquí los aspectos matizan y
   nunca cuentan como perfección: en eso [G] y [DA] no coinciden y se toma la
   lectura más prudente.
   -------------------------------------------------------------------------- */

const ASPECTO_POR_DISTANCIA = {
  2: { nombre: 'sextil', favorable: true },
  3: { nombre: 'cuadratura', favorable: false },
  4: { nombre: 'trígono', favorable: true },
  6: { nombre: 'oposición', favorable: false },
};

function distanciaEntreCasas(a, b) {
  const d = Math.abs(a - b);
  return Math.min(d, 12 - d);
}

function calcularAspectos(casas, casaTema) {
  if (!casaTema || casaTema === 1) return { lista: [], tono: 'ninguno' };
  const fig = function (n) { return figuraPorPuntos(casas[n - 1]).nombre; };
  const lista = [];
  const agregar = function (quien, hacia) {
    const nombre = quien === 'consultante' ? fig(1) : fig(casaTema);
    casasALasQuePasa(casas, nombre, casaTema).forEach(function (n) {
      const aspecto = ASPECTO_POR_DISTANCIA[distanciaEntreCasas(n, hacia)];
      if (aspecto) {
        lista.push({ quien: quien, figura: nombre, casa: n, hacia: hacia, nombre: aspecto.nombre, favorable: aspecto.favorable });
      }
    });
  };
  if (fig(1) !== fig(casaTema)) {
    agregar('consultante', casaTema);
    agregar('asunto', 1);
  }
  const buenos = lista.filter(function (a) { return a.favorable; }).length;
  let tono = 'ninguno';
  if (lista.length) tono = buenos === lista.length ? 'favorable' : (buenos ? 'mixto' : 'desfavorable');
  return { lista: lista, tono: tono };
}

/* --------------------------------------------------------------------------
   LA CORTE: EL JUEZ CON SUS TESTIGOS

   Un Juez no vale lo mismo según de quiénes nace. Reglas de [G], parte 1:
     favorable    + 2 Testigos favorables    → lo mejor
     favorable    + Testigos mezclados       → sí, con esfuerzo y demora
     favorable    + 2 Testigos desfavorables → algo desfavorable: revés aparente
     desfavorable + 2 Testigos favorables    → algo favorable: éxito con costo
     desfavorable + Testigos mezclados       → no, con atenuantes
     desfavorable + 2 Testigos desfavorables → lo peor
   Populus y Coniunctio son neutros: toman el color de los Testigos cuando
   ambos coinciden. Via "da vuelta lo bueno y lo malo", así que lo invierte.
   -------------------------------------------------------------------------- */

const TEXTO_DE_CORTE = {
  '2': 'El Juez es favorable y nace de dos Testigos favorables: el tono general es claramente bueno.',
  '1a': 'El Juez es favorable, pero sus Testigos no lo respaldan por completo: hay éxito con esfuerzo y demora.',
  '1b': 'El Juez es desfavorable, pero nace de dos Testigos favorables: es mejor de lo que parece, con algún costo.',
  '1c': 'El Juez es neutro y sus Testigos lo inclinan a favor.',
  '0': 'El Juez es neutro y sus Testigos no se ponen de acuerdo: el tono general queda abierto.',
  '-1a': 'El Juez es favorable, pero nace de dos Testigos desfavorables: promete más de lo que da.',
  '-1b': 'El Juez es desfavorable, con algún atenuante en sus Testigos.',
  '-1c': 'El Juez es neutro y sus Testigos lo inclinan en contra.',
  '-2': 'El Juez es desfavorable y nace de dos Testigos desfavorables: el tono general es claramente malo.',
};

function juzgarCorte(escudo, temaId) {
  const nombreJuez = figuraPorPuntos(escudo.juez).nombre;
  const derecho = figuraPorPuntos(escudo.testigoDerecho).nombre;
  const izquierdo = figuraPorPuntos(escudo.testigoIzquierdo).nombre;
  const vd = calidadGeneral(derecho, temaId);
  const vi = calidadGeneral(izquierdo, temaId);
  const neutro = ['Populus', 'Coniunctio', 'Via'].indexOf(nombreJuez) !== -1;
  const juez = neutro ? 0 : calidadGeneral(nombreJuez, temaId);
  const ambosBien = vd > 0 && vi > 0;
  const ambosMal = vd < 0 && vi < 0;

  let clave = '0';
  if (juez > 0) clave = ambosBien ? '2' : (ambosMal ? '-1a' : '1a');
  else if (juez < 0) clave = ambosMal ? '-2' : (ambosBien ? '1b' : '-1b');
  else if (nombreJuez === 'Via') clave = ambosBien ? '-1c' : (ambosMal ? '1c' : '0');
  else clave = ambosBien ? '1c' : (ambosMal ? '-1c' : '0');

  return {
    nivel: parseInt(clave, 10),
    texto: TEXTO_DE_CORTE[clave] +
      (nombreJuez === 'Via' && clave !== '0' ? ' Este Juez da vuelta lo que traen los Testigos.' : ''),
    juez: { figura: nombreJuez, valor: juez },
    testigoDerecho: { figura: derecho, valor: vd },
    testigoIzquierdo: { figura: izquierdo, valor: vi },
  };
}

/* El Reconciliador es Juez + Madre 1. No agrega nada en dos casos: con la
   Madre 1 = Populus repite al Juez, y con Juez = Madre 1 siempre da Populus. */
function reconciliadorInformativo(escudo) {
  const madre1 = figuraPorPuntos(escudo.madres[0]).nombre;
  if (madre1 === 'Populus') {
    return { informativo: false, motivo: 'La Madre 1 es Populus, así que el Reconciliador repite al Juez.' };
  }
  if (figuraPorPuntos(escudo.juez).nombre === madre1) {
    return { informativo: false, motivo: 'El Juez es igual a la Madre 1, así que el Reconciliador sale Populus por aritmética.' };
  }
  return { informativo: true, motivo: '' };
}

/* --------------------------------------------------------------------------
   EL DICTAMEN

   Cinco niveles, siempre sobre "¿el asunto se concreta?" (en la salud, "¿el
   malestar cede?"; en un objeto perdido, "¿aparece?").

   La respuesta a la pregunta literal depende además de qué significa un "sí":
   en "¿me van a despedir?", que el vínculo con el trabajo se mantenga es un NO.
   Eso lo dice `sentido`: 'concretar' (lo normal) o 'terminar'.
   -------------------------------------------------------------------------- */

const ETIQUETAS_DE_VEREDICTO = {
  si: 'Sí',
  si_pero: 'Sí, pero…',
  depende: 'Depende de…',
  no_salvo: 'No, salvo que…',
  no: 'No',
  no_pero: 'No, pero…',
  si_salvo: 'Sí, salvo que…',
};

const INVERSO = { si: 'no', si_pero: 'no_pero', depende: 'depende', no_salvo: 'si_salvo', no: 'si' };

const FRASES = {
  asunto: {
    concretar: {
      si: 'El asunto se concreta.',
      si_pero: 'El asunto se concreta, pero con un costo o una dificultad en el camino.',
      depende: 'No hay contacto directo todavía, pero la disposición es buena: depende de que alguien dé el paso.',
      no_salvo: 'Tal como está no se concreta, aunque hay algo a favor que podría cambiarlo.',
      no: 'Tal como está, no se concreta.',
    },
    terminar: {
      si: 'No termina: el asunto sigue en pie.',
      si_pero: 'No termina, pero seguir tiene un costo.',
      depende: 'Puede ir para cualquier lado: depende de que alguien dé el paso.',
      no_salvo: 'Tiende a cortarse, salvo que se aproveche lo que todavía está a favor.',
      no: 'Se corta, o no llega a sostenerse.',
    },
  },
  general: {
    concretar: {
      si: 'El asunto se inclina a tu favor.',
      si_pero: 'Se inclina a tu favor, con esfuerzo, demora o algún costo.',
      depende: 'No se inclina para ningún lado: está abierto.',
      no_salvo: 'Hoy se inclina en contra, con algún atenuante.',
      no: 'El asunto se inclina en contra.',
    },
    terminar: {
      si: 'No termina: el asunto se inclina a tu favor.',
      si_pero: 'No termina, aunque sostenerlo cuesta.',
      depende: 'No se inclina para ningún lado: está abierto.',
      no_salvo: 'Tiende a terminar, con algún atenuante.',
      no: 'Se inclina a terminar o a salir mal.',
    },
  },
  salud: {
    concretar: {
      si: 'El malestar se inclina a ceder.',
      si_pero: 'Se inclina a mejorar, pero lento o con recaídas.',
      depende: 'No hay una inclinación clara: depende del cuidado y de la atención que reciba.',
      no_salvo: 'Hoy cuesta que mejore, aunque hay algo a favor.',
      no: 'No se ve una mejoría pronta: conviene buscar atención profesional.',
    },
    terminar: {
      si: 'No empeora: el malestar se inclina a ceder.',
      si_pero: 'No empeora, pero la mejoría es lenta.',
      depende: 'No hay una inclinación clara: depende del cuidado y de la atención que reciba.',
      no_salvo: 'Tiende a alargarse, aunque hay algo a favor: conviene buscar atención profesional.',
      no: 'Tiende a alargarse o a pesar más: conviene buscar atención profesional.',
    },
  },
  oculto: {
    concretar: {
      si: 'Hay algo oculto que te toca, sin gran daño.',
      si_pero: 'Hay algo oculto que te toca, y conviene cuidarse.',
      no_salvo: 'No se ve que te alcance directamente, pero el ambiente pide cuidado.',
      no: 'No se ve nada oculto que te alcance.',
    },
  },
  objeto: {
    concretar: {
      si: 'El objeto aparece.',
      si_pero: 'El objeto está, pero cuesta dar con él.',
      depende: 'El objeto se movió de su lugar: aparece si sigues su rastro.',
      no_salvo: 'Es difícil que aparezca, salvo que alguien lo devuelva.',
      no: 'El objeto ya no está donde lo buscas y es difícil que vuelva.',
    },
    terminar: {
      si: 'No está perdido del todo: aparece.',
      si_pero: 'No está perdido del todo, pero cuesta dar con él.',
      depende: 'Se movió de su lugar: depende de que sigas su rastro.',
      no_salvo: 'Está casi perdido, salvo que alguien lo devuelva.',
      no: 'Está perdido: es difícil que vuelva.',
    },
  },
};

const NOMBRES_DE_MODO = {
  ocupacion: 'Ocupación',
  conjuncion: 'Conjunción',
  mutacion: 'Mutación',
  traslacion: 'Traslación',
  negacion: 'Sin perfección',
  no_aplica: 'No aplica',
};

function describirModo(m, casaTema) {
  const casasTexto = m.casas.map(function (n) { return 'casa ' + n; }).join(' y la ');
  switch (m.modo) {
    case 'ocupacion':
      return m.figura + ' ocupa la casa 1 y la casa ' + casaTema + ': tú y el asunto ya son lo mismo.';
    case 'conjuncion':
      return m.mueve === 'consultante'
        ? m.figura + ', tu figura, pasa a la ' + casasTexto + ', al lado del asunto: se logra si tú das el paso.'
        : m.figura + ', la figura del asunto, pasa a la ' + casasTexto + ', al lado tuyo: el asunto viene hacia ti con poco esfuerzo.';
    case 'mutacion':
      return 'Las dos figuras se juntan en otra parte, en la ' + casasTexto + ': se logra por un camino inesperado.';
    case 'traslacion':
      return m.figura + ' aparece en la ' + casasTexto + ', junto a ti y junto al asunto: se logra por medio de alguien o algo que hace de puente.';
    default:
      return 'Las figuras de la casa 1 y de la casa ' + casaTema + ' no se encuentran por ninguna vía.';
  }
}

const PISTA_DE_LUGAR = {
  1: 'donde pasas más tiempo',
  2: 'entre tus cosas de valor',
  3: 'en un trayecto corto o donde un hermano o vecino',
  5: 'en un lugar de recreo o entre cosas de niños',
  6: 'en el trabajo diario o entre mascotas',
  7: 'en un lugar ligado a tu pareja o a un socio',
  8: 'en manos de otra persona',
  9: 'lejos, o en un lugar de estudio',
  10: 'en el trabajo o la oficina',
  11: 'en un lugar con mucha gente o donde una amistad',
  12: 'en un lugar cerrado o escondido',
};

/* Objeto perdido: manda si la figura de la casa 4 es estable (se queda) o
   móvil (se fue), según [G], parte 2. */
function nivelDeObjeto(figuraCasa, perfecciona) {
  if (FIGURAS_POR_NOMBRE[figuraCasa].estable) return perfecciona ? 'si' : 'si_pero';
  return perfecciona ? 'depende' : 'no';
}

/* Salud: la casa 6 es la dolencia, así que perfeccionar con ella no es una
   buena noticia. Lo que decide es si la figura dice que el malestar cede. */
function nivelDeSalud(casa, corte) {
  if (casa > 0) return corte < 0 ? 'si_pero' : 'si';
  if (casa < 0) return corte > 0 ? 'no_salvo' : 'no';
  return corte > 0 ? 'si_pero' : 'depende';
}

/* Asunto oculto: perfeccionar con la casa 12 quiere decir que lo escondido
   existe y te toca. Un "sí" aquí no es una buena noticia. */
function nivelDeOculto(perfecciona, casa, corte) {
  const adverso = casa < 0 || corte < 0;
  if (perfecciona) return adverso ? 'si_pero' : 'si';
  return adverso ? 'no_salvo' : 'no';
}

function nivelGeneral(corte) {
  return { '2': 'si', '1': 'si_pero', '0': 'depende', '-1': 'no_salvo', '-2': 'no' }[String(corte)];
}

function nivelDeAsunto(modo, casa, corte, tono, temaId) {
  if (modo) {
    // Un puente desfavorable concreta el asunto, pero trae malos ratos [G].
    const puenteAdverso = modo.modo === 'traslacion' && calidadGeneral(modo.figura, temaId) < 0;
    return casa < 0 || corte < 0 || tono === 'desfavorable' || puenteAdverso ? 'si_pero' : 'si';
  }
  // Greer lee un aspecto favorable sin contradicción como un sí; Block, como
  // un "sí con reservas" que no concreta por sí solo. Queda en "depende".
  if (tono === 'favorable' && !(casa < 0 && corte < 0)) return 'depende';
  return casa > 0 || corte > 0 ? 'no_salvo' : 'no';
}

/* Calcula el veredicto completo de una tirada. Es la única función que decide. */
function dictaminar(escudo, temaId, sentido) {
  const tema = TEMAS.find(function (t) { return t.id === temaId; }) || TEMAS[TEMAS.length - 1];
  // En un asunto oculto el "sí" siempre es "hay algo": no se da vuelta.
  const rumbo = sentido === 'terminar' && tema.id !== 'oculto' ? 'terminar' : 'concretar';
  const Q = tema.casa;
  const corte = juzgarCorte(escudo, tema.id);
  const reconciliador = reconciliadorInformativo(escudo);
  reconciliador.figura = figuraPorPuntos(escudo.reconciliador).nombre;
  reconciliador.valor = calidadGeneral(reconciliador.figura, tema.id);

  const modos = modosDePerfeccion(escudo.casas, Q);
  const perfecciona = modos.length > 0;
  const aspectos = calcularAspectos(escudo.casas, Q);

  let casa = null;
  let nivel;
  let clase = 'asunto';
  if (!Q) {
    clase = 'general';
    nivel = nivelGeneral(corte.nivel);
  } else {
    const figura = figuraPorPuntos(escudo.casas[Q - 1]).nombre;
    casa = Object.assign({ numero: Q, figura: figura }, calidadEnCasaDelTema(figura, tema.id));
    const firme = casa.peso === 'firme' ? casa.valor : 0;
    if (tema.id === 'salud') {
      clase = 'salud';
      nivel = nivelDeSalud(firme, corte.nivel);
    } else if (tema.id === 'objeto') {
      clase = 'objeto';
      nivel = nivelDeObjeto(figura, perfecciona);
    } else if (tema.id === 'oculto') {
      clase = 'oculto';
      nivel = nivelDeOculto(perfecciona, firme, corte.nivel);
    } else {
      nivel = nivelDeAsunto(modos[0], firme, corte.nivel, aspectos.tono, tema.id);
    }
  }

  const clave = rumbo === 'terminar' ? INVERSO[nivel] : nivel;
  const favorable = nivel === 'si' || nivel === 'si_pero';
  // Greer reserva el Reconciliador para cuando la corte y las casas se
  // contradicen: ahí dice hacia dónde se resuelve.
  const conflicto = clase === 'asunto' && ((favorable && corte.nivel < 0) || (!favorable && corte.nivel > 0));

  const dictamen = {
    nivel: nivel,
    clave: clave,
    etiqueta: ETIQUETAS_DE_VEREDICTO[clave],
    frase: FRASES[clase][rumbo][nivel],
    sentido: rumbo,
    clase: clase,
    tema: tema,
    consultante: { figura: figuraPorPuntos(escudo.casas[0]).nombre },
    casa: casa,
    modos: modos,
    perfecciona: perfecciona,
    aspectos: aspectos,
    corte: corte,
    reconciliador: reconciliador,
    conflicto: conflicto,
  };
  dictamen.razones = razonesDe(dictamen, escudo);
  return dictamen;
}

/* Las razones del veredicto, en orden de peso. Cada una es { titulo, texto }. */
function razonesDe(d, escudo) {
  const razones = [];
  const Q = d.tema.casa;

  if (Q && d.clase !== 'salud') {
    const modo = d.modos[0] || { modo: 'negacion', casas: [] };
    const puente = modo.modo === 'traslacion' && calidadGeneral(modo.figura, d.tema.id) < 0
      ? ' Ese puente es una figura desfavorable: trae malos ratos en el camino.' : '';
    razones.push({ titulo: NOMBRES_DE_MODO[modo.modo], texto: describirModo(modo, Q) + puente });
  }

  if (d.casa) {
    const c = d.casa;
    let texto;
    if (d.clase === 'objeto') {
      const estable = FIGURAS_POR_NOMBRE[c.figura].estable;
      texto = c.figura + ' es una figura ' + (estable ? 'estable: lo perdido sigue donde quedó.' : 'móvil: lo perdido se movió de su lugar.');
      const pistas = casasALasQuePasa(escudo.casas, c.figura, Q)
        .concat(d.consultante.figura === c.figura ? [1] : [])
        .map(function (n) { return PISTA_DE_LUGAR[n]; });
      texto += pistas.length ? ' Pista: ' + pistas.join('; ') + '.' : (estable ? ' Pista: en la casa.' : '');
    } else {
      const inicio = c.figura + ': ' + c.frase + '. ';
      if (c.peso === 'firme') {
        texto = inicio + (c.valor === 0
          ? 'No inclina la balanza.'
          : (c.fuenteUnica ? 'Según Agrippa, aquí es ' : 'Las fuentes coinciden en que aquí es ') + nombreDeCalidad(c.valor) + '.');
      } else if (c.peso === 'leve') {
        texto = inicio + 'Se inclina apenas a ' + nombreDeCalidad(c.valor) + ', sin peso para decidir.';
      } else {
        texto = inicio + 'Las fuentes se contradicen en este tema, así que no inclina la balanza.';
      }
    }
    razones.push({ titulo: 'Casa ' + Q, texto: texto });
  }

  if (d.clase === 'salud' && d.perfecciona) {
    razones.push({ titulo: 'Vínculo con el malestar', texto: 'Tu figura y la de la dolencia siguen conectadas: todavía te acompaña.' });
  }

  razones.push({ titulo: 'Juez y Testigos', texto: d.corte.texto });

  if (d.aspectos.lista.length && d.clase === 'asunto') {
    const nombres = Array.from(new Set(d.aspectos.lista.map(function (a) { return a.nombre; }))).join(', ');
    const cierre = {
      favorable: 'hay facilidad y apoyo entre tú y el asunto.',
      desfavorable: 'hay roce y resistencia entre tú y el asunto.',
      mixto: 'hay apoyo y roce a la vez entre tú y el asunto.',
    }[d.aspectos.tono];
    razones.push({ titulo: 'Aspectos', texto: nombres.charAt(0).toUpperCase() + nombres.slice(1) + ': ' + cierre });
  }

  if (d.conflicto && d.reconciliador.informativo) {
    const v = d.reconciliador.valor;
    razones.push({
      titulo: 'Reconciliador',
      texto: 'Las casas y el Juez apuntan distinto. ' + d.reconciliador.figura +
        (v > 0 ? ' lo resuelve hacia lo favorable.' : (v < 0 ? ' lo resuelve hacia lo difícil.' : ' no lo resuelve: la tensión sigue abierta.')),
    });
  }
  return razones;
}

/* Palabras de la pregunta que hacen que un "sí" signifique que algo se corta.
   Es solo una sugerencia: el consultante ve la opción y puede cambiarla. */
const PATRON_DE_CORTE = new RegExp([
  'despid', 'despedir', '\\bech(an|en|aran|ar)\\b', '\\b(se|vamos a|va a) (acaba|termina|romp|separa)',
  'terminar(a|emos|an)? (conmigo|la relacion|el contrato)', '\\bterminamos\\b', 'me va(n)? a dejar\\b', 'me deja(ra|ran|n)?\\b(?! (entrar|pasar|ir|hacer|usar))',
  '\\b(perder|perdere|pierdo|perdemos|perderemos)\\b', '\\bfracas', '\\bfallar(a|e)?\\b', '\\bcancel', '\\brechaz',
  '\\bempeor', '\\bagrav', '\\bquebr', '\\bcerrar(a|an)?\\b', '\\bse cae\\b',
].join('|'));

function sentidoSugerido(pregunta) {
  const limpia = String(pregunta || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // "¿No me van a despedir?" vuelve a dar vuelta la pregunta: no se adivina.
  if (/\bno (me|nos|se|lo|la|voy|vamos|va)\b/.test(limpia)) return 'concretar';
  return PATRON_DE_CORTE.test(limpia) ? 'terminar' : 'concretar';
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    FIGURAS, CASAS, TEMAS, EN_LA_CASA, CALIDAD_GENERAL, ETIQUETAS_DE_VEREDICTO, NOMBRES_DE_MODO,
    figuraPorPuntos, calidadGeneral, calidadEnCasaDelTema, nombreDeCalidad,
    sumaFila, sumaFiguras, transponerHijas, calcularEscudo, verificarEscudo, figurasPresentes,
    casasALasQuePasa, modosDePerfeccion, calcularPerfeccion, calcularAspectos, describirModo,
    juzgarCorte, reconciliadorInformativo, dictaminar, sentidoSugerido,
  };
}
