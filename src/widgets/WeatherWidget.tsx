import { useState, useEffect } from 'react';
import { Cloud, CloudRain, CloudSun, Moon, Sun, Loader2, MapPin, RefreshCw, Check } from 'lucide-react';

interface WeatherData {
  temperature: number;
  weatherCode: number;
  isDay: number;
  minTemp?: number;
  maxTemp?: number;
  locationName?: string;
}

export function WeatherWidget() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [cityQuery, setCityQuery] = useState('');

  // Load cached weather on mount
  useEffect(() => {
    const cached = localStorage.getItem('nexus_weather');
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
        locationName: name || 'Local Weather',
      };

      setWeather(weatherData);
      localStorage.setItem('nexus_weather', JSON.stringify({
        data: weatherData,
        timestamp: Date.now()
      }));
      setShowSearch(false);
    } catch (err) {
      setError('Failed to load weather');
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
      const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`);
      const data = await res.json();
      
      if (!data.results || data.results.length === 0) {
        setError('City not found');
        setLoading(false);
        return;
      }
      
      const city = data.results[0];
      fetchWeather(city.latitude, city.longitude, city.name);
    } catch (e) {
      setError('Search failed');
      setLoading(false);
    }
  };

  const handleGetLocation = () => {
    setLoading(true);
    setError(null);
    if (!navigator.geolocation) {
      setError('Geolocation not supported');
      setLoading(false);
      setShowSearch(true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        fetchWeather(position.coords.latitude, position.coords.longitude, 'Current Location');
      },
      () => {
        setError('Permission denied');
        setLoading(false);
        setShowSearch(true); // Auto show search if permission denied
      }
    );
  };

  // WMO Weather Code to Icon
  const getWeatherIcon = (code: number, isDay: number) => {
    const className = "w-14 h-14 drop-shadow-lg filter transition-all";
    if (code === 0) return isDay ? <Sun className={`${className} text-amber-500 dark:text-amber-400`} /> : <Moon className={`${className} text-indigo-500 dark:text-indigo-200`} />;
    if (code <= 3) return <CloudSun className={`${className} text-zinc-600 dark:text-white`} />; // Pure white cloud in dark mode
    if (code <= 48) return <Cloud className={`${className} text-zinc-500 dark:text-white`} />;
    if (code <= 67) return <CloudRain className={`${className} text-blue-500 dark:text-blue-300`} />;
    if (code <= 82) return <CloudRain className={`${className} text-blue-600 dark:text-blue-400`} />;
    return <Cloud className={`${className} text-zinc-500 dark:text-white`} />;
  };

  if (showSearch || (!weather && !loading && !error)) {
     return (
       <div className="flex flex-col items-center justify-center h-full p-4">
         {!showSearch ? (
           <button 
             onClick={handleGetLocation}
             className="flex flex-col items-center gap-2 group text-zinc-700 dark:text-white hover:scale-105 transition-transform"
           >
             <MapPin className="w-8 h-8 drop-shadow-md" />
             <span className="text-xs font-semibold drop-shadow-md">开启天气</span>
           </button>
         ) : (
           <form onSubmit={handleCitySearch} className="w-full relative">
             <input
               autoFocus
               type="text"
               placeholder="Beijing..."
               className="w-full pl-3 pr-8 py-2 rounded-xl bg-white/60 dark:bg-white/10 border border-white/40 dark:border-white/20 text-sm text-zinc-800 dark:text-white placeholder-zinc-500 dark:placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 backdrop-blur-xl shadow-lg"
               value={cityQuery}
               onChange={(e) => setCityQuery(e.target.value)}
             />
             <button 
                type="submit" 
                className="absolute right-2 top-2 text-zinc-500 dark:text-white/70 hover:text-indigo-600 dark:hover:text-white"
                disabled={loading}
             >
                {loading ? <Loader2 size={14} className="animate-spin"/> : <Check size={14}/>}
             </button>
           </form>
         )}
       </div>
     );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-400 dark:text-white/50" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-2">
        <span className="text-xs font-medium text-red-500 dark:text-red-300 drop-shadow-sm mb-2">{error}</span>
        <button onClick={() => setShowSearch(true)} className="p-2 rounded-full bg-white/50 dark:bg-white/10 hover:bg-white/80 text-zinc-700 dark:text-white backdrop-blur-md shadow-sm">
          <RefreshCw size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-center items-center h-full w-full text-zinc-800 dark:text-white select-none">
      <div className="flex items-center gap-5">
        <div className="flex flex-col items-end">
            <button 
                onClick={() => setShowSearch(true)}
                className="text-sm font-semibold opacity-70 hover:opacity-100 transition-opacity flex items-center gap-1 drop-shadow-sm"
            >
                {weather?.locationName}
                <MapPin size={12} />
            </button>
            <div className="text-6xl font-light tracking-tighter mt-0 leading-none drop-shadow-lg">
                {weather?.temperature}°
            </div>
            <div className="flex gap-3 text-xs font-medium opacity-80 mt-2">
                <span className="drop-shadow-sm">H: {weather?.maxTemp}°</span>
                <span className="drop-shadow-sm">L: {weather?.minTemp}°</span>
            </div>
        </div>
        
        <div className="flex flex-col items-center justify-center pl-4 border-l border-zinc-400/20 dark:border-white/10 py-1">
          {weather && getWeatherIcon(weather.weatherCode, weather.isDay)}
        </div>
      </div>
    </div>
  );
}