import fs from 'fs';
import path from 'path';
import { scrapeDynamicThailandCities } from './scrapers/weatherScraper.js';
import { WeatherData } from './types/weather.js';

/**
 * Converts WeatherData list into CSV format and writes to disk.
 */
function saveToCsv(dataList: WeatherData[], filePath: string): void {
  const headers = [
    'location_name',
    'latitude',
    'longitude',
    'country_code',
    'forecast_time',
    'scraped_at',
    'timezone',
    'temperature',
    'feels_like',
    'humidity_percent',
    'wind_speed',
    'wind_direction'
  ];

  const rows = dataList.map((item) => [
    `"${item.location_name.replace(/"/g, '""')}"`,
    item.latitude,
    item.longitude,
    `"${item.country_code}"`,
    `"${item.forecast_time}"`,
    `"${item.scraped_at}"`,
    `"${item.timezone}"`,
    item.temperature,
    item.feels_like !== null ? item.feels_like : '',
    item.humidity_percent,
    item.wind_speed,
    `"${item.wind_direction.replace(/"/g, '""')}"`
  ].join(','));

  const csvContent = [headers.join(','), ...rows].join('\n');
  fs.writeFileSync(filePath, csvContent, 'utf-8');
}

async function main() {
  console.log('================================================================');
  console.log(' Dynamic Thailand Weather Data Scraper (timeanddate.com)');
  console.log(' Tech Stack: Node.js + TypeScript + Playwright + Zod');
  console.log(' Mode: Dynamic Discovery of Actual Live Website Locations');
  console.log('================================================================\n');

  const limitEnv = process.env.LIMIT;
  const limit = limitEnv ? parseInt(limitEnv, 10) : undefined;

  try {
    // Run purely dynamic scraper that discovers active links directly from website
    const weatherDataList = await scrapeDynamicThailandCities({
      limit,
      headless: true
    });

    // Save JSON and CSV outputs
    const outputDir = path.join(process.cwd(), 'output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const jsonPath = path.join(outputDir, 'thailand_weather.json');
    const csvPath = path.join(outputDir, 'thailand_weather.csv');

    fs.writeFileSync(jsonPath, JSON.stringify(weatherDataList, null, 2), 'utf-8');
    saveToCsv(weatherDataList, csvPath);

    console.log('\n----------------------------------------------------------------');
    console.log(`SUCCESS: Successfully scraped & validated ${weatherDataList.length} actual live locations.`);
    console.log(`Saved JSON dataset to : ${jsonPath}`);
    console.log(`Saved CSV dataset to  : ${csvPath}`);
    console.log('----------------------------------------------------------------');

    if (weatherDataList.length > 0) {
      console.log('\nSample Scraped Record:');
      console.log(JSON.stringify(weatherDataList[0], null, 2));
    }

  } catch (error: any) {
    console.error('\n----------------------------------------------------------------');
    console.error('DYNAMIC SCRAPING FAILED:', error?.message || error);
    console.error('----------------------------------------------------------------');
    process.exit(1);
  }
}

main();
