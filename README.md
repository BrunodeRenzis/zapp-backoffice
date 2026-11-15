# Zapp · Backoffice

Panel de administración de Zapp, el marketplace de oficios. Lo usa el equipo para moderar la
plataforma: usuarios, acreditaciones, denuncias, retiros, pagos y suscripciones Premium.

Comparte la base de datos Supabase con la app (repositorio `zapp-pwa`), que es donde están el
esquema, los scripts SQL y las funciones. Hecho con Vue 3, TypeScript, Pinia, Vue Router,
Tailwind CSS 4 y Vite, con los mismos colores, tipografías e íconos que la app.

## Cómo correrlo

Requiere Node 20.19 o 22.12 en adelante (lo pide Vite 8).

```bash
npm install
npm run dev       # http://localhost:5174 (la app usa el 5173)
npm run build     # chequea los tipos y arma el sitio en dist/
npm run preview   # sirve lo armado en dist/
```

## Variables de entorno

Van en un archivo `.env` (no se sube al repo). Son las mismas de la app.

| Variable | Para qué |
|---|---|
| `VITE_SUPABASE_URL` | Dirección del proyecto de Supabase. |
| `VITE_SUPABASE_ANON_KEY` | Clave pública (anon) del proyecto. Lo que puede hacer cada admin lo deciden las policies y funciones de la base, no esta clave. |

La sesión se guarda con otro nombre que la de la app (`zapp-admin-auth`), así se pueden tener
las dos abiertas en `localhost` sin que una cierre la otra.

## Quién puede entrar

Cualquiera con un rol `admin` o `super_admin` vigente en la tabla `user_roles` (con
`expires_at` vacío o en el futuro). Si alguien sin ese rol inicia sesión, se lo rechaza y se
cierra la sesión.

Los admins los da de alta un `super_admin` desde **Administradores**, con el email:

- Si ya tiene cuenta (en la app o como admin), se le da el rol de admin.
- Si no, se crea la cuenta y le llega un mail de invitación. El link abre **Creá tu contraseña**
  (`/set-password`) y, al guardarla, entra al backoffice. No necesita cuenta en la app.
- Mientras no entre por primera vez, figura con **Invitación pendiente**. Si el link venció, se
  vuelve a cargar el mismo email y le llega otro.

Lo hace la función `create-admin`, que solo acepta pedidos de un `super_admin` vigente.

## Qué necesita en la base

Además del esquema de la app, estos scripts de `zapp-pwa/supabase/sql`:

- `15_resolver_denuncias.sql`: lectura de trabajos y pagos para admins y la función para liberar o devolver el pago de un trabajo denunciado.
- `16_retiros_backoffice.sql`: lectura de los pedidos de retiro y la función para marcarlos transferidos o rechazarlos.
- `18_pagos_y_premium_backoffice.sql`: lectura de suscripciones, pagos Premium y planes, y la función para cambiar la comisión.
- `22_admins_solo_super_admin.sql`: solo un super admin da o saca el rol de admin, y marca las invitaciones pendientes. Se corre después de desplegar `create-admin`.
- `17_avisos_en_la_app.sql`: no lo usa el backoffice, pero sin él los avisos que se mandan desde acá (denuncia resuelta, retiro rechazado) no aparecen en la campana de la app.

Y estas funciones de `zapp-pwa/supabase/functions` desplegadas:

- `refund-job-payment`: hace el reembolso en MercadoPago cuando se devuelve un pago.
- `create-admin`: da de alta a los admins (ver arriba).

Para las invitaciones, en Supabase → Authentication → URL Configuration → Redirect URLs tiene
que estar la dirección de **Creá tu contraseña**: `http://localhost:5174/set-password` en
desarrollo y la del backoffice publicado. Si no está, el link del mail lleva a la Site URL (la app).

## Publicarlo

En Vercel, `vercel.json` manda todas las rutas a `index.html`. Sin eso, entrar directo a una
dirección como `/set-password` (el link del mail) o recargar dentro de una pantalla da 404.

## Pantallas

| Pantalla | Qué se hace |
|---|---|
| **Resumen** | Lo que hay que atender (denuncias, retiros, reembolsos pendientes) y los números de usuarios, negocio y acreditaciones. Cada tarjeta lleva a su pantalla. |
| **Usuarios** | Lista con filtros por rol, estado y última conexión. En el detalle se bloquea o desbloquea con un motivo que el usuario ve. |
| **Validación de perfil y certificaciones** | Aprobar, dejar en proceso o rechazar perfiles, y aprobar o rechazar cada certificación. Las vencidas se marcan y, al aprobar la renovada, el perfil se vuelve a verificar. |
| **Denuncias** | Una fila por trabajo, con la denuncia del cliente y la versión del profesional. Si hay pago en garantía se decide liberarlo o devolverlo; si no, desestimar o bloquear. |
| **Retiros** | Copiar el CVU o alias, marcar como transferido (con el n.º de operación) o rechazar con motivo. |
| **Pagos y comisiones** | Pagos de trabajos y lo que gana Zapp por período, reembolsos pendientes con su reintento y la comisión del plan gratis y del Premium. |
| **Premium** | Suscripciones vigentes, canceladas y vencidas, y lo cobrado en el mes. |
| **Administradores** | Solo para `super_admin`: dar de alta admins por email (con invitación si no tienen cuenta) y sacarles el rol. |

Cada acción de un admin (bloquear o desbloquear, revisar perfiles y certificaciones, resolver
denuncias y retiros, reintentar reembolsos, cambiar la comisión, dar o sacar el rol de admin)
queda registrada en `admin_audit_log`, con quién la hizo.

## Dónde está cada cosa

- `src/views/`: una pantalla por archivo (`DashboardView` es el Resumen).
- `src/components/`: piezas compartidas: `AdminLayout` (menú y contenido), `AppDialog` (ventanas de confirmación), `AppButton`, `AppIcon`, `StatCard` (tarjetas del Resumen y Premium), etc.
- `src/composables/`: lógica reutilizable: denuncias por trabajo (`useJobReports`), auditoría (`useAudit`), formatos de fecha y plata (`useFormatters`) y avisos (`useToast`).
- `src/stores/auth.store.ts`: sesión y roles del admin.
- `src/router/index.ts`: las rutas, el título de cada pestaña y quién puede entrar a cada una.
- `src/lib/supabase.ts`: el cliente de Supabase.
- `src/types/database.ts`: los tipos de las tablas que se usan.
- `src/style.css`: colores, tipografías y estilos generales.
- `src/assets/iconos/`: los íconos, un archivo SVG por ícono y color (`flag-azul-acero.svg`,
  `check-blanco.svg`…). Se usan con `<AppIcon name="flag" color="azul-acero" />`. Para sumar
  uno: agregar el archivo con ese nombre y el nombre o el color en `src/utils/icons.ts`.
- `src/assets/logo-zapp.svg`: el logo. El ícono de la pestaña es `public/favicon.svg`.

## Créditos

- Íconos: trazos basados en [Lucide](https://lucide.dev) (licencia ISC), los mismos que usa la app.
- Tipografías: [Montserrat](https://fonts.google.com/specimen/Montserrat) y [Arvo](https://fonts.google.com/specimen/Arvo), de Google Fonts (licencia SIL Open Font License).
