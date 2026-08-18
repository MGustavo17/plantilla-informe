# F57 · Asistente de Informe Semanal (TELECOM)

Aplicación web que reemplaza el llenado manual del formulario **F57 – Informe Semanal de
Seguimiento y Ejecución del Proyecto** en Word. El usuario completa un asistente paso a
paso y la app genera un `.docx` con el formato oficial (logo, colores, tablas) listo para
descargar, imprimir y firmar.

## Qué incluye esta primera versión

- Asistente de 8 pasos (Información General → Firmas) construido en Next.js + React + Tailwind.
- Generación real del documento Word (`/api/generate`), con el logo y la distribución del
  encabezado igual al formato oficial, en cada página.
- Guardado automático del progreso y "recordar mis datos" (proyecto, cliente, quien firma,
  historial de participantes) usando `localStorage` del navegador — sin necesidad de cuenta.
- Fotografías: arrastrar y soltar, numeración automática ("Figura 1, Figura 2…") y categorías
  del sistema de rociadores, insertadas directamente en el documento generado.

## Qué NO incluye todavía (siguiente fase)

Esto es intencional — son piezas que requieren credenciales/infraestructura propia y no se
pueden dejar "hardcodeadas" en el código:

- **Multiusuario / cuentas**: hoy los datos viven en el navegador de cada persona (vía
  `localStorage`). Para que varios usuarios compartan datos entre dispositivos hace falta
  una base de datos (ver `lib/storage.js`, es el único archivo que tocarías para migrar a
  Postgres/Supabase manteniendo el resto de la app igual).
- **IA real**: el botón "Mejorar redacción con IA" hoy usa una función local de ejemplo
  (`mockImprove` en `app/page.jsx`). Para conectar la API de OpenAI real, reemplaza esa
  función por una llamada a una nueva ruta `/api/ai/mejorar-redaccion` que use tu API key
  (nunca la pongas en el código del cliente).
- **Exportar a PDF**: hoy se genera `.docx`. Para PDF automático en el servidor se necesita
  LibreOffice instalado en el entorno de despliegue (no disponible en la mayoría de hosting
  serverless como Vercel) — ver sección "Exportar a PDF" más abajo.

## Requisitos

- Node.js 18.17 o superior
- npm

## Instalación y ejecución local

```bash
npm install
npm run dev
```

Abre `http://localhost:3000`. El asistente carga directamente en la página principal.

## Estructura del proyecto

```
app/
  layout.jsx            Layout raíz (fuente, título de la pestaña)
  page.jsx               El asistente completo (8 pasos)
  api/generate/route.js  Endpoint que recibe los datos del formulario y devuelve el .docx
lib/
  docGenerator.js         Construye el documento Word con la librería `docx`
  storage.js              Wrapper de localStorage (autosave + perfil recordado)
public/
  logo-telecom.png        Logo oficial recortado, usado en el encabezado del documento
```

## Cómo editar el formato del documento generado

Todo el formato (colores, tablas, encabezado, pie de página) vive en un solo archivo:
`lib/docGenerator.js`. Es el mismo motor que ya validamos visualmente durante el
desarrollo — si necesitas ajustar un color, tamaño de columna, o el texto de alguna
sección, ese es el único archivo que hay que tocar.

## Despliegue

### Opción recomendada: Vercel

1. Sube este proyecto a un repositorio de GitHub.
2. Impórtalo en [vercel.com](https://vercel.com) (detecta Next.js automáticamente).
3. Deploy — no requiere variables de entorno para esta primera versión.

### Otra opción: servidor propio / Docker

```bash
npm run build
npm run start   # sirve en el puerto 3000 por defecto
```

## Exportar a PDF (opcional, siguiente fase)

El documento generado es `.docx`. Si además de descargar el Word quieres un botón que
entregue PDF automáticamente, hay dos caminos:

1. **Servidor con LibreOffice instalado** (ej. una VM o contenedor propio, no serverless):
   convertir con `soffice --headless --convert-to pdf` desde la ruta de API, igual a como
   se validó cada versión de este documento durante el desarrollo.
2. **Servicio externo de conversión** (ej. Cloudmersive, Gotenberg autoalojado) llamado
   desde `/api/generate` cuando el usuario pida el PDF.

Mientras tanto, cualquier persona puede abrir el `.docx` descargado y usar "Guardar como
PDF" desde Word — el documento ya sale con el formato final, solo falta ese paso manual.

## Próximos pasos sugeridos (del alcance original)

En orden de impacto, para acercarse a la visión completa (base de datos, biblioteca de
textos reutilizables, clasificación de fotos con IA, firmas de varios roles, etc.):

1. Base de datos (Postgres) + autenticación, para que el equipo comparta el mismo historial
   de proyectos/clientes/participantes en vez de guardarlo por navegador.
2. Ruta de API real para el asistente de redacción con IA (OpenAI).
3. Exportación a PDF automática (ver sección anterior).
4. Biblioteca de párrafos reutilizables y clasificación automática de fotos por categoría.
