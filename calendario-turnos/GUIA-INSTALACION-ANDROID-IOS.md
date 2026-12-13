# Guía de Instalación y Compartición — CIRCUITMINE Calendario de Turnos MX

Se crearon **dos aplicaciones independientes** con la paleta oficial de **CIRCUITMINE** (`#1d232c`, `#28303c`, `#d98a5f`, `#2eaee6`, `#22c55e`):

1. **`android-app/`** — App Android (estilo Material 3 + PWA instalable + configuración Capacitor para compilar `.apk`).
2. **`ios-app/`** — App iOS para iPhone / iPad (estilo Apple translúcido + PWA instalable + configuración Xcode/Capacitor).

> **Nota técnica importante sobre iPhone (iOS):**
> Los teléfonos iPhone **no admiten archivos `.apk`** (ese formato es exclusivo de Android; iOS usa instalación vía **App Store / TestFlight** o **PWA desde Safari**). Por eso la forma más práctica y gratuita de compartir e instalar en ambos teléfonos con ícono en pantalla y funcionamiento sin internet es publicarla como **PWA**, o enviar las versiones portables de un solo archivo.

---

## Opción 1 (Recomendada): Instalar como App con ícono en Android e iPhone (Gratis, 2 minutos)

Para que Chrome (Android) y Safari (iPhone) muestren la opción **"Instalar / Agregar a pantalla de inicio"**, la carpeta debe abrirse desde un enlace **HTTPS**. Puedes publicarla gratis en segundos:

1. Entra a **Netlify Drop** (`https://app.netlify.com/drop`) o **GitHub Pages**.
2. Arrastra la carpeta completa `calendario-turnos` (o por separado `android-app` e `ios-app`).
3. Comparte el enlace HTTPS por WhatsApp con tu unidad de trabajo:
   - **En Android (Chrome):** Abre `<tu-enlace>/android-app/` → toca el banner **"Instalar"** o el menú `⋮` → **"Instalar aplicación"**.
   - **En iPhone (Safari):** Abre `<tu-enlace>/ios-app/` → toca el botón **Compartir (`□↑`)** → **"Agregar a pantalla de inicio"** → **Agregar**.

Una vez instalada, ambas aplicaciones guardan los datos en el teléfono y **funcionan 100% sin conexión a internet**.

---

## Opción 2: Compartir directo por WhatsApp sin internet ni servidor (Archivo Portable)

Dentro de cada carpeta se generaron dos archivos listos que no dependen de ningún servidor:

- Android: `android-app/CalendarioTurnos-Android.html`
- iOS: `ios-app/CalendarioTurnos-iOS.html`

Puedes enviarlos directo por WhatsApp o correo y abrirlos en el celular (en Android con Chrome/HTML Viewer, en iPhone guardándolo en Archivos/Safari).

---

## Opción 3: Compilar un archivo `.apk` instalable real para Android

Esta PC no tiene instalados **Node.js**, **Java JDK** ni **Android SDK**, por lo que no se puede compilar el binario `.apk` localmente sin instalar esos paquetes. Tienes dos rutas listas:

### Ruta A (Sin instalar nada en tu PC — en la nube gratis con GitHub Actions)
1. Sube esta carpeta a un repositorio de GitHub.
2. Copia el archivo `android-app/native-apk/github-workflow-build-apk.yml` dentro de `.github/workflows/build-apk.yml`.
3. En la pestaña **Actions** de GitHub, ejecuta el workflow **"Compilar APK Android (CIRCUITMINE Turnos MX)"**.
4. Al terminar (~2 minutos), descarga el artefacto `CIRCUITMINE-Turnos-Android-APK` con el archivo `app-debug.apk`.

### Ruta B (Localmente en tu PC)
Si instalas **Node.js LTS** y **Android Studio (Android SDK)**, ejecuta en PowerShell:
```powershell
.\android-app\native-apk\build-apk.ps1
```
El archivo quedará generado en `android-app\CIRCUITMINE-Turnos-Android.apk`.

---

## Funciones incluidas en ambas apps

- **Vista mensual completa** con navegación rápida por mes/año y botón **Hoy**.
- **Días festivos oficiales de México (LFT Art. 74)** sincronizados automáticamente para cualquier año (incluyendo puente del 1er lunes de feb, 3er lunes de mar, 1 de oct cada 6 años, 3er lunes de nov, etc.) + opción para mostrar días conmemorativos (Jueves/Viernes Santo, 5 mayo, 10 mayo, 2 nov, 12 dic).
- **Aviso automático de salario triple** cuando tu turno cae en día festivo oficial LFT.
- **Turnos A, B y C** con colores distintivos (**A = Cian**, **B = Cobre**, **C = Verde**) y horario **7 a 7** claramente diferenciado (**☀ Día 07:00–19:00** y **☾ Noche 19:00–07:00**).
- **Rutinas flexibles:** `5×2`, `4×3`, `4×2`, `7×7`, `14×7`, `14×14`, `10×4`, `6×1` o personalizada, con modos fijo, rotación A→B→C, alternado por ciclo, mixto dentro del ciclo o secuencia libre día por día.
- **Modo Marcar Rápido** + editor individual por día (Descanso, Vacaciones, Permiso, Tiempo Extra, Notas).
- **Exportar imagen PNG del mes** lista para compartir por WhatsApp, **Imprimir/PDF** y **Respaldo `.json`**.
