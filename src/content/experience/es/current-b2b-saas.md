---
lang: es
translationKey: current-b2b-saas
org: "US B2B SaaS"
title: "Ingeniero de Software Senior"
location: "Remoto"
start: "2025-04"
stack: [TypeScript, Node.js, React, MongoDB, Kafka]
order: 1
---
- Reduje las queries de listas y conteos en las cuentas más grandes (cientos de miles de registros) de unos 15 s a 235 ms, con los mismos resultados (medición propia), y agregué un guard para que un filtro que escanearía demasiado falle de forma visible en vez de mostrar cero resultados.
- Rehíce el consentimiento de mensajería: bajas guardadas por número telefónico, STOP aplicado a todos los que comparten un número y elegibilidad por canal, para que rechazar SMS ya no saque a nadie del email.
- Eliminé un motor de coincidencias heredado después de que su reemplazo salió a producción: un pull request borró decenas de miles de líneas en más de 200 archivos, y ahora hay una alerta si el fallback se sostiene.
- Construí atribución de campañas para que los clientes vean qué campaña produjo una conversión, incluso con links de SMS acortados y en campañas enviadas antes de que existiera el tracking.
- Encontré y corregí bugs de confiabilidad en consumers de Kafka y SQS y en jobs por lotes, partiendo de la observabilidad en producción y no del backlog.
- Trabajo con un agente de código: yo especifico, acoto, reviso y verifico; el agente escribió parte del código y yo respondo por las decisiones de producción. En unos seis meses: más de 200 PRs integrados y más de 350 tickets cerrados (conteo).
