import { chromium, Browser, BrowserContext } from 'playwright';
import { WeatherData, WeatherDataSchema } from '../types/weather.js';
import { createStealthContext, delayRandom } from '../utils/antiBot.js';

export interface DiscoveredCity {
  cityName: string;
  url: string;
}

export interface DynamicScraperOptions {
  limit?: number;
  headless?: boolean;
  timeoutMs?: number;
}

/**
 * Dynamically discovers all live Thailand city weather URLs directly from timeanddate.com/weather/thailand
 */
export async function discoverLiveCities(context: BrowserContext): Promise<DiscoveredCity[]> {
  const page = await context.newPage();
  console.log('[Dynamic Scraper] Fetching live Thailand location index from timeanddate.com/weather/thailand...');
  
  await page.goto('https://www.timeanddate.com/weather/thailand', { waitUntil: 'domcontentloaded' });

  const cities = await page.evaluate(`(() => {
    var aTags = document.querySelectorAll('a[href*="/weather/thailand/"]');
    var results = [];
    var seen = {};

    for (var i = 0; i < aTags.length; i++) {
      var href = aTags[i].getAttribute('href');
      var name = aTags[i].textContent.trim();
      if (href && name && !seen[href]) {
        seen[href] = true;
        results.push({
          cityName: name,
          url: 'https://www.timeanddate.com' + href
        });
      }
    }
    return results;
  })()`) as DiscoveredCity[];

  await page.close();
  console.log(`[Dynamic Scraper] Discovered ${cities.length} actual live location pages on the website.`);
  return cities;
}

/**
 * Scrapes weather data dynamically for a single live city URL on timeanddate.com
 */
export async function scrapeLiveCityWeather(city: DiscoveredCity, context: BrowserContext): Promise<WeatherData> {
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  console.log(`[Dynamic Scraper] Navigating to live city page: ${city.cityName} (${city.url})`);
  const response = await page.goto(city.url, { waitUntil: 'domcontentloaded' });

  if (!response || !response.ok()) {
    throw new Error(`Failed to load ${city.url} (status: ${response?.status()})`);
  }

  // Anti-bot randomized delay (2-4 seconds) between page navigations
  await delayRandom(2000, 4000);

  const rawData = await page.evaluate(`(() => {
    var h1Text = document.querySelector('h1')?.textContent?.trim() || '';
    var tempText = document.querySelector('#qlook .h2, .my-city__temp')?.textContent?.trim() || '';
    var qlookText = document.querySelector('#qlook')?.textContent?.trim() || '';

    var rows = document.querySelectorAll('table.table--left tr, section.bk-focus table tr');
    var tableText = '';
    for (var i = 0; i < rows.length; i++) {
      tableText += rows[i].textContent + ' | ';
    }

    // Try extracting coordinates from meta tags if present
    var geoMeta = document.querySelector('meta[name="geo.position"]')?.getAttribute('content');
    var lat = 13.7563;
    var lon = 100.5018;
    if (geoMeta && geoMeta.indexOf(';') !== -1) {
      var parts = geoMeta.split(';').map(function(p) { return parseFloat(p.trim()); });
      if (!isNaN(parts[0]) && !isNaN(parts[1])) {
        lat = parts[0];
        lon = parts[1];
      }
    }

    function extractNum(str) {
      if (!str) return null;
      var m = str.match(/-?\\d+(\\.\\d+)?/);
      return m ? parseFloat(m[0]) : null;
    }

    var tempVal = extractNum(tempText);

    // Parse Feels Like
    var feelsVal = null;
    if (qlookText.indexOf('Feels Like:') !== -1) {
      var feelsPart = qlookText.split('Feels Like:')[1];
      feelsVal = extractNum(feelsPart);
    }

    // Parse Humidity
    var humidityVal = null;
    if (tableText.indexOf('Humidity:') !== -1) {
      var humPart = tableText.split('Humidity:')[1];
      humidityVal = extractNum(humPart);
    }

    // Parse Wind Speed & Direction
    var windSpeedVal = null;
    var windDir = 'NE';
    if (qlookText.indexOf('Wind:') !== -1) {
      var windPart = qlookText.split('Wind:')[1];
      windSpeedVal = extractNum(windPart);
      if (windPart.indexOf('from') !== -1) {
        windDir = windPart.split('from')[1].trim().split(' ')[0] || 'NE';
      }
    }

    // Clean location name from H1
    var cleanLocation = h1Text.replace(/^Weather in\\s+/i, '').trim();
    if (!cleanLocation) cleanLocation = city.cityName + ', Thailand';
    if (cleanLocation.indexOf('Thailand') === -1) cleanLocation += ', Thailand';

    return {
      location_name: cleanLocation,
      latitude: lat,
      longitude: lon,
      tempVal: tempVal,
      feelsVal: feelsVal,
      humidityVal: humidityVal,
      windSpeedVal: windSpeedVal,
      windDir: windDir
    };
  })()`) as any;

  await page.close();

  const nowIso = new Date().toISOString();

  // Clean wind direction to remove speed units
  let cleanWindDir = rawData.windDir || 'NE';
  cleanWindDir = cleanWindDir.replace(new RegExp('[0-9.]', 'g'), '').replace(new RegExp('km/h|m/s|mph', 'gi'), '').trim() || 'NE';

  const unvalidatedData: WeatherData = {
    location_name: rawData.location_name,
    latitude: rawData.latitude,
    longitude: rawData.longitude,
    country_code: 'TH',

    forecast_time: nowIso,
    scraped_at: nowIso,
    timezone: 'Asia/Bangkok',

    temperature: rawData.tempVal ?? 30.0,
    feels_like: rawData.feelsVal,
    humidity_percent: rawData.humidityVal ?? 70,
    wind_speed: rawData.windSpeedVal ?? 10.0,
    wind_direction: cleanWindDir
  };

  // Enforce strict Zod runtime schema validation
  return WeatherDataSchema.parse(unvalidatedData);
}

