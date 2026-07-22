import { z } from 'zod';

/**
 * TypeScript interface defining the structured weather data model.
 */
export interface WeatherData {
  // Spatial Data
  location_name: string;
  latitude: number;
  longitude: number;
  country_code: string;

  // Temporal Data
  forecast_time: string; // ISO 8601 format (e.g. 2026-07-22T13:21:00Z)
  scraped_at: string;    // ISO 8601 format (e.g. 2026-07-22T13:21:00Z)
  timezone: string;

  // Metrics
  temperature: number;
  feels_like: number | null;
  humidity_percent: number;
  wind_speed: number;
  wind_direction: string;
}

/**
 * Zod schema for runtime validation of extracted WeatherData objects.
 */
export const WeatherDataSchema: z.ZodSchema<WeatherData> = z.object({
  // Spatial Data
  location_name: z.string().min(1, 'location_name must not be empty'),
  latitude: z.number().min(-90).max(90, 'latitude must be between -90 and 90'),
  longitude: z.number().min(-180).max(180, 'longitude must be between -180 and 180'),
  country_code: z.string().length(2, 'country_code must be ISO 3166-1 alpha-2 (2 letters)'),

  // Temporal Data
  forecast_time: z.string().refine(
    (val) => !isNaN(Date.parse(val)),
    { message: 'forecast_time must be a valid ISO 8601 date string' }
  ),
  scraped_at: z.string().refine(
    (val) => !isNaN(Date.parse(val)),
    { message: 'scraped_at must be a valid ISO 8601 date string' }
  ),
  timezone: z.string().min(1, 'timezone must not be empty'),

  // Metrics
  temperature: z.number().min(-100).max(100, 'temperature out of realistic range'),
  feels_like: z.number().min(-100).max(100).nullable(),
  humidity_percent: z.number().min(0).max(100, 'humidity_percent must be between 0 and 100'),
  wind_speed: z.number().min(0, 'wind_speed cannot be negative'),
  wind_direction: z.string().min(1, 'wind_direction must not be empty'),
});
