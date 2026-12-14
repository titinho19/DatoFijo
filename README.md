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
- `/historial.html` · Resultados reales (empieza vacío)
- `/panel.html` · Editor de datos

---

## Qué incluye

- **Las 10 del día** con perfil Conservador, Equilibrado o Valor.
- **Comparativa real de casas**: 12 bookmakers en la muestra (Bet365, 1xBet, 888sport, Codere, Luckia, Paf, Retabet, SpeedyBet, Sportium, Versus, William Hill y Winamax). El motor quita el margen de cada casa y calcula un consenso.
- **Modelo propio**: Poisson con corrección Dixon-Coles para fútbol; margen y total para baloncesto.
- **Perfiles** que cambian los mínimos y el orden, no los datos.
- **Edge y cuota justa**: `edge = p_final × mejor cuota − 1`.
- **Stake**: Kelly fraccionado al 25 %, 1 unidad = 1 % de la banca, tope de 1,5 u. El perfil Conservador añade una base de 0,40 u para picks de alta probabilidad.
- **Cupón**: singles o combinada, copiar, CSV y aviso de correlación si repites partido.
- **Ficha de cada pick**: tesis, riesgos, probabilidades, desglose de confianza, tabla de cuotas por casa, estadísticas y stake.
- **Banquillo**: los candidatos que pasan el filtro pero no entran en las 10.
- **Panel de datos**: edita eventos, cuotas, modelos, estadísticas y perfiles; descarga `apuestas-actual.json`.
- **Historial honesto**: `data/historial.json` empieza vacío. No hay récords inventados.
- **Responsive** y sin build, sin dependencias de npm.

---

## Datos

El archivo que pinta la web es **`data/apuestas-actual.json`**.

La muestra incluida es una **foto real del 14/12/2026**:

- 21 eventos (10 de fútbol y 11 de NBA).
- 72 mercados.
- 12 casas.
- Calendario y clasificaciones: ESPN.
- Cuotas: BetExplorer.

Cuando la fecha del archivo no coincide con hoy, la web enseña un aviso para que no uses datos viejos como si fueran del día.

### Estructura resumida

```json
{
  "meta": {
    "fecha": "2026-12-14",
    "actualizado_texto": "14/12/26, 15:47",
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

Para un mercado de córners o tarjetas, añade las opciones `over`/`under`, una `linea` (por ejemplo 9.5 o 4.5), la familia `corners`/`tarjetas` y la probabilidad del modelo **a mano** en `prob_modelo` (0-1). El motor aplica el multiplicador de riesgo de esa familia.

---

## Actualizar la jornada

### Opción A · Generador automático

```powershell
node scripts/generar-datos.js
node scripts/validar.js
```

El generador:

1. Lee el calendario de ESPN para las ligas configuradas.
2. Empareja cada partido con su página de BetExplorer.
3. Descarga cuotas de 1X2, total, ambos marcan, doble oportunidad (fútbol) o ganador, total y handicap (NBA).
4. Lee clasificaciones y averages de ESPN.
5. Calcula lambdas/márgenes, probabilidades y escribe `data/apuestas-actual.json` y `data/apuestas-YYYY-MM-DD.json`.

Opciones:

```powershell
node scripts/generar-datos.js --fecha=2026-12-14
node scripts/generar-datos.js --limite-eventos=24
node scripts/generar-datos.js --dry
```

Ligas configuradas en `scripts/generar-datos.js`: Premier League, LaLiga, Serie A, Süper Lig, Super League de Grecia, Ligue 2, LaLiga 2, Eerste Divisie y NBA. Puedes añadir más en el array `LIGAS`.

> BetExplorer puede geobloquear o cambiar. Ejecuta el generador **en España/local**. Si falla, la web mantiene el último JSON bueno y no se sobrescribe.

### Opción B · Panel

Abre `/panel.html`:

- Edita eventos, cuotas, modelos, estadísticas y perfiles.
- Añade mercados con los presets (`1x2`, `ou`, `btts`, `dc`, `corners`, `tarjetas`, `custom`).
- Pulsa **Validar** y **Vista previa**.
- Pulsa **Descargar JSON**, guarda el archivo como `data/apuestas-actual.json` y haz commit.

El panel no escribe en el servidor. Guarda un borrador en tu navegador; si recargas, puedes recuperarlo o descartarlo.

### Opción C · Editar el JSON a mano

El archivo es legible. Después de editarlo:

```powershell
node scripts/validar.js
node --test pruebas/engine.test.js
```

---

## Publicar en GitHub y Vercel

### Vercel (recomendado)

1. Crea un repositorio en GitHub y sube **el contenido de esta carpeta** a la raíz (no la carpeta `Apuestas` dentro de otra carpeta).
2. Entra en Vercel → **Add New Project** → importa el repositorio.
3. Framework Preset: **Other**. Build Command: vacío. Output Directory: vacío (raíz).
4. Deploy. Cada `push` a la rama principal vuelve a desplegar.
5. Para actualizar datos: edita el JSON (script o panel), commit y push.

No hace falta backend. La web lee `data/apuestas-actual.json` de forma estática.

### GitHub Pages

También funciona como web estática:

1. Settings → Pages → Build and deployment → **Deploy from a branch** → `main` / `(root)`.
2. El archivo `.nojekyll` ya está incluido.
3. Si usas un dominio propio, no necesitas nada más: el JSON se lee por ruta relativa.

### Variables y rutas

- La app no requiere claves de API.
- El generador usa endpoints públicos de ESPN y BetExplorer. No hay secretos en el repositorio.
- Si publicas el panel, cualquiera puede editarlo en su navegador; no escribe en tu servidor. No pongas datos privados en el JSON.

---

## Automatización (opcional)

Hay dos workflows en `.github/workflows/`:

- **Validar datos**: en cada `push`/PR ejecuta los tests del motor y `scripts/validar.js`. No necesita red.
- **Actualizar jornada (manual)**: `workflow_dispatch` para lanzar el generador desde GitHub y commitear el resultado. Requiere **Settings → Actions → General → Workflow permissions → Read and write permissions**.

> Los runners de GitHub están en EE. UU. y BetExplorer puede bloquearlos o devolver otra geolocalización. Si el workflow falla, ejecuta el generador en local y haz commit. La validación y el despliegue de Vercel no dependen del scraper.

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
├─ panel.html                  Editor de datos
├─ assets/
│  ├─ css/app.css              Sistema visual
│  ├─ css/pagina.css           Interiores, historial y panel
│  ├─ img/favicon.svg          Icono
│  ├─ img/titinho-256.png      Crédito
│  └─ js/
│     ├─ engine.js             Motor puro (navegador y Node)
│     ├─ app.js                Interfaz de la jornada
│     ├─ historial.js          Render del historial
│     └─ panel.js              Editor de datos
├─ data/
│  ├─ apuestas-actual.json     Datos que pinta la web
│  ├─ apuestas-2026-12-14.json Archivo de la jornada
│  └─ historial.json           Días cerrados (empieza vacío)
├─ scripts/
│  ├─ generar-datos.js         ESPN + BetExplorer → JSON
│  └─ validar.js               Validador del JSON y del historial
├─ pruebas/engine.test.js      10 pruebas del motor
├─ .github/workflows/          Validación y actualización manual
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
