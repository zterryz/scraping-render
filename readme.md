Documentación del Warmane Character Scraper API

## Descripción General

API de scraping para personajes de Warmane construida con Express.js y Puppeteer, optimizada para el plan gratuito de Render.

## Características Principales

- Scraping automático de información de personajes de Warmane Armory
- Sistema de cache en memoria para optimizar rendimiento
- Endpoints para monitoreo y health checks
- Configuración optimizada para Puppeteer en entornos limitados

## Estructura del Proyecto

### Archivos Principales

- index.js - Servidor principal con toda la lógica de la aplicación
- package.json - Configuración de dependencias y scripts

### Dependencias

- express: Framework web para Node.js
- puppeteer: Biblioteca para automatización y scraping web

## Configuración del Cache

### Almacenamiento

El cache se guarda en memoria RAM utilizando una estructura Map de JavaScript.

### Políticas de Limpieza

- Duración del cache: 15 minutos por entrada
- Limpieza automática: Cada 2 minutos elimina entradas expiradas
- Límite máximo: 40 personajes en cache simultáneamente

### Comportamiento en Render

- El cache es volátil y se pierde cuando la aplicación se reinicia
- En el plan gratuito, los reinicios ocurren después de ~15 minutos de inactividad

## Endpoints Disponibles

### GET /

Endpoint principal que muestra información del servicio.

```json
{
  "message": "Warmane Character Scraper API - Render Deploy",
  "usage": "GET /api/{character}",
  "cache": "X characters cached",
  "uptime": "Xs",
  "status": "Service running with cron keep-alive"
}
```

### GET /health

Endpoint de monitoreo para health checks y métricas del sistema.

```json
{
  "status": "ok",
  "uptime": "Xs",
  "cache": X,
  "memory": "XMB",
  "requests": X,
  "scrapes": X,
  "lastCron": "Xs ago"
}
```

### GET /api/:character

Endpoint principal para obtener información de personajes.

**Parámetros:**

- character: Nombre del personaje (requerido)

**Respuesta exitosa:**

```json
{
  "left": [...],
  "right": [...],
  "bottom": [...],
  "scrapedAt": "timestamp",
  "responseTime": X,
  "cached": false
}
```

**Respuestas de error:**

- 400: Nombre de personaje inválido
- 500: Error interno del servidor

## Configuración de Puppeteer

### Optimizaciones Implementadas

- Modo headless nuevo para mejor rendimiento
- Intercepción de requests para bloquear recursos innecesarios
- Timeout configurado a 30 segundos
- Argumentos de línea de comandos optimizados para memoria

### Recursos Bloqueados

- Imágenes, estilos CSS, fuentes, medios
- Scripts de analytics (Google, Facebook, Twitter)

## Variables de Entorno

- PORT: Puerto donde corre la aplicación (por defecto 3000)

## Scripts Disponibles

- npm start: Inicia la aplicación en producción
- npm run dev: Inicia en modo desarrollo con watch
- npm run build: Script de build (no requiere acción)

## Requisitos del Sistema

- Node.js 18.x o superior
- 512MB de RAM mínima (plan gratuito de Render)

## Consideraciones de Despliegue

- Uso de Uptime Robot recomendado para mantener la aplicación activa
- Cache volátil que se reinicia con cada despliegue
- Optimizado para entornos con recursos limitados

## Monitoreo

La aplicación incluye tracking de:

- Total de requests recibidos
- Total de scrapes realizados
- Tiempo desde último health check
- Uso de memoria en tiempo real
