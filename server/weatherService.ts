const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;
const BASE_URL = "https://api.openweathermap.org/data/2.5";

const OAHU_LAT = 21.3069;
const OAHU_LON = -157.8583;

export interface WeatherData {
  temperature: number;
  feelsLike: number;
  humidity: number;
  description: string;
  icon: string;
  windSpeed: number;
  windDeg: number;
  visibility: number;
  clouds: number;
  sunrise: number;
  sunset: number;
  uvIndex?: number;
  waveCondition: string;
  waveAdvice: string;
}

function getWaveCondition(windSpeed: number): { condition: string; advice: string } {
  if (windSpeed < 5) {
    return { condition: "Calm", advice: "Glass-like conditions. Perfect for snorkeling and paddleboarding." };
  } else if (windSpeed < 10) {
    return { condition: "Light Chop", advice: "Small waves, great for beginners and swimming." };
  } else if (windSpeed < 18) {
    return { condition: "Moderate", advice: "Fun surf for intermediate riders. Swimmers should stay near shore." };
  } else if (windSpeed < 25) {
    return { condition: "Rough", advice: "Strong currents likely. Experienced surfers only." };
  } else {
    return { condition: "Very Rough", advice: "Dangerous ocean conditions. Stay out of the water." };
  }
}

function getWindDirection(deg: number): string {
  const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return dirs[Math.round(deg / 22.5) % 16];
}

export async function getOahuWeather(): Promise<WeatherData> {
  if (!OPENWEATHER_API_KEY) {
    throw new Error("OPENWEATHER_API_KEY is not configured");
  }

  const url = `${BASE_URL}/weather?lat=${OAHU_LAT}&lon=${OAHU_LON}&appid=${OPENWEATHER_API_KEY}&units=imperial`;

  const response = await fetch(url);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenWeather API error: ${response.status} ${text}`);
  }

  const data = await response.json();
  const windSpeedMph = data.wind?.speed || 0;
  const { condition, advice } = getWaveCondition(windSpeedMph);

  return {
    temperature: Math.round(data.main.temp),
    feelsLike: Math.round(data.main.feels_like),
    humidity: data.main.humidity,
    description: data.weather?.[0]?.description || "clear sky",
    icon: data.weather?.[0]?.icon || "01d",
    windSpeed: Math.round(windSpeedMph),
    windDeg: data.wind?.deg || 0,
    visibility: Math.round((data.visibility || 10000) / 1609.34),
    clouds: data.clouds?.all || 0,
    sunrise: data.sys?.sunrise || 0,
    sunset: data.sys?.sunset || 0,
    waveCondition: condition,
    waveAdvice: advice,
  };
}

export async function getSpotWeather(lat: number, lon: number): Promise<WeatherData> {
  if (!OPENWEATHER_API_KEY) {
    throw new Error("OPENWEATHER_API_KEY is not configured");
  }

  const url = `${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}&units=imperial`;

  const response = await fetch(url);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenWeather API error: ${response.status} ${text}`);
  }

  const data = await response.json();
  const windSpeedMph = data.wind?.speed || 0;
  const { condition, advice } = getWaveCondition(windSpeedMph);

  return {
    temperature: Math.round(data.main.temp),
    feelsLike: Math.round(data.main.feels_like),
    humidity: data.main.humidity,
    description: data.weather?.[0]?.description || "clear sky",
    icon: data.weather?.[0]?.icon || "01d",
    windSpeed: Math.round(windSpeedMph),
    windDeg: data.wind?.deg || 0,
    visibility: Math.round((data.visibility || 10000) / 1609.34),
    clouds: data.clouds?.all || 0,
    sunrise: data.sys?.sunrise || 0,
    sunset: data.sys?.sunset || 0,
    waveCondition: condition,
    waveAdvice: advice,
  };
}
