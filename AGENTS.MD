# Instrucciones del proyecto

## Objetivo

Crear MDReader, un lector y editor de archivos Markdown (.md) para Windows, Linux y macOS, con posibilidad de adaptación futura a iPad, iPhone y Android.

## Alcance confirmado

- Abrir, leer y editar archivos Markdown.
- Crear un documento nuevo y elegir su ruta al guardarlo por primera vez.
- Ofrecer dos pestañas: `Código` para ver y editar el Markdown en texto, y `Visual` para editarlo con formato visual.
- Al abrir un archivo `.md` desde el sistema operativo con esta aplicación, cargar ese archivo automáticamente.
- Permitir abrir un archivo Markdown al arrastrarlo y soltarlo en cualquiera de las dos pestañas. Aplicar el aviso de cambios sin guardar antes de sustituir el documento.
- Permitir guardar los cambios en el mismo archivo desde cualquiera de las dos pestañas.
- Dar prioridad a una interfaz sencilla y cuidada.
- Mantener los botones compactos, con esquinas poco redondeadas. Usar una hoja con la M y la flecha como icono de documento en las asociaciones de Markdown que admitan iconos propios.
- Usar el espacio de la ventana para el documento. Mantener las pestañas centradas abajo y revelar los comandos directos de formato a sus lados por ratón o teclado. En ventanas estrechas, ajustar los botones en varias filas.
- En Windows, colocar Archivo, Edición y Ayuda en la barra de título a la altura de los botones nativos. Reservar el espacio de los controles del sistema y dejar una zona para arrastrar la ventana. Los comandos de edición actúan sobre la pestaña activa. Ayuda incluye los atajos y «Acerca de MDReader» con la versión del paquete.
- En Edición, separar «Opciones…» de los comandos de edición. Guardar el estilo Claro, Oscuro o Sistema y el idioma Español o Inglés en el perfil local. Traducir la interfaz sin cambiar el contenido de los documentos.
- En Windows, situar un icono de insecto a la izquierda de Minimizar con la etiqueta accesible «Reportar un error». Abrir en el navegador el enlace de respuesta de Google Forms con la versión de MDReader prerrellenada. Mantener privado el correo del propietario y el acceso a las respuestas.
- Mostrar el área de edición de Visual y Código sin recuadro de foco. Mantener el indicador de foco de teclado de los controles.
- Mantener las herramientas de formato disponibles en ambas pestañas. Usar CommonMark, con la sintaxis de tablas de GitHub Flavored Markdown como única extensión.
- Mantener los atajos de Nuevo, Abrir, Guardar, cambiar de pestaña, negrita y cursiva. Usar Ctrl en Windows y Linux y mostrar ⌘ en macOS.
- Considerar las plataformas móviles al elegir la arquitectura, sin asumir que el port está incluido en la primera entrega.

## Forma de trabajo

- Mantener `ESTADO.MD` en la raíz del proyecto como vista actual de lo hecho y lo pendiente.
- Si cambia el alcance, actualizar `ESTADO.MD` para reflejar solo los requisitos vigentes. No conservar allí un historial de funciones descartadas.
- Notificar al usuario cualquier incongruencia entre requisitos, implementación y estado.
- Preguntar cuando falte una decisión que no se pueda deducir con seguridad; no inventar requisitos.
- Mantener la interfaz y el código sencillos; verificar en las plataformas disponibles antes de declarar compatibilidad.
- Tratar la apertura por asociación de archivos del sistema como flujo principal, no solo como una opción dentro de la aplicación.

## Tecnología y comandos

- TypeScript y Milkdown en `src/`. Markdown es el formato común de las dos pestañas.
- Electron en `desktop/` para el prototipo de escritorio. La interfaz usa un contrato de archivos definido en `src/files.ts` que se puede implementar con otro contenedor para móvil.
- Mantener los textos de la interfaz en los catálogos compartidos `locales/es.json` y `locales/en.json`. Verificar el cambio de idioma con un documento abierto y la persistencia al reiniciar.
- `npm ci` instala las dependencias. `npm start` compila y abre la aplicación de escritorio. `npm run package` crea el paquete de la plataforma donde se ejecuta en `release/MDReader/<versión>/`.
- En Windows, `scripts/build-icon.ps1` regenera en `build/` los iconos de la aplicación y los de los documentos Markdown. El instalador resuelve el icono de documento `md-document` como ICO en Windows e ICNS en macOS.
- `npm run test:desktop` verifica el flujo de archivos con Electron y Playwright. `node checks/desktop.mjs "<ejecutable>"` ejecuta la misma prueba sobre un paquete ya construido.
- Verificar la apertura externa con la app cerrada y abierta, la edición desde ambas pestañas y el guardado del mismo archivo. Comprobar también Nuevo y la protección de cambios al sustituir el documento.
- Comprobar la barra de título de Windows en tamaños normal y maximizado. Probar el menú con el ratón, F10 y las flechas, y el historial de edición en ambas pestañas. Verificar la persistencia del estilo y el enlace del formulario sin generar respuestas de prueba.
