# DIEZ · Las 10 apuestas del día

Web estática para publicar cada día **diez lecturas de apuestas** con cuotas comparadas de varias casas, un modelo estadístico y un filtro de precio. Incluye cupón, stake con Kelly fraccionado, panel de datos, metodología e historial.

> No es una máquina de dinero ni una promesa de premios. Es una forma ordenada de mirar el mercado: probabilidad, precio y disciplina. Juega con responsabilidad. 18+.

---

## Arrancar en local

En Windows, doble clic en **`servir.bat`**. También:

```powershell
node servidor.js
```

Se abre <http://127.0.0.1:8080/>.

> No abras `index.html` con doble clic: la app usa `fetch()` y los navegadores lo bloquean en `file://`.

Si el puerto 8080 está ocupado:

```powershell
$env:PORT=8081; node servidor.js
```

Páginas:

- `/` · Las 10 del día
- `/metodologia.html` · Fórmulas, perfiles y límites
- `/historial.html` · Resultados reales de jornadas cerradas

---

## Qué incluye

- **Las 10 del día** con perfil Conservador, Equilibrado o Valor. La app busca 10, pero si solo 7 pasan el filtro muestra 7 y lo dice. No rellena con picks de humo.
- **Comparativa real de casas**: The Odds API devuelve hasta 31 bookmakers; el generador filtra a **12 casas accesibles desde España** (1xBet, Betfair, 888sport, William Hill, Winamax, Unibet, Codere, Betclic, Marathon Bet, entre otras). Fuera FanDuel, Bovada, LowVig o Matchbook. El modo local sin clave usa 12 casas de BetExplorer. El motor quita el margen de cada casa y calcula un consenso.
- **Modelo propio**: Poisson con corrección Dixon-Coles para fútbol; margen y total para baloncesto.
- **Perfiles** que cambian los mínimos y el orden, no los datos.
- **Edge y cuota justa**: `edge = p_final × mejor cuota − 1`.
- **Stake**: Kelly fraccionado al 25 %, 1 unidad = 1 % de la banca, tope de 1,5 u. El perfil Conservador añade una base de 0,40 u para picks de alta probabilidad.
- **Cupón**: singles o combinada, copiar, CSV y aviso de correlación si repites partido.
- **Ficha de cada pick**: tesis, riesgos, probabilidades, desglose de confianza, tabla de cuotas por casa, estadísticas y stake.
- **Banquillo**: los candidatos que pasan el filtro pero no entran en las 10.
- **Panel de datos (solo local)**: edita eventos, cuotas, modelos, estadísticas y perfiles; descarga `apuestas-actual.json`. No está enlazado ni publicado en la web.
- **Historial honesto**: `data/historial.json` recoge las jornadas cerradas con resultados reales. El workflow cierra ayer automáticamente al consultar los marcadores finales en ESPN. No hay récords inventados.
- **Responsive** y sin build, sin dependencias de npm.

---

## Datos

El archivo que pinta la web es **`data/apuestas-actual.json`**.

La muestra incluida es una **foto real del 14/12/2026** generada con The Odds API:

- 19 eventos (8 de fútbol y 11 de NBA).
- 48 mercados.
- 12 casas.
- Calendario y clasificaciones: ESPN.
- Cuotas: The Odds API.

Ese día el filtro dejó **10 picks** (54,3 % de probabilidad media y +3,2 % de ROI esperado). En local, sin `ODDS_API_KEY`, el generador usa BetExplorer y la jornada de prueba tenía 21 eventos, 72 mercados y 12 casas.

Cuando la fecha del archivo no coincide con hoy, la web enseña un aviso para que no uses datos viejos como si fueran del día.

### Estructura resumida

