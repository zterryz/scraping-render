const app = require('express')()
const puppeteer = require('puppeteer')

// Cache optimizado (sabemos que no habrá sleep mode)
const cache = new Map()
const CACHE_DURATION = 15 * 60 * 1000 // 15 minutos (balance entre memoria y eficiencia)

// Tracking para el cron
let lastRequest = Date.now()
let lastHealthCheck = Date.now()
let totalRequests = 0
let totalScrapes = 0

app.use((req, res, next) => {
  lastRequest = Date.now()
  totalRequests++

  // Detectar si es health check
  if (req.path === '/health') {
    lastHealthCheck = Date.now()
  }

  res.header('Access-Control-Allow-Origin', '*')
  res.header('Access-Control-Allow-Credentials', 'true')
  res.header(
    'Access-Control-Allow-Headers',
    'Origin, X-Requested-With, Content-Type, Accept, ngrok-skip-browser-warning'
  )
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE')
  next()
})

app.get('/', async (req, res) => {
  const uptime = Math.floor(process.uptime())
  res.status(200).send({
    message: 'Warmane Character Scraper API - Render Deploy',
    usage: 'GET /api/{character}',
    cache: `${cache.size} characters cached`,
    uptime: `${uptime}s`,
    status: 'Service running with cron keep-alive'
  })
})

// Health check endpoint OPTIMIZADO para cron
app.get('/health', (req, res) => {
  const uptime = Math.floor(process.uptime())
  const timeSinceLastHealthCheck = Date.now() - lastHealthCheck

  res.status(200).send({
    status: 'ok',
    uptime: `${uptime}s`,
    cache: cache.size,
    memory: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
    requests: totalRequests,
    scrapes: totalScrapes,
    lastCron: Math.floor(timeSinceLastHealthCheck / 1000) + 's ago'
  })
})

app.get('/api/:character', async (req, res) => {
  const startTime = Date.now()
  const { character } = req.params
  totalScrapes++

  if (!character || character.length < 2) {
    return res.status(400).send({ error: 'Nombre de personaje inválido' })
  }

  const urlCharacter = `https://armory.warmane.com/character/${character}/Icecrown/summary`

  // Cache más eficiente (sin sleep mode)
  const cacheKey = character.toLowerCase()
  const cachedData = cache.get(cacheKey)

  if (cachedData && Date.now() - cachedData.timestamp < CACHE_DURATION) {
    console.log(`Cache hit for ${character}`)
    return res.status(200).send({
      ...cachedData.data,
      cached: true,
      responseTime: Date.now() - startTime
    })
  }

  // Configuración optimizada (sin cold start)
  const options = {
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
      '--hide-scrollbars',
      '--disable-web-security',
      '--disable-features=VizDisplayCompositor',
      '--memory-pressure-off',
      '--max_old_space_size=400'
    ],
    ignoreHTTPSErrors: true,
    timeout: 30000 // Timeout normal (no cold start)
  }

  let browser
  try {
    console.log(
      `[${new Date().toISOString()}] Starting scrape for ${character}`
    )

    browser = await puppeteer.launch(options)
    const page = await browser.newPage()

    // Configuración más agresiva para Render
    await page.setRequestInterception(true)
    page.on('request', (request) => {
      const resourceType = request.resourceType()
      const url = request.url()

      // Bloquear más recursos para ahorrar tiempo y memoria
      if (
        ['image', 'stylesheet', 'font', 'media', 'texttrack'].includes(
          resourceType
        ) ||
        url.includes('google-analytics') ||
        url.includes('facebook') ||
        url.includes('twitter')
      ) {
        request.abort()
      } else {
        request.continue()
      }
    })

    // Viewport mínimo
    await page.setViewport({ width: 800, height: 600 })

    try {
      await page.goto(urlCharacter, {
        waitUntil: 'domcontentloaded',
        timeout: 30000
      })
      await page.waitForSelector('.item-left div div a', { timeout: 20000 })
    } catch (error) {
      throw new Error(
        `No se pudo cargar la página para ${character}: ${error.message}`
      )
    }

    try {
      const elementos = await page.evaluate(() => {
        const left = document.querySelectorAll('.item-left div div a')
        const right = document.querySelectorAll('.item-right div div a')
        const bottom = document.querySelectorAll('.item-bottom div div a')

        const extractAttributes = (node) => {
          const attrs = {}
          for (const attr of node.attributes) {
            attrs[attr.name] = attr.value
          }
          return attrs
        }

        const extractElementsAttributes = (elements) => {
          return Array.from(elements).map((ele) => {
            const aAttributes = extractAttributes(ele)
            const imgElement = ele.querySelector('img')
            const imgAttributes = imgElement
              ? extractAttributes(imgElement)
              : null
            return { ...aAttributes, ...imgAttributes }
          })
        }

        return {
          left: extractElementsAttributes(left),
          right: extractElementsAttributes(right),
          bottom: extractElementsAttributes(bottom),
          scrapedAt: new Date().toISOString()
        }
      })

      const responseTime = Date.now() - startTime

      // Guardar en cache con timestamp
      cache.set(cacheKey, {
        data: {
          ...elementos,
          responseTime,
          cached: false
        },
        timestamp: Date.now()
      })

      // Limpiar cache si es necesario (máximo 40 personajes)
      if (cache.size > 40) {
        const oldestKey = [...cache.entries()].sort(
          ([, a], [, b]) => a.timestamp - b.timestamp
        )[0][0]
        cache.delete(oldestKey)
      }

      console.log(`Successfully scraped ${character} in ${responseTime}ms`)
      res.status(200).send({
        ...elementos,
        responseTime,
        cached: false
      })
    } catch (error) {
      console.error('Error al extraer elementos:', error.message)
      res.status(400).send({
        error: `Error al cargar elementos para ${character}`,
        responseTime: Date.now() - startTime
      })
    }
  } catch (err) {
    console.error('Error al resolver page:', err.message)
    res.status(500).send({
      error: 'Error interno del servidor',
      message: err.message,
      responseTime: Date.now() - startTime
    })
  } finally {
    if (browser) {
      await browser.close()
    }
  }
})

// Limpiar cache más frecuentemente
setInterval(() => {
  const now = Date.now()
  let cleaned = 0
  for (const [key, value] of cache.entries()) {
    if (now - value.timestamp > CACHE_DURATION) {
      cache.delete(key)
      cleaned++
    }
  }
  if (cleaned > 0) {
    console.log(`Cleaned ${cleaned} expired cache entries`)
  }
}, 2 * 60 * 1000) // Cada 2 minutos

const port = process.env.PORT || 3000

app.listen(port, () => {
  console.log(`Server started on port: ${port}`)
  console.log(
    `Memory usage: ${Math.round(
      process.memoryUsage().heapUsed / 1024 / 1024
    )}MB`
  )
  console.log('Render deployment - Free plan optimized')
})

module.exports = app
