# Verificador de Matrícula SENATI

Aplicación web para verificar si los alumnos están matriculados en un período específico en el sistema SENATI.

## Características

- ✅ Interfaz web intuitiva
- ✅ Verificación múltiple de IDs
- ✅ Búsqueda por período personalizable (202610, 202620, etc.)
- ✅ Resultados en tiempo real con resumen estadístico
- ✅ Automatización con Puppeteer

## Requisitos

- Node.js (versión 14 o superior)
- npm o yarn

## Instalación

1. Instalar las dependencias:
```bash
npm install
```

## Uso

1. Iniciar el servidor:
```bash
npm start
```

2. Abrir el navegador en: `http://localhost:3000`

3. Ingresar:
   - **Período**: El período a verificar (ej: 202610, 202620)
   - **IDs**: Lista de IDs de alumnos, uno por línea

4. Hacer clic en "Verificar Matrículas"

5. Esperar a que se complete la verificación (se abrirá una ventana del navegador automáticamente)

6. Revisar los resultados:
   - ✅ Verde: Alumno matriculado
   - ❌ Rojo: Alumno no matriculado
   - ⚠️ Naranja: Error en la verificación

## Notas

- El proceso puede tardar varios segundos por cada ID
- Se abrirá una ventana del navegador durante la verificación (modo no-headless)
- Para ejecutar en modo headless (sin ventana), cambiar `headless: false` a `headless: true` en `scraper.js`

## Estructura del Proyecto

```
.
├── server.js          # Servidor Express
├── scraper.js         # Lógica de scraping con Puppeteer
├── public/
│   └── index.html     # Interfaz web
├── package.json       # Dependencias
└── README.md          # Este archivo
```

## Solución de Problemas

Si encuentras errores:

1. Verifica que la URL de SENATI sea accesible
2. Asegúrate de que los selectores en `scraper.js` sean correctos (pueden cambiar si la página se actualiza)
3. Revisa la consola del servidor para más detalles del error