```json
{
  "meta": {
    "fecha": "2026-12-14",
    "actualizado_texto": "14/12/26, 16:52",
    "origen": "real",
    "casas": 12,
    "banca_sugerida": 1000
  },
  "ajustes": {
    "perfil": "equilibrado",
    "peso_modelo": 0.2,
    "desvio_max": 0.05,
    "perfiles": {
      "conservador": { "min_probabilidad": 0.53, "min_edge": -0.015, "max_cuota": 2.2, "stake_base": 0.4 },
      "equilibrado": { "min_probabilidad": 0.5, "min_edge": 0, "max_cuota": 3.5 },
      "valor": { "min_probabilidad": 0.46, "min_edge": 0.02, "max_cuota": 4.5 }
    }
  },
  "eventos": [
    {
      "id": "401879205",
      "deporte": "futbol",
      "competicion": "Premier League",
      "local": "Hull City",
      "visitante": "Tottenham Hotspur",
      "inicio": "2026-12-14T20:00:00Z",
      "modelo": { "tipo": "poisson", "lambda_local": 1.179, "lambda_visitante": 0.904 },
      "mercados": [
        {
          "id": "1x2",
          "familia": "resultado",
          "nombre": "Resultado final",
          "factor": 1,
          "opciones": [
            { "codigo": "1", "seleccion": "Hull City", "prob_modelo": 0.411 },
            { "codigo": "X", "seleccion": "Empate", "prob_modelo": 0.318 },
            { "codigo": "2", "seleccion": "Tottenham Hotspur", "prob_modelo": 0.270 }
          ],
          "cuotas": [
            { "casa": "Bet365", "odds": { "1": 4.5, "X": 3.6, "2": 1.9 } }
          ]
        }
      ]
    }
  ]
}
```

Un mercado puede ser de fútbol, baloncesto, córners, tarjetas, jugador u otro. Los códigos estándar son:

`1`, `X`, `2`, `over`, `under`, `btts_si`, `btts_no`, `dc_1x`, `dc_12`, `dc_x2`, `local`, `visitante`, `handicap_local`, `handicap_visitante`.

`data/historial.json` guarda las jornadas cerradas. Cada día incluye el resumen (`picks`, `acertadas`, `stake_u`, `retorno_u`, `beneficio_u`) y un array `detalle` con cada apuesta: partido, competición, mercado, selección, cuota, casa, stake, marcador final, resultado (`acierto`, `fallo` o `nulo`) y retorno. La web pinta ese detalle debajo de la tabla; la jornada más reciente aparece desplegada.

Para un mercado de córners o tarjetas, añade las opciones `over`/`under`, una `linea` (por ejemplo 9.5 o 4.5), la familia `corners`/`tarjetas` y la probabilidad del modelo **a mano** en `prob_modelo` (0-1). El motor aplica el multiplicador de riesgo de esa familia.

---

## Actualizar la jornada

### Opción A · Generador automático

```powershell
$env:ODDS_API_KEY="tu_clave_de_the_odds_api"
node scripts/generar-datos.js
node scripts/validar.js
```

El generador:

1. Lee el calendario de ESPN para las ligas configuradas.
2. Si hay `ODDS_API_KEY`, pide las cuotas a **The Odds API** (h2h, totales y hándicaps de NBA). Si no, empareja cada partido con BetExplorer.
3. Descarga cuotas de resultado, total de goles/puntos y hándicaps disponibles.
4. Lee clasificaciones y averages de ESPN.
5. Calcula lambdas/márgenes, probabilidades y escribe `data/apuestas-actual.json` y `data/apuestas-YYYY-MM-DD.json`.

Opciones:

```powershell
node scripts/generar-datos.js --fecha=2026-12-14
node scripts/generar-datos.js --limite-eventos=24
node scripts/generar-datos.js --dry
```

