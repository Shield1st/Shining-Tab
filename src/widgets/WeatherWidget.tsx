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
  daily?: {
    time: string[];
    maxTemp: number[];
    minTemp: number[];
    weatherCode: number[];
  }
}

interface WeatherWidgetProps {
    id?: string;
}

export function WeatherWidget({ id }: WeatherWidgetProps) {
  const { isEditMode } = useLayoutStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [cityQuery, setCityQuery] = useState('');

  // Correctly subscribe to the specific widget item to trigger re-renders on data change
  const widgetItem = useLayoutStore((state) => {
    for (const page of state.pages) {
        const item = page.find(i => i.i === id);
        if (item) return item;
    }
    return undefined;
  });

  const variant = widgetItem?.data?.variant || 'default';

  // Load cached weather on mount
  useEffect(() => {
    const cached = localStorage.getItem('shining_weather');
    if (cached) {
      try {
        const { data, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < 3600000) { // 1 hour cache
          setWeather(data);
        }
      } catch {
        localStorage.removeItem('shining_weather');
      }
    }
  }, []);

  const fetchWeather = async (lat: number, lon: number, name?: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,is_day,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`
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
        daily: {
            time: daily.time,
            maxTemp: daily.temperature_2m_max,
            minTemp: daily.temperature_2m_min,
            weatherCode: daily.weather_code
        }
      };

      setWeather(weatherData);
      localStorage.setItem('shining_weather', JSON.stringify({
        data: weatherData,
        timestamp: Date.now()
      }));
      setShowSearch(false);
    } catch {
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
    } catch {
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
  const getWeatherIcon = (code: number, isDay: number, size = "w-8 h-8") => {
    const className = `${size} drop-shadow-md`;
    if (code === 0) return isDay ? <Sun className={`${className} text-amber-400`} /> : <Moon className={`${className} text-indigo-300`} />;
    if (code <= 3) return isDay ? <Sun className={`${className} text-amber-400`} /> : <Moon className={`${className} text-indigo-300`} />;
    if (code <= 48) return <Cloud className={`${className} text-zinc-400 dark:text-zinc-300`} />;
    if (code <= 67) return <CloudRain className={`${className} text-blue-400`} />;
    if (code <= 77) return <CloudSnow className={`${className} text-blue-200`} />;
    if (code <= 82) return <CloudRain className={`${className} text-blue-500`} />;
    return <Cloud className={`${className} text-zinc-400`} />;
  };

  // Initial state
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full w-full">
        <Loader2 className="w-6 h-6 animate-spin text-zinc-400 dark:text-white/50" />
      </div>
    );
  }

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

  const containerClass = `h-full w-full text-zinc-800 dark:text-white select-none ${!isEditMode ? 'cursor-pointer' : 'cursor-grab'}`;

  // --- Render Variants ---

  // 2. Banner (Horizontal 2x1) - Ultra Compact
  if (variant === 'banner') {
    return (
       <div
        className={`${containerClass} flex items-center justify-center gap-3 px-2`}
        onClick={() => !isEditMode && setShowSearch(true)}
      >
        {weather && getWeatherIcon(weather.weatherCode, weather.isDay, "w-8 h-8")}
        
        <div className="flex flex-col items-start">
             <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold leading-none">{weather?.temperature}°</span>
                <span className="text-[10px] opacity-60 font-medium">{weather?.maxTemp}° / {weather?.minTemp}°</span>
             </div>
             <div className="flex items-center gap-1 opacity-70 mt-0.5">
                <MapPin size={10} />
                <span className="text-[10px] font-medium truncate max-w-[60px]">{weather?.locationName}</span>
            </div>
        </div>
      </div>
    );
  }

  // 3. Forecast (Detailed 3x2) - Optimized Layout
  if (variant === 'forecast') {
    return (
      <div
        className={`${containerClass} p-3 flex flex-col justify-between`}
        onClick={() => !isEditMode && setShowSearch(true)}
      >
         {/* Top: Current - Centered layout to fill void */}
         <div className="flex items-center justify-center gap-4 mt-1">
            {weather && getWeatherIcon(weather.weatherCode, weather.isDay, "w-12 h-12")}
            <div className="flex flex-col">
                <div className="text-4xl font-light leading-none">{weather?.temperature}°</div>
                <div className="flex items-center justify-between mt-1 opacity-70 text-[10px]">
                    <div className="flex items-center gap-0.5">
                        <MapPin size={10} /> {weather?.locationName}
                    </div>
                    <span>{weather?.maxTemp}° / {weather?.minTemp}°</span>
                </div>
            </div>
         </div>

         {/* Bottom: 3 Day Forecast */}
         <div className="grid grid-cols-3 gap-1 border-t border-zinc-200 dark:border-white/10 pt-2">
            {[1, 2, 3].map((idx) => {
                const date = weather?.daily?.time?.[idx];
                const max = weather?.daily?.maxTemp?.[idx];
                const min = weather?.daily?.minTemp?.[idx];
                const code = weather?.daily?.weatherCode?.[idx];
                if (!date) return null;
                
                return (
                    <div key={idx} className="flex flex-col items-center justify-center text-center">
                        <span className="text-[10px] opacity-50 mb-0.5">
                            {new Date(date).toLocaleDateString('zh-CN', { weekday: 'short' })}
                        </span>
                        {code !== undefined && getWeatherIcon(code, 1, "w-5 h-5")}
                        <span className="text-[10px] font-medium mt-0.5 opacity-80 leading-none">
                            {max}°/{min}°
                        </span>
                    </div>
                )
            })}
         </div>
      </div>
    );
  }

  // 1. Default (Vertical 2x2) - Optimized spacing
  return (
    <div
      className={`${containerClass} flex flex-col items-center justify-center p-3`}
      onClick={() => !isEditMode && setShowSearch(true)}
    >
      {/* Icon */}
      <div className="mb-2 scale-110">
        {weather && getWeatherIcon(weather.weatherCode, weather.isDay, "w-10 h-10")}
      </div>

      {/* Temperature */}
      <div className="text-4xl font-light tracking-tight leading-none drop-shadow-md">
        {weather?.temperature}°
      </div>

      {/* High/Low temps */}
      <div className="flex gap-3 text-xs font-medium opacity-70 mt-2">
        <span>H: {weather?.maxTemp}°</span>
        <span>L: {weather?.minTemp}°</span>
      </div>

      {/* Location */}
      <div className="flex items-center gap-1 mt-2 text-[10px] font-medium opacity-50 hover:opacity-100 transition-opacity bg-black/5 dark:bg-white/10 px-2 py-0.5 rounded-full">
        <MapPin size={8} />
        <span className="truncate max-w-[80px]">{weather?.locationName}</span>
      </div>
    </div>
  );
}
