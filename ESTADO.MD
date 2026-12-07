# Estado de MDReader

## Objetivo vigente

- MDReader es una aplicación sencilla para leer y editar archivos Markdown.
- Crear un documento nuevo y guardarlo como archivo Markdown.
- Editor a ventana completa con dos pestañas centradas abajo. `Código` edita el texto Markdown y `Visual` edita el contenido con formato.
- En Windows, Archivo, Edición y Ayuda se sitúan en la barra de título, al nivel de Minimizar, Maximizar y Cerrar. El menú admite F10 y las flechas. Abajo quedan los botones directos de formato junto a las pestañas y ocupan varias filas cuando el espacio es limitado.
- En Edición, «Opciones…» aparece debajo de un separador. Estilo ofrece Claro, Oscuro y Sistema. Idioma permite cambiar en el momento entre Español e Inglés. Ambas preferencias se conservan al cerrar.
- En Windows, un icono de insecto a la izquierda de Minimizar abre el formulario bilingüe de errores en Google Forms. MDReader rellena la versión y el usuario escribe la descripción. La aplicación usa el enlace de respuesta y el correo del propietario queda fuera del flujo de informes.
- El área de edición queda sin recuadro de foco en Visual y Código. Los controles conservan su indicador de foco de teclado.
- Botones compactos con esquinas discretas. Icono propio para los documentos asociados que muestra solo la hoja con la M y la flecha.
- Sintaxis CommonMark con tablas como única extensión.
- Al abrir un `.md` con la aplicación desde el sistema operativo, el archivo se carga automáticamente y se puede guardar tras editarlo desde cualquiera de las dos pestañas.
- Abrir un archivo al arrastrarlo y soltarlo sobre el editor, con aviso si el documento actual tiene cambios sin guardar.
- Plataformas principales: Windows, Linux y macOS.
- Arquitectura que permita estudiar un port posterior a iPad, iPhone y Android.

## Hecho

- Proyecto creado en la categoría `Aplicaciones`.
- Creadas las instrucciones propias del proyecto y este archivo de estado.
- Implementados Nuevo, Abrir, Guardar y dos pestañas de edición en TypeScript con Milkdown.
- Implementada la recepción de rutas del sistema, los diálogos de archivo y el guardado en Electron.
- Comandos disponibles en ambas pestañas: seis niveles de títulos, párrafo, negrita, cursiva, código en línea y en bloque, listas con viñetas y numeradas, citas, tablas, enlaces, referencias, imágenes, comentarios HTML, separadores y saltos de línea.
- Implementada la apertura al arrastrar `.md` o `.markdown` sobre cualquiera de las dos pestañas.
- Atajos disponibles en ambas vistas. Ctrl+N crea, Ctrl+O abre, Ctrl+S guarda, Ctrl+Tab cambia de pestaña, Ctrl+B aplica negrita y Ctrl+I aplica cursiva. En macOS la interfaz indica ⌘.
- Verificado en el ejecutable empaquetado de Windows: apertura externa al arrancar y con la app abierta, cambios entre pestañas, guardado sobre el archivo de origen, creación de un archivo, aviso de cambios sin guardar y protección ante cambios externos.
- Verificado que cambiar de pestaña sin escribir conserva el contenido original, incluidos BOM y saltos de línea CRLF.
- Verificados el tamaño del editor, la posición de las pestañas, el acceso a las herramientas por ratón y teclado y el formato en ambas pestañas.
- Verificado en Windows que la barra se alinea con «Visual» y «Código».
- Verificados en el ejecutable 0.3.0 de Windows la apertura por arrastre en ambas pestañas, el aviso por cambios sin guardar, el rechazo de archivos de otro tipo, el guardado sobre el original y los atajos de Control.
- Revisada la interfaz con Web Design Guidelines y guardada una captura en `release/Prototipo-Windows.png`.
- Revisión de UX de la versión 0.4.0 en Windows con UI/UX Pro Max, Frontend Design, Web Design Guidelines y criterios de AccessLint. Verificados guardado real, navegación por teclado, cambio de vista con Markdown representativo y ancho emulado de 320 px.
- Nombre MDReader aplicado a la ventana y a los paquetes. Creado el icono de una hoja Markdown en verde y marfil, en `build/icon.png` y `build/icon.ico`.
- Verificados el nombre de la ventana y los tamaños del icono de MDReader en el ejecutable y el instalador de Windows.
- Verificados los 22 botones directos, el formato en ambas vistas, la creación y lectura de tablas, y los flujos de archivos y teclado.
- Diseñado el icono de documento y configurado para las asociaciones `.md` y `.markdown` en Windows y macOS. El generador conserva el icono de la aplicación.
- Verificada la barra de formato compacta en Windows y comprobado que el instalador contiene el icono de documento en `resources/md-document.ico`.
- Probados en el ejecutable el menú por ratón y teclado, «Acerca de», Deshacer y Rehacer en ambas pestañas, Seleccionar todo, las llamadas de portapapeles y el aviso de cambios sin guardar al salir.
- Verificados la posición del menú y el espacio de los controles nativos en Windows con la ventana normal y maximizada, la zona de arrastre, el título del documento y el uso de los menús por ratón y teclado.
- Verificados los tres estilos y su persistencia, la posición del botón de informes en ventana normal y maximizada, el editor sin recuadro, el cambio entre Español e Inglés y la recuperación del idioma al reiniciar.
- Publicado el formulario para quien tenga el enlace de respuesta. En el editor de Google se verificó que no recoge direcciones de correo ni comparte el resumen de respuestas. Los dos campos obligatorios son la versión y la descripción del fallo.
- MDReader 0.9.0 disponible para Windows x64 en `release/MDReader/0.9.0/`. La suite de escritorio pasó en desarrollo y en el ejecutable empaquetado. Verificó el enlace de respuesta, la versión prerrellenada y el aviso bilingüe si falla la apertura. Contrastado que el correo del propietario no está en el paquete.
- Creado el [repositorio público de MDReader](https://github.com/PablosckY/MDReader). Código fuente bajo GPL‑3.0 con PabloCM como titular. Compilación comprobada con `npm run build`.

## Propuestas de la revisión

- Ampliar los casos editables en Visual. Las referencias externas de enlace e imagen y los bloques de código con metadatos quedaron en solo lectura en las muestras. Cambiar de vista conservó el texto original.
- Facilitar el descubrimiento de Formato, dar una confirmación breve al guardar y recuperar la posición de lectura al pasar de Código a Visual.
- Reforzar los indicadores de foco y de pestaña activa.

## Pendiente

- Google Forms: verificar el enlace de respuesta en una sesión sin cuenta activa. La revisión automática del navegador bloqueó esa comprobación.
- Windows: comprobar la instalación, la visualización del icono asociado y el doble clic desde el Explorador. El instalador está sin firmar y se prepara para instalación con permisos de administrador.
- macOS y Linux: compilar sus paquetes y verificar apertura del archivo desde Finder o el gestor de archivos.
- Revisar la previsualización de imágenes enlazadas. El prototipo conserva las referencias en Markdown y limita la carga de imágenes a datos incrustados.
- Adaptar la integración de archivos al contenedor móvil cuando se inicie el port.

## Enfoque técnico

- TypeScript para la interfaz y la lógica compartida entre plataformas.
- Electron para el prototipo de escritorio, porque este equipo carece de Rust y de las herramientas de C++ necesarias para compilar Tauri.
- Markdown es el formato común de ambas pestañas. Si el editor visual no puede reconstruir el contenido, ofrece continuar en Código para conservarlo.