Ligas configuradas en `scripts/generar-datos.js`: Premier League, LaLiga, Serie A, Süper Lig, Super League de Grecia, Ligue 2, LaLiga 2, Eerste Divisie, League One, League Two, A-League, EFL Cup, Coppa Italia, Copa del Rey y NBA. En las copas (EFL Cup, Coppa Italia y Copa del Rey) no hay clasificación de liga: el modelo se marca como `manual` y la probabilidad sale del consenso de casas. The Odds API no cubre la Eerste Divisie; en modo API esos partidos se omiten. Puedes añadir más ligas en el array `LIGAS`.

**Control de calidad:** si la fuente devuelve menos de 1 evento o menos de 2 casas, el generador **no sobrescribe** el JSON bueno. En el workflow se puede ajustar con `DIEZ_MIN_EVENTOS` y `DIEZ_MIN_CASAS`. En días flojos (copas, parones de liga) puede haber menos de 10 eventos: la web publica solo los picks que cumplen los filtros, sin relleno. Si ESPN confirma que no hay ningún partido programado hoy en las ligas cubiertas, el generador publica una jornada vacía (`sin_eventos: true`) y la web muestra “Hoy no hay jornada” sin fallar el workflow.

> BetExplorer puede geobloquear o cambiar. El modo API es el recomendado para GitHub; el modo BetExplorer está pensado para ejecutarlo en España/local.

### Clave de The Odds API

La cuenta gratuita incluye **500 créditos al mes** y todas las cuotas de resultado/totales/hándicaps. El workflow usa el secreto `ODDS_API_KEY`; la clave **no está en el repositorio**.

- Coste orientativo del generador: **~15-25 créditos/día** según cuántas ligas tengan partidos (cada liga con partidos gasta 1 crédito por mercado y región). Con 500 créditos da para varias semanas.
- Si se acaban los créditos, el workflow falla y **no publica** datos malos.
- Para probar en local: `$env:ODDS_API_KEY="..."` antes de ejecutar el generador.
- Alta y panel: <https://the-odds-api.com/>.

### Opción B · Panel (solo local)

Abre `/panel.html` en tu servidor local. En la web publicada (Vercel) está bloqueado y no aparece enlazado:

- Edita eventos, cuotas, modelos, estadísticas y perfiles.
- Añade mercados con los presets (`1x2`, `ou`, `btts`, `dc`, `corners`, `tarjetas`, `custom`).
- Pulsa **Validar** y **Vista previa**.
- Pulsa **Descargar JSON**, guarda el archivo como `data/apuestas-actual.json` y haz commit.

El panel no escribe en el servidor. Guarda un borrador en tu navegador; si recargas, puedes recuperarlo o descartarlo. No se sube a Vercel (`vercel.json` y `.vercelignore` lo excluyen).

### Cerrar una jornada

Cuando terminen los partidos, el workflow ejecuta `node scripts/cerrar-jornada.js` y añade el día a `data/historial.json`. En local:

```powershell
node scripts/cerrar-jornada.js --fecha=2026-12-14
```

El script recalcula los picks por defecto de esa jornada, consulta los resultados finales en ESPN y solo escribe si todos los eventos han terminado. Si se ejecuta dos veces, no duplica el día.

### Opción C · Editar el JSON a mano

El archivo es legible. Después de editarlo:

```powershell
node scripts/validar.js
node --test pruebas/engine.test.js
```

---

## Publicar en GitHub y Vercel

### Vercel (ya desplegado)

El repositorio **`titinho19/DatoFijo`** ya está conectado al proyecto **`titinho-datofijo`** de Vercel:

- Web: <https://titinho-datofijo.vercel.app>
- Cada `push` a `main` vuelve a desplegar.
- No hay build: Vercel sirve la raíz y lee `data/apuestas-actual.json` de forma estática.
- El workflow `Actualizar jornada` hace commit de los datos y ese commit dispara el despliegue.

Si alguna vez hay que recrearlo: **Add New Project → Import Git Repository → DatoFijo → Framework Other → Build Command vacío → Deploy**.

### GitHub Pages

También funciona como web estática:

