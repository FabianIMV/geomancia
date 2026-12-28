# Notas técnicas

Lecciones que costaron tiempo. Léelas antes de tocar la parte que nombran.

## Gemini

- **La lista de modelos está en dos lugares**: `lectura.js` (clave propia) y
  `supabase/functions/interpretar/index.ts` (con cuenta). Cámbiala en ambos.
- **Google retira modelos.** Cuando uno se retira responde 404 y se pasa al siguiente. Por eso la
  lista incluye un alias `-latest`.
- **Algunos modelos rechazan `thinkingConfig`** con un `400 INVALID_ARGUMENT` que no nombra el campo.
  Ante cualquier 400 se reintenta una vez sin él.
- **`temperature` y `topP` están en desuso** en los modelos actuales: no los agregues.
- **Los tiempos están encadenados**: 60 s por modelo, 135 s en total en la función y 150 s en el
  navegador. La función tiene que rendirse antes que quien la llama.

## Validación de la lectura

- `problemasDeLectura` separa lo **grave** (nombra una figura ausente, cambia el veredicto, pone una
  figura en una casa que no es) de lo **leve**. Lo grave nunca se muestra: se reintenta y, si persiste,
  se informa el error. El veredicto calculado se ve igual, porque no depende del modelo.
- **En un seguimiento se aceptan las figuras del hilo**, porque se le pide al modelo comparar con las
  tiradas anteriores.
- **El texto de prueba no puede nombrar figuras**: el escudo es aleatorio y la prueba se volvería
  intermitente. Usa los dobles de `tests/ayuda.js`.

## Supabase

- **El CLI va con versión fija en los workflows.** Con `latest`, el cambio a la versión 3 hizo que
  `db dump` y `db push` apuntaran a una base local y el respaldo semanal falló desde noviembre de
  2026. Al subir de versión, corre "Respaldo de la base" a mano y mira que termine bien.
- **GitHub apaga los workflows programados** tras 60 días sin commits en un repositorio público. Si
  pasa, se reactivan en la pestaña Actions.
- **El acceso es con contraseña y no con enlace mágico** porque el correo incluido de Supabase tiene un
  límite de envío muy bajo. Requiere "Confirm email" desactivado.
- **La sesión usa un adaptador propio de `localStorage`** en `iniciarSupabase()`: con el espacio casi
  lleno, el original lanza `QuotaExceededError` y corta el inicio de sesión.
- **Los `id` de los temas están guardados en la bitácora.** Agrega los que quieras, pero no
  renombres ni borres ninguno.
- **El doble de Supabase no tiene claves foráneas.** El borrado en cascada de un hilo está imitado a
  mano en `tests/ayuda.js`.

## Pantallas

- **La tarjeta de la bitácora se arma una vez, pero el hilo crece durante la visita.** Lo que dependa
  de cuántos seguimientos hay se calcula al usarlo.
- **Una lectura recién hecha no se muestra plegada**: se entiende como que la app no funcionó.
- **`inicializar()` usa `alTocar`** para que un `index.html` viejo en caché con un `app.js` nuevo no
  deje toda la pantalla sin botones.
- **Al cambiar archivos del sitio, sube la versión de la caché** en `sw.js`.

## Lecturas antiguas

Hasta agosto de 2026 la tabla de figuras tenía errores, y algunas lecturas guardadas nombran figuras
que no están en su escudo. Las Madres guardadas están bien. La app no modifica esas filas: al abrirlas
muestra el texto original, avisa qué figuras no corresponden y agrega el veredicto con las reglas de hoy.

## Secretos

| Dónde | Qué guarda |
|---|---|
| GitHub → Settings → Secrets → Actions | Los que usan los workflows (ver README) |
| Secretos de la Edge Function | `GEMINI_API_KEY`; la carga `supabase.yml` |
| `config.js` | Solo la URL y la anon key, públicas por diseño |

La clave `service_role` y la contraseña de la base nunca van en el repositorio ni en un chat.
