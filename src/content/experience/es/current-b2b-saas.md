---
lang: es
translationKey: current-b2b-saas
org: "SaaS B2B de EE. UU."
title: "Ingeniero de software senior"
location: "Remoto"
start: "2025-04"
stack: [TypeScript, Node.js, React, MongoDB, Kafka]
order: 1
---
- Reduje las queries de listas y conteos con filtro «contiene» en las cuentas más grandes de unos 15 s a 235 ms, con resultados idénticos, y agregué un guard para que un filtro que escanearía demasiado falle de forma visible en vez de mostrar cero resultados.
- Rehíce el consentimiento de mensajería: opt-outs guardados por número telefónico, STOP aplicado a todos los que comparten un número y elegibilidad por canal, para que rechazar SMS ya no saque a nadie del email.
- Eliminé un motor heredado en un solo pull request revisado, después de que su reemplazo salió a producción, y quedó una sola ruta de lectura que mantener.
- Construí atribución de campañas para que los clientes vean qué campaña produjo una conversión, incluso con links de SMS acortados y en campañas enviadas antes de que existiera el tracking.
- Mejoré la confiabilidad de consumers basados en eventos y de jobs por lotes, partiendo de la observabilidad en producción y no del backlog.
