---
title: "La ficha de tienda y las revisiones de ASO como código en el repo"
seoTitle: "Ficha de tienda y ASO como código"
description: "Cómo guardo la ficha de App Store y Play de Egala como archivos de texto con un script de longitudes, respuestas de privacidad y capturas generadas."
lang: es
translationKey: store-listing-as-code
pubDate: 2026-12-13
tags: [aso, expo, tooling, localization]
caseStudy: es/egala
---

Guardo la ficha de tienda de Egala como archivos de texto en el repo, un archivo por campo y por idioma, con un script que falla cuando algún campo excede su límite. Apple cuenta el campo de keywords en bytes y todos los demás en caracteres, y el script codifica esa diferencia para no enterarme en el formulario de envío.

Aquí van la estructura, la revisión y lo que el repo no hace.

## Por qué archivos y no la consola

Los formularios de App Store Connect y Play Console son un mal lugar para guardar texto. No hay diff, no hay revisión y no queda registro de por qué se cambió una keyword. Además el mismo texto se necesita en varios lugares: la app, el sitio y tres campos de tienda.

Por eso la ficha vive junto al código:

```txt
store/
  apple/es-MX/    name, subtitle, keywords, promotional_text, description
  apple/en-GB/    los mismos cinco archivos
  play/es-419/    title, short_description, full_description
  screenshots/    las imágenes, en el orden de subida
  privacy-answers.md
  check.mjs
```

`es-MX` también sirve al resto de Latinoamérica. `en-GB` existe porque la tienda mexicana de Apple también lee la ficha en inglés (Reino Unido). Google Play usa `es-419`.

El nombre de la app no se escribe en cada archivo. Un marcador `{{name}}` se reemplaza desde un solo `brand.json`, así que renombrar es una sola edición, y el script acepta un nombre de prueba en la línea de comandos para probar longitudes antes de comprometerme con él.

## La revisión

Los límites son los que publican las tiendas: nombre 30, subtítulo 30, keywords 100 bytes, texto promocional 170, descripción 4000, y en Play un título de 30, una descripción corta de 80 y una completa de 4000. Una versión simplificada del script:

```js
// Simplificado de la revisión de longitudes del repo.
import { readFileSync } from "node:fs";

const chars = (text) => [...text].length;
const bytes = (text) => Buffer.byteLength(text);

const FIELDS = [
  ["apple/es-MX/subtitle.txt", 30, chars],
  ["apple/es-MX/keywords.txt", 100, bytes], // Apple las cuenta en bytes
  ["play/es-419/short_description.txt", 80, chars],
];

let failures = 0;
for (const [path, limit, measure] of FIELDS) {
  const size = measure(readFileSync(path, "utf8").trim().replaceAll("{{name}}", name));
  if (size > limit) failures += 1;
  console.log(`${size > limit ? "OVER" : "ok  "} ${size}/${limit} ${path}`);
}
process.exitCode = failures ? 1 : 0;
```

Contar bytes importa en español. Una letra con acento ocupa dos bytes en UTF-8, así que una lista de keywords que parece de 95 caracteres puede pasarse de 100.

Hoy la corrida real marca 98 de 100 para las keywords en español y 162 de 170 para el texto promocional. Los números cambian cada vez que edito un campo, y una corrida que falla es la señal para recortar.

## Decisiones que quedan por escrito

Como los archivos están versionados, el razonamiento queda en el historial de commits y en el README que los acompaña:

- **Nunca poner el nombre de otra app en un campo de tienda.** Apple lo rechaza, así que la investigación de keywords no puede apoyarse en nombres de la competencia.
- **Un título de lanzamiento y otro posterior.** El README dice lanzar con un título simple y cambiar al nombre más un descriptor cuando la app tenga algunas calificaciones, porque en la tienda mexicana buena parte de los primeros resultados tiene muy pocas. Es mi lectura de lo que vi, no una ley medida.
- **Cambiar keywords es un commit.** Uno de ellos sustituyó el nombre de la categoría por "50 30 20" en las keywords y agregó "control de gastos" y "gastos compartidos" en Play. El mensaje del commit dice qué cambió y el diff muestra las palabras exactas.

## Las respuestas de privacidad como archivo

Las tiendas preguntan qué datos recolecta la app. Mantengo `privacy-answers.md`: una fila por cada cosa que sale del teléfono, con la respuesta para el formulario App Privacy de Apple y la de Data safety de Google lado a lado. El archivo dice que debe cambiar junto con el aviso de privacidad del sitio, porque una función que empieza a enviar algo nuevo cambia ambos.

Cada fila dice qué sale del teléfono, cuándo y bajo qué ajuste. Algunas salen solo con consentimiento, como el id aleatorio de instalación bajo el ajuste de datos de uso, o la dirección de respuesta de los comentarios, que sale solo si la persona la escribe.

## Capturas de la app real

Las capturas salen de la app corriendo en el simulador de iOS con datos inventados en español, y luego llevan una banda de texto con los colores de la propia app. El README lista cada archivo con su pantalla y su texto, en el orden de subida.

Hay un hueco que digo abiertamente. Las capturas de teléfono para Play no están hechas, porque esta Mac no tiene emulador de Android y las capturas de iOS no deben pasar por las de Android. Saldrán de la build de prueba cerrada en un teléfono. La ficha del repo lo dice.

## Lo que esto no hace

- Solo revisa longitudes. No clasifica keywords, no sigue posiciones ni mide conversión.
- Corre cuando yo lo corro. Todavía no es un paso de pre-commit ni de CI.
- No detecta una keyword que repite una palabra que ya está en el nombre o el subtítulo.

## Qué haría distinto

Conectaría la revisión a CI desde el primer commit, porque una revisión que nadie está obligado a correr es una sugerencia. Agregaría la revisión de palabras repetidas, ya que el nombre y el subtítulo ya se indexan y una palabra repetida desperdicia bytes en un campo de 100. Y sacaría las capturas de Android antes, desde una build real, en lugar de dejar el último recurso de la tienda para el final.

La app, el diseño de la sincronización y el resto del repo están en el [caso de estudio de Egala](/es/work/egala/).