1. Settings → Pages → Build and deployment → **Deploy from a branch** → `main` / `(root)`.
2. El archivo `.nojekyll` ya está incluido.
3. Si usas un dominio propio, no necesitas nada más: el JSON se lee por ruta relativa.

### Variables y rutas

- La web estática no requiere claves.
- El generador del workflow usa el secreto **`ODDS_API_KEY`** de GitHub. La clave no está en el repositorio.
- Sin `ODDS_API_KEY`, el generador local usa endpoints públicos de ESPN y BetExplorer.
- El panel es una herramienta local y no se publica en la web: no hay enlaces a él, Vercel redirige `/panel.html` y `.vercelignore` lo excluye del despliegue. No pongas datos privados en el JSON.

---

## Automatización

Hay dos workflows en `.github/workflows/`:

- **Validar datos**: en cada `push`/PR ejecuta los tests del motor y `scripts/validar.js`. No necesita red.
- **Actualizar jornada**: se ejecuta **cada día a las 09:00 UTC** (10:00 en Madrid en invierno, 11:00 en verano), con redes de seguridad a las 12:00 y 17:00 UTC que no gastan API si la jornada de hoy ya está publicada. También a mano con `workflow_dispatch`.
  - Usa el secreto **`ODDS_API_KEY`**.
  - Primero cierra la jornada de ayer: `scripts/cerrar-jornada.js` consulta los marcadores finales en ESPN y actualiza `data/historial.json` si todos los eventos han terminado.
  - Genera la jornada, valida y hace commit de `data/apuestas-actual.json`, del archivo del día y de `data/historial.json`.
  - El commit dispara el despliegue de Vercel.
  - Si la fuente devuelve menos de 1 evento o menos de 2 casas, falla sin tocar el JSON bueno.

Para lanzarlo ya: **Actions → Actualizar jornada → Run workflow**. No hace falta BetExplorer en el runner: el workflow usa The Odds API.

---

## Cómo se calcula (resumen)

### 1. Consenso de casas

Para cada casa se convierte la cuota a probabilidad implícita y se quita el margen:

```text
p_i = (1 / cuota_i) / Σ (1 / cuota_j)
```

En doble oportunidad (1X, 12, X2) los resultados se solapan: se divide por `Σ / 2`. Se promedian las casas y se mide la dispersión.

### 2. Modelo

Fútbol:

```text
λ_local     = media_liga × ataque_local × defensa_visitante × 1.10
λ_visitante = media_liga × ataque_visitante × defensa_local × 0.90
```

Matriz de marcadores Poisson con corrección Dixon-Coles (`ρ = -0.08`).

Baloncesto:

```text
margen = ((PF − PA)_local − (PF − PA)_visitante) / 2 + 2.8
total  = (PF_local + PA_visitante + PF_visitante + PA_local) / 2
```

El total y el margen se acercan a la línea del mercado para no sobreactuar:

```text
total_ajustado  = 0.35 × total_modelo  + 0.65 × línea_total
margen_ajustado = 0.45 × margen_modelo + 0.55 × (−handicap)
```

### 3. Probabilidad final

```text
p_final = p_mercado + clamp(peso_modelo × (p_modelo − p_mercado), −desvío_max, +desvío_max)
```

Por defecto, 20 % de peso al modelo y 5 puntos de desvío máximo. Si el modelo y el mercado se separan más de 15 puntos, el peso del modelo se reduce a la mitad.

### 4. Edge, Kelly y confianza

```text
edge       = p_final × mejor_cuota − 1
cuota_justa = 1 / p_final
f*          = (p × (cuota − 1) − (1 − p)) / (cuota − 1)
stake       = clamp(stake_base + f* × 0.25 × 100, base, 1.5 u)
```

La **confianza** es un índice compuesto de 0 a 100 (probabilidad, edge, acuerdo entre casas, número de casas y modelo). No es la probabilidad de acierto.

### Perfiles

