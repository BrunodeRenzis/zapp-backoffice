# Zapp · Backoffice

> Panel de administración de Zapp, el marketplace de servicios del hogar. Lo usa el equipo para moderar la plataforma: usuarios, acreditaciones, denuncias, retiros, pagos y suscripciones Premium. A diferencia de la app, se usa desde la computadora.

**Dirección:** `<completar>`

Comparte la base de datos con la **app** (`zapp-pwa`). En el README de la app está la guía completa para probar Zapp, con todas las cuentas de clientes y profesionales.

---

## 📑 Índice

1. [Guía para probarlo](#-guía-para-probarlo)
   1. [Levantarlo](#1-levantarlo)
   2. [Cuenta de admin](#2-cuenta-de-admin)
   3. [Qué probar](#3-qué-probar)
   4. [A tener en cuenta](#4-a-tener-en-cuenta)
2. [Pantallas](#-pantallas)
3. [Cómo está armado](#-cómo-está-armado)
4. [Notas para desarrollo](#️-notas-para-desarrollo)

---

## 🧭 Guía para probarlo

### 1. Levantarlo

Requiere **Node.js 20.19 o 22.12 en adelante**.

```bash
npm install
npm run dev
```

Se abre en **http://localhost:5174** (la app usa el 5173, así que se pueden tener las dos abiertas a la vez). No hay que configurar nada: el repositorio ya trae el `.env` con la conexión a la misma base que usa la app.

### 2. Cuenta de admin

| Usuario | Contraseña |
|---|---|
| `<completar>` | `<completar>` |

Las cuentas de clientes y profesionales de la app no entran al backoffice: solo las que tienen rol de administrador.

### 3. Qué probar

| # | Qué probar | Dónde | Qué pasa en la app |
|---|---|---|---|
| 1 | Ver el estado de la plataforma | **Resumen** | Muestra lo que hay que atender y los números de usuarios, negocio y acreditaciones. Cada tarjeta lleva a su pantalla. |
| 2 | Aprobar una acreditación | **Validación de perfil y certificaciones** → Lucas Benítez | Lucas (`lucas.benitez@zapp.test`) pasa a verificado y ya puede presupuestar. |
| 3 | Resolver una denuncia | **Denuncias** → «Colocar cerámicos en el baño» (Federico contra Roberto) → liberar el pago al profesional o devolverlo al cliente | Los dos reciben un aviso en la campana, y el pago figura liberado o devuelto. |
| 4 | Transferir un retiro | **Retiros** → un pedido de Martín o de Laura → **marcar como transferido** (con un número de operación cualquiera) | El profesional lo ve transferido en **Mis ganancias** y recibe un aviso. |
| 5 | Bloquear o desbloquear un usuario | **Usuarios** → Tomás Ibarra (ya está bloqueado) | Bloqueado, la app le cierra la sesión y le muestra el motivo al ingresar. |
| 6 | Ver lo que gana Zapp | **Pagos y comisiones** | Pagos de trabajos, comisiones por período y reembolsos. Desde acá también se cambia la comisión. |
| 7 | Ver las suscripciones | **Premium** | Activas, canceladas y vencidas, y lo cobrado en el mes. |

### 4. A tener en cuenta

- **Misma base que la app:** lo que se resuelve acá se ve en la app al momento. Como la base tiene datos de demo, lo que se haga queda guardado; el equipo la vuelve a cargar antes de cada presentación.
- **Retiros:** la transferencia se hace por fuera; acá solo se marca como hecha.
- **Reembolsos:** se hacen en MercadoPago, que está en modo prueba (no se mueve plata real).
- **Registro de acciones:** cada acción de un admin queda guardada con quién la hizo.
- **Administradores:** esa pantalla solo la ve un super admin, que es quien da o saca el acceso al backoffice.

---

## 🖥️ Pantallas

| Pantalla | Qué se hace |
|---|---|
| **Resumen** | Lo que hay que atender (denuncias, retiros, reembolsos pendientes) y los números de usuarios, negocio y acreditaciones. |
| **Usuarios** | Lista con filtros por rol, estado y última conexión. En el detalle se bloquea o desbloquea con un motivo que el usuario ve. |
| **Validación de perfil y certificaciones** | Aprobar, dejar en proceso o rechazar perfiles, y aprobar o rechazar cada acreditación. Las vencidas se marcan y, al aprobar la renovada, el perfil se vuelve a verificar. |
| **Denuncias** | Una fila por trabajo, con la denuncia del cliente y la versión del profesional. Si hay pago en garantía se decide liberarlo o devolverlo; si no, desestimar o bloquear. |
| **Retiros** | Copiar el CVU o alias, marcar como transferido (con el n.º de operación) o rechazar con motivo. |
| **Pagos y comisiones** | Pagos de trabajos y lo que gana Zapp por período, reembolsos pendientes con su reintento y la comisión del plan gratis y del Premium. |
| **Premium** | Suscripciones vigentes, canceladas y vencidas, y lo cobrado en el mes. |
| **Administradores** | Solo para super admin: dar de alta admins por email (con una invitación si no tienen cuenta) y sacarles el acceso. |

---

## 🧩 Cómo está armado

- Vue 3, TypeScript, Pinia, Vue Router y Tailwind CSS, con Vite. Usa los mismos colores, tipografías e íconos que la app.
- Se conecta a la misma base de Supabase que la app. Solo entra quien tiene rol de admin vigente; si no lo tiene, se le cierra la sesión.
- Dos acciones pasan por funciones del servidor: el **reembolso** en MercadoPago (`refund-job-payment`) y el **alta de admins** (`create-admin`).

---

## 🛠️ Notas para desarrollo

```bash
npm run build      # chequea los tipos y arma el sitio en dist/
npm run preview    # sirve lo armado en dist/
```

| Variable | Para qué |
|---|---|
| `VITE_SUPABASE_URL` | Dirección del proyecto de Supabase. |
| `VITE_SUPABASE_ANON_KEY` | Clave pública del proyecto. Lo que puede hacer cada admin lo deciden las reglas de la base, no esta clave. |

Ya vienen en `.env`. Para apuntar a otro proyecto de Supabase, ponerlas en un `.env.local`, que pisa al `.env` y no se sube al repositorio.

**Publicarlo:** en Vercel, `vercel.json` manda todas las rutas a `index.html`. Para las invitaciones de admins, la dirección `…/set-password` del backoffice publicado tiene que estar en Supabase → Authentication → URL Configuration → Redirect URLs.

**Dónde está cada cosa**

- `src/views/`: una pantalla por archivo (`DashboardView` es el Resumen).
- `src/components/`: piezas compartidas (menú, ventanas de confirmación, botones, íconos, tarjetas).
- `src/composables/`: lógica reutilizable (denuncias, registro de acciones, formatos, avisos).
- `src/stores/auth.store.ts`: sesión y roles del admin.
- `src/router/index.ts`: las rutas y quién puede entrar a cada una.
- `src/assets/iconos/`: los íconos, un archivo SVG por ícono y color.

**Créditos:** íconos basados en [Lucide](https://lucide.dev) (licencia ISC); tipografías Montserrat y Arvo, de Google Fonts (licencia SIL Open Font License).

---

*Proyecto académico — Da Vinci. Marketplace Zapp (app, backoffice y landing). Bruno de Renzis - Axel Ian Cuz - Ricardo Farizano - Santiago Altamirano*