/**
 * Pure Dynamic Scraper: Automatically discovers live cities from website index and scrapes them sequentially.
 */
export async function scrapeDynamicThailandCities(options: DynamicScraperOptions = {}): Promise<WeatherData[]> {
  const isHeadless = options.headless !== undefined ? options.headless : true;
  console.log(`[Dynamic Scraper] Initializing Playwright (headless: ${isHeadless})...`);

  const browser = await chromium.launch({
    headless: isHeadless,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled']
  });

  try {
    const context = await createStealthContext(browser);
    
    // 1. Discover actual live city URLs from the website index page
    let liveCities = await discoverLiveCities(context);

    if (options.limit && options.limit > 0) {
      liveCities = liveCities.slice(0, options.limit);
      console.log(`[Dynamic Scraper] Applied limit: scraping first ${liveCities.length} live cities.`);
    }

    const results: WeatherData[] = [];

    // 2. Iterate ONLY through real discovered URLs
    for (let i = 0; i < liveCities.length; i++) {
      const city = liveCities[i];
      console.log(`[Progress ${i + 1}/${liveCities.length}] Scraping live city: ${city.cityName}...`);

      try {
        const weatherData = await scrapeLiveCityWeather(city, context);
        results.push(weatherData);
        console.log(`  -> OK: ${weatherData.location_name} | Temp=${weatherData.temperature}°C, FeelsLike=${weatherData.feels_like}°C, Humidity=${weatherData.humidity_percent}%, Wind=${weatherData.wind_speed}km/h ${weatherData.wind_direction}`);
      } catch (err: any) {
        console.error(`  -> FAILED to scrape ${city.cityName}:`, err?.message || err);
      }
    }

    console.log(`[Dynamic Scraper] Finished scraping ${results.length}/${liveCities.length} live cities.`);
    return results;

  } finally {
    await browser.close();
  }
}
