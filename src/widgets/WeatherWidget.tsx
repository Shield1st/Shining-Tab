import { useState, useEffect } from 'react';
import { Cloud, CloudRain, CloudSnow, Sun, Moon, Loader2, MapPin, Check } from 'lucide-react';
import { useLayoutStore } from '../store/layoutStore';

interface WeatherData {
  temperature: number;
  weatherCode: number;
  isDay: number;
  minTemp?: number;
  maxTemp?: number;
  locationName?: string;
}

export function WeatherWidget() {
  const { isEditMode } = useLayoutStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [cityQuery, setCityQuery] = useState('');

  // Load cached weather on mount
  useEffect(() => {
    const cached = localStorage.getItem('shining_weather');
    if (cached) {
      try {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < 3600000) {
          setWeather(data);
        }
      } catch (e) { /* ignore */ }
    }
  }, []);

  const fetchWeather = async (lat: number, lon: number, name?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,is_day,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto`
      );
      if (!res.ok) throw new Error('Weather API error');

      const data = await res.json();
      const current = data.current;
      const daily = data.daily;

      const weatherData: WeatherData = {
        temperature: Math.round(current.temperature_2m),
        weatherCode: current.weather_code,
        isDay: current.is_day,
        minTemp: Math.round(daily.temperature_2m_min[0]),
        maxTemp: Math.round(daily.temperature_2m_max[0]),
        locationName: name || 'Local',
      };

      setWeather(weatherData);
      localStorage.setItem('shining_weather', JSON.stringify({
        data: weatherData,
        timestamp: Date.now()
      }));
      setShowSearch(false);
    } catch (err) {
      setError('加载失败');
    } finally {
      setLoading(false);
    }
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=zh&format=json`);
      const data = await res.json();

      if (!data.results || data.results.length === 0) {
        setError('未找到城市');
        setLoading(false);
        return;
      }

      const city = data.results[0];
      fetchWeather(city.latitude, city.longitude, city.name);
    } catch (e) {
      setError('搜索失败');
      setLoading(false);
    }
  };

  const handleGetLocation = () => {
    setLoading(true);
    setError(null);
    if (!navigator.geolocation) {
      setError('不支持定位');
      setLoading(false);
      setShowSearch(true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        fetchWeather(position.coords.latitude, position.coords.longitude, '当前位置');
      },
      () => {
        setError('定位失败');
        setLoading(false);
        setShowSearch(true);
      }
    );
  };

  // WMO Weather Code to Icon
  const getWeatherIcon = (code: number, isDay: number) => {
    const className = "w-8 h-8 drop-shadow-md";
    if (code === 0) return isDay ? <Sun className={`${className} text-amber-400`} /> : <Moon className={`${className} text-indigo-300`} />;
    if (code <= 3) return isDay ? <Sun className={`${className} text-amber-400`} /> : <Moon className={`${className} text-indigo-300`} />;
    if (code <= 48) return <Cloud className={`${className} text-zinc-400 dark:text-zinc-300`} />;
    if (code <= 67) return <CloudRain className={`${className} text-blue-400`} />;
    if (code <= 77) return <CloudSnow className={`${className} text-blue-200`} />;
    if (code <= 82) return <CloudRain className={`${className} text-blue-500`} />;
    return <Cloud className={`${className} text-zinc-400`} />;
  };

  // Initial state - show location button
  if (!showSearch && !weather && !loading && !error) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full p-3">
        <button
          onClick={handleGetLocation}
          className="flex flex-col items-center gap-1.5 group text-zinc-700 dark:text-white hover:scale-105 transition-transform"
        >
          <MapPin className="w-7 h-7 drop-shadow-md" />
          <span className="text-xs font-medium drop-shadow-sm">开启天气</span>
        </button>
      </div>
    );
  }

  // Search input state
  if (showSearch) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full p-3">
        <form onSubmit={handleCitySearch} className="w-full relative">
          <input
            autoFocus
            type="text"
            placeholder="输入城市..."
            className="w-full pl-3 pr-8 py-2 rounded-lg bg-white/60 dark:bg-white/10 border border-white/40 dark:border-white/20 text-sm text-zinc-800 dark:text-white placeholder-zinc-500 dark:placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 backdrop-blur-xl"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
          />
          <button
            type="submit"
            className="absolute right-2 top-2 text-zinc-500 dark:text-white/70 hover:text-indigo-600 dark:hover:text-white"
            disabled={loading}
          >
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          </button>
        </form>
      </div>
    );
  }

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full w-full">
        <Loader2 className="w-6 h-6 animate-spin text-zinc-400 dark:text-white/50" />
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-center p-3">
        <span className="text-xs font-medium text-red-500 dark:text-red-300 mb-2">{error}</span>
        <button
          onClick={() => setShowSearch(true)}
          className="text-xs text-indigo-500 hover:text-indigo-600 dark:text-indigo-400"
        >
          重试
        </button>
      </div>
    );
  }

  // Weather display - compact vertical layout for 2x2 grid
  return (
    <div
      className={`flex flex-col items-center justify-center h-full w-full text-zinc-800 dark:text-white select-none p-2 ${!isEditMode ? 'cursor-pointer' : 'cursor-grab'}`}
      onClick={() => !isEditMode && setShowSearch(true)}
    >
      {/* Icon */}
      <div className="mb-1">
        {weather && getWeatherIcon(weather.weatherCode, weather.isDay)}
      </div>

      {/* Temperature - large and prominent */}
      <div className="text-3xl font-light tracking-tight leading-none drop-shadow-md">
        {weather?.temperature}°
      </div>

      {/* High/Low temps */}
      <div className="flex gap-2 text-[10px] font-medium opacity-70 mt-1">
        <span>{weather?.maxTemp}°</span>
        <span className="opacity-50">/</span>
        <span>{weather?.minTemp}°</span>
      </div>

      {/* Location - small at bottom */}
      <div className="flex items-center gap-0.5 mt-1.5 text-[10px] font-medium opacity-60 hover:opacity-100 transition-opacity">
        <MapPin size={8} />
        <span className="truncate max-w-[60px]">{weather?.locationName}</span>
      </div>
    </div>
  );
}