---
title: "Borrar el motor viejo es parte del lanzamiento"
description: "Un lanzamiento no termina hasta que la ruta vieja desaparece. Cómo detuve el motor legacy, serví el nuevo en cada lectura y retiré el flag."
lang: es
translationKey: deleting-the-old-engine-is-part-of-the-launch
pubDate: 2026-12-13
tags: [legacy-code, migrations, reliability, feature-flags]
caseStudy: es/one-engine-not-two
---

Un lanzamiento no termina cuando el sistema nuevo recibe tráfico. Termina cuando el viejo ya no existe: detenido, borrado, sin sus datos y sin su flag. Mientras tanto mantienes dos sistemas y le dices uno.

Lo hice después de lanzar un motor de matching nuevo. Detuve el motor de matching legacy, serví el nuevo en cada lectura, borré los datos viejos de batch tracking, retiré el flag de rollout y agregué una alerta por fallback sostenido. Un solo pull request quitó decenas de miles de líneas en más de 200 archivos (conteo). La historia completa está en el caso de estudio, [Un motor en lugar de dos](/es/work/one-engine-not-two/). Este artículo trata del razonamiento.

## Por qué sobrevive la ruta vieja

Nadie decide mantener dos motores. Pasa porque cada paso hacia borrar uno tiene una razón para esperar.

- El lanzamiento consumió toda la atención.
- La ruta vieja es "el rollback".
- Borrar código se siente más arriesgado que dejarlo, así que dejarlo gana todas las reuniones.
- El costo de mantenerla está repartido: una revisión un poco más lenta aquí, un poco más de tiempo de pruebas allá.

El costo de borrar se concentra en un solo momento. Por eso el motor viejo sigue vivo. El costo de mantenerlo es mayor, pero nadie lo ve en un solo día.

## Qué hice, en orden

El orden es lo importante. Cada paso deja el sistema funcionando y me da la oportunidad de parar.

1. **Detener el motor viejo.** Hazlo antes de borrar nada. Si algo todavía depende de él, lo descubres mientras el código y los datos siguen ahí.
2. **Servir el motor nuevo en cada lectura.** Este paso crea el "un solo motor". Ninguna lectura elige ya entre dos rutas.
3. **Borrar los datos del motor viejo.** El mío tenía colecciones de batch tracking. Sin nada que escribiera en ellas ni leyera de ellas, solo eran un pasivo.
4. **Retirar el flag de rollout.** Un flag con una sola rama viva es una trampa. Alguien lo va a cambiar después y va a esperar un efecto.
5. **Alertar por fallback sostenido.** Esta es una versión simplificada de la idea.

```ts
// Simplificado: contar fallbacks en una ventana y alertar solo si se sostienen.
type Window = { start: number; fallbacks: number; total: number };

function shouldAlert(w: Window, minRequests: number, maxRatio: number): boolean {
  if (w.total < minRequests) return false; // poco tráfico para juzgar
  return w.fallbacks / w.total > maxRatio;
}
```

Un fallback aislado es normal. Uno sostenido es la señal. La condición `minRequests` evita que una hora tranquila despierte a alguien.

## Por qué no dejar el motor viejo como rollback

No lo dejé, por dos razones.

Primera: un rollback solo es real si funciona. Un motor que nadie ejecuta, alimentado por datos que nadie mantiene, se desvía. Cuando lo necesitas, ya es un sistema distinto del que recuerdas.

Segunda: la seguridad que da es sobre todo psicológica. Lo que de verdad te protege es una ventana de operación solo con la ruta nueva, más una alerta que te avise cuando la ruta nueva está batallando. Quería esa ventana antes de dar la migración por terminada.

## Un solo pull request grande

El cambio que borró era grande y lo mantuve como uno. Partirlo en muchos pull requests pequeños habría dejado el código en estados a medio quitar, con código que parecía vivo y no lo estaba.

Un cambio que quita un concepto es más fácil de revisar que muchos que quitan cada uno un fragmento. La pregunta de revisión no es "¿cada línea eliminada estaba mal?". Es "¿qué queda y algo sigue llamando a lo que quité?". Buscar referencias y correr la suite de pruebas responde eso mejor que leer el diff línea por línea.

## El mismo hábito, en otros lados

Borrar la ruta vieja va junto con otros hábitos de confiabilidad que intento aplicar igual.

- **Empezar desde producción.** Varios de mis tickets de confiabilidad salieron de la observabilidad en producción, no de un backlog: ciclos de mensajes con esquema inválido que reintentaban el mismo mensaje malo, y un consumer que confirmaba el offset de mensajes que nunca había procesado, así que se perdían sin dejar rastro.
- **Cercar el arreglo.** Después del arreglo viene el índice, la guarda o la alerta que lo mantiene arreglado.
- **Colapsar duplicados con la base de datos.** Cuando había registros duplicados, agregué unique indexes y una migración que reapuntaba los registros dependientes antes de borrar a los perdedores. Primero hice un dry run en producción y revisé cada elección de sobreviviente.

Ninguno es ingenioso. Son la parte aburrida de terminar un cambio.

## Qué haría distinto

Planearía el borrado antes del lanzamiento, no después. La lista era obvia a posteriori: el motor, sus datos, su flag. Si hubiera sido un ticket con responsable y fecha objetivo desde el día del lanzamiento, los dos motores habrían convivido menos tiempo.

También escribiría de antemano los criterios de salida de la ventana de solo motor nuevo: qué significa "limpio", cuánto tiempo, y sobre qué debe mantenerse en silencio la alerta. Una definición escrita haría la decisión más rápida y más fácil de defender.

Y para cualquier cosa con un flag, pondría el retiro en el mismo plan que la creación del flag. Un flag es un préstamo. La fecha de pago debe existir desde el día en que se introduce.

El caso de estudio tiene la secuencia y mi parte en ella: [Un motor en lugar de dos](/es/work/one-engine-not-two/).
