# CrewDesk — instrucciones para Claude

CrewDesk es una **web app (PWA)** para organizar la convivencia: calendario, lista de la compra e hijos/embarazo, compartidos en pareja. Cada grupo se llama **CrewDesk**. Se publica en Vercel y la usan el usuario y su pareja desde el iPhone (añadida a la pantalla de inicio).

Antes de cualquier tarea, lee `docs/analisis-funcional.md` (el qué) y `docs/documento-tecnico.md` (el cómo). Si algo no está definido ahí, **pregunta al usuario antes de inventar**: él toma las decisiones de producto.

## Stack

- Web: Vite + React 19 + TypeScript estricto + React Router, en la raíz del repo (`src/`). PWA con `vite-plugin-pwa` (service worker propio en `src/sw.ts`).
- Backend: Firebase con el SDK web (`firebase/*`): Auth (email y contraseña), Firestore con caché offline, Cloud Messaging (web push).
- Cloud Functions en `functions/` (TypeScript, se empaquetan con esbuild): avisos inmediatos y programados cada 5 minutos. Requieren el plan Blaze.
- Fechas: `date-fns-tz`, zona `Europe/Madrid`. Las fechas que escribe el usuario se guardan como texto de pared (`"YYYY-MM-DDTHH:mm"`).
- Repetición de eventos: motor propio en `src/lib/recurrence.ts`, compartido con las funciones. Tiene tests.
- Textos en español, directamente en los componentes (no hay i18n: solo hay un idioma).

## Firebase

| Project ID | Uso |
| --- | --- |
| `crewdesk-e374b` | El que usa la app (web y funciones). |
| `crewdesk-b2e9d` | Reservado, sin uso por ahora. |

Despliegue de reglas, índices y funciones: `npx firebase-tools deploy --only firestore,functions --project crewdesk-e374b` (ver README).

## Comandos

- `npm run dev`: servidor local contra Firebase real.
- `npm run demo`: servidor local con Firebase simulado en memoria (`src/demo/`), para probar sin conexión. Nunca se usa en producción.
- `npm test`: tests (Vitest). `npm run build`: comprobación de tipos y build.
- `npm --prefix functions run build`: empaqueta las funciones.

## Normas

- Código, nombres de variables y commits en inglés. Textos visibles en español.
- Un CrewDesk se llama `group` en el código (`groups/{groupId}`).
- Importes siempre en céntimos (enteros). Nunca `float` para dinero.
- Puntos de tareas: 4 niveles fijos → `effort: 1|2|3|4` = 1, 2, 3, 5 puntos. Cubrir un turno: +1 punto.
- Tests obligatorios para la lógica de puntos, asignación de turnos, deudas y repetición de eventos.
- Cualquier cambio en `firestore.rules` se repasa con cuidado: es lo único que protege los datos.
- Trabajar en ramas por tarea (`feat/...`, `fix/...`) y abrir PR; no hacer push directo a `main`.
- No hacer commit, push ni abrir PR hasta que el usuario lo pida: se acumulan los cambios en local y se sube todo junto en un único PR, para que solo tenga que mergear una vez.
- Usuario: no es programador. Explícale en español y en lenguaje llano qué has hecho y cómo probarlo.

## Entorno del usuario

- PC con Windows. Él y su pareja usan iPhone. Repo: `broyo32/crewdesk`. Despliegue web: Vercel (plan Hobby).
