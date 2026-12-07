# MDReader

Lector y editor de archivos Markdown de escritorio. Permite editar un documento en modo Visual o directamente en Código, abrir archivos arrastrándolos a la ventana y guardar sobre el archivo original.

Admite CommonMark y tablas de GitHub Flavored Markdown. La interfaz está disponible en español e inglés, con estilos claro, oscuro y del sistema.

## Desarrollo

Con Node.js y npm instalados, ejecuta estos comandos desde la raíz del proyecto:

```sh
npm ci
npm start
```

- `npm run test:desktop` ejecuta las pruebas de la aplicación con Electron.
- `npm run package` genera los paquetes de la plataforma actual en `release/MDReader/<versión>/`.

La versión de escritorio se ha probado en Windows x64. La configuración de empaquetado incluye objetivos para macOS y Linux, pendientes de verificar.

## Licencia

Copyright © 2026 PabloCM.

MDReader se distribuye bajo la [GNU General Public License, versión 3](LICENSE), sin garantía. Las dependencias conservan sus licencias respectivas.
