# CrewDesk

Web app para organizar la convivencia en pareja: **calendario compartido** (con emoticonos, repeticiones y avisos), **lista de la compra** e **hijos y embarazo**. Cada grupo es un **CrewDesk**.

- Producto y diseño: [`docs/`](docs/README.md)
- Normas para Claude: [`CLAUDE.md`](CLAUDE.md)

## Cómo se publica (una sola vez)

### 1. Firebase (proyecto `crewdesk-e374b`)

1. **Authentication** → Método de inicio de sesión → activar **Correo electrónico/contraseña**.
2. **Firestore Database** → crear base de datos (ubicación `europe-west1`, modo producción).
3. **Cloud Messaging** → Configuración del proyecto → pestaña *Cloud Messaging* → *Certificados push web* → **Generar par de claves**. Esa clave pública es la `VAPID`.
4. Pasar al plan **Blaze** (Uso y facturación → Modificar plan) y poner una **alerta de presupuesto** de 1 €. Con dos usuarios el coste esperado es 0 €.

### 2. Vercel

1. vercel.com → *Add New → Project* → importar el repositorio `broyo32/crewdesk`.
2. Deja todo por defecto (Vercel detecta Vite) y pulsa **Deploy**.
3. Cuando termine, en Firebase → Authentication → Configuración → **Dominios autorizados**, añade el dominio que te dé Vercel (por ejemplo `crewdesk.vercel.app`).

Cada vez que se fusione un cambio en `main`, Vercel publica la nueva versión solo.

### 3. Reglas de seguridad y funciones de avisos

Desde el PC con Windows (hace falta [Node.js LTS](https://nodejs.org)):

1. En GitHub, botón verde **Code → Download ZIP**, y descomprímelo.
2. Abre PowerShell dentro de la carpeta y ejecuta:

```powershell
npm install --prefix functions
npx firebase-tools login
npx firebase-tools deploy --only firestore,functions --project crewdesk-e374b
```

Hay que repetir el paso 3 solo cuando cambien `firestore.rules`, `firestore.indexes.json` o `functions/`.

## En el iPhone

1. Abre la web en **Safari**.
2. Botón **Compartir → Añadir a pantalla de inicio**.
3. Abre CrewDesk desde ese icono, entra y pulsa **Activar avisos**.

Sin el paso 2, iOS no permite notificaciones en webs.

## Desarrollo

```bash
npm install
npm run demo     # app con datos simulados en memoria, sin Firebase
npm test         # tests de la repetición de eventos
npm run build    # tipos + build de producción
```