| Perfil | Prob. mín. | Edge mín. | Cuota máx. | Prioridad |
|---|---:|---:|---:|---|
| Conservador | 53 % | −1,5 % | 2,20 | acertar; puede aceptar cuota justa |
| Equilibrado | 50 % | 0 % | 3,50 | probabilidad + precio |
| Valor | 46 % | +2 % | 4,50 | edge |

Si un día no hay 10 picks que pasen el filtro, la web muestra menos y lo dice. **No rellenamos con apuestas de relleno.**

---

## Historial

`data/historial.json` empieza vacío a propósito. Cuando cierre una jornada, añade el día:

```json
{
  "actualizado": "2026-12-15",
  "dias": [
    {
      "fecha": "2026-12-14",
      "perfil": "equilibrado",
      "picks": 10,
      "acertadas": 6,
      "stake_u": 5.42,
      "retorno_u": 5.73,
      "beneficio_u": 0.31
    }
  ]
}
```

La página calcula aciertos, stake, retorno, beneficio, ROI y hit rate. No cambia picks a posteriori ni inventa resultados. Si quieres automatizarlo, escribe un script que lea los resultados de tu fuente y añada el día.

---

## Pruebas

```powershell
node --test pruebas/engine.test.js
node scripts/validar.js
```

Los tests cubren de-vig, factor de doble oportunidad, Poisson, consenso, edge/Kelly, selección de 10 con eventos distintos, recálculo de modelos, que un mercado de córners no use el modelo de goles, distribución de aciertos y normal CDF.

---

## Estructura

```text
Apuestas/
├─ index.html                  Las 10 del día
├─ metodologia.html            Fórmulas, perfiles y juego responsable
├─ historial.html              Resultados reales
├─ panel.html                  Editor de datos (solo local, no publicado)
├─ assets/
│  ├─ css/app.css              Sistema visual
│  ├─ css/pagina.css           Interiores, historial y panel
│  ├─ img/favicon.svg          Icono
│  ├─ img/titinho-256.png      Crédito
│  └─ js/
│     ├─ engine.js             Motor puro (navegador y Node)
│     ├─ app.js                Interfaz de la jornada
│     ├─ historial.js          Render del historial
│     └─ panel.js              Editor de datos (solo local)
├─ data/
│  ├─ apuestas-actual.json     Datos que pinta la web
│  ├─ apuestas-2026-12-14.json Archivo de la jornada
│  └─ historial.json           Días cerrados con resumen y detalle pick a pick
├─ scripts/
│  ├─ generar-datos.js         ESPN + The Odds API / BetExplorer → JSON
│  ├─ cerrar-jornada.js        Resultados ESPN → data/historial.json
│  ├─ odds-api.js              Adaptador de The Odds API
│  └─ validar.js               Validador del JSON y del historial
├─ pruebas/engine.test.js      10 pruebas del motor
├─ .github/workflows/          Validación y actualización diaria manual/programada
├─ servidor.js                 Servidor estático local
├─ servir.bat                  Lanzador Windows
├─ vercel.json                 Cabeceras de Vercel
├─ package.json
└─ README.md
```

---

## Límites y juego responsable

- Las cuotas cambian. La foto del JSON puede dejar de ser válida en minutos.
- El modelo usa datos públicos; no conoce alineaciones, lesiones, descanso, árbitros ni clima salvo que los metas a mano.
- Un pick del 60 % falla 4 de cada 10 veces. El edge esperado no es una garantía.
- No persigas pérdidas. Fija límites y no apuestes dinero que necesitas.
- Solo mayores de 18 años. Comprueba la legalidad en tu comunidad autónoma.
- Ayuda en España: [jugarbien.es](https://www.jugarbien.es) · [FEJAR](https://www.fejar.org).

Contenido informativo, no asesoramiento financiero ni recomendación personalizada.

---

Hecho con amor ♥ por **Titinho**.
