export interface UnsplashImage {
  id: string;
  category: 'nature' | 'city' | 'minimal' | 'abstract';
  previewUrl: string;
  fullUrl: string;
  author: string;
}

export const UNSPLASH_CATEGORIES = [
  { id: 'nature', name: '自然' },
  { id: 'city', name: '城市' },
  { id: 'minimal', name: '极简' },
  { id: 'abstract', name: '抽象' },
] as const;

export const UNSPLASH_IMAGES: UnsplashImage[] = [
  // Nature
  { id: 'nature-1', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?q=80&w=1920', author: 'Patrick Hendry' },
  { id: 'nature-2', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=1920', author: 'Lukasz Szmigiel' },
  { id: 'nature-3', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=1920', author: 'V2osk' },
  { id: 'nature-4', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1501854140884-074cf2b2b3af?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1501854140884-074cf2b2b3af?q=80&w=1920', author: 'Simon Matzinger' },
  { id: 'nature-5', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?q=80&w=1920', author: 'David Marcu' },
  { id: 'nature-6', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1426604966848-d7adac402bff?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1426604966848-d7adac402bff?q=80&w=1920', author: 'Adam Chang' },
  { id: 'nature-7', category: 'nature', previewUrl: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?q=80&w=1920', author: 'Luca Bravo' },

  // City
  { id: 'city-1', category: 'city', previewUrl: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?q=80&w=1920', author: 'Pedro Lastra' },
  { id: 'city-2', category: 'city', previewUrl: 'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b?q=80&w=1920', author: 'Ben O\'Bro' },
  { id: 'city-3', category: 'city', previewUrl: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1519501025264-65ba15a82390?q=80&w=1920', author: 'Florian Wehde' },
  { id: 'city-4', category: 'city', previewUrl: 'https://images.unsplash.com/photo-1449824913929-651196d2858f?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1449824913929-651196d2858f?q=80&w=1920', author: 'Jamie Davies' },
  { id: 'city-5', category: 'city', previewUrl: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?q=80&w=1920', author: 'Denys Nevozhai' },
  { id: 'city-6', category: 'city', previewUrl: 'https://images.unsplash.com/photo-1444723121867-f602db712d4d?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1444723121867-f602db712d4d?q=80&w=1920', author: 'Anders Jildén' },

  // Minimal
  { id: 'minimal-1', category: 'minimal', previewUrl: 'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?q=80&w=1920', author: 'Wing Ho' },
  { id: 'minimal-2', category: 'minimal', previewUrl: 'https://images.unsplash.com/photo-1487147264018-f937fba0c817?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1487147264018-f937fba0c817?q=80&w=1920', author: 'Martin Jernberg' },
  { id: 'minimal-3', category: 'minimal', previewUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1920', author: 'Dawid Zawiła' },
  { id: 'minimal-4', category: 'minimal', previewUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=1920', author: 'Nandhu Kumar' },
  { id: 'minimal-5', category: 'minimal', previewUrl: 'https://images.unsplash.com/photo-1458682625221-3a45f8a844c7?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1458682625221-3a45f8a844c7?q=80&w=1920', author: 'Roland Hechanova' },

  // Abstract
  { id: 'abstract-1', category: 'abstract', previewUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=1920', author: 'Codioful' },
  { id: 'abstract-2', category: 'abstract', previewUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=1920', author: 'Geio Tischler' },
  { id: 'abstract-3', category: 'abstract', previewUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1920', author: 'Milad Fakurian' },
  { id: 'abstract-4', category: 'abstract', previewUrl: 'https://images.unsplash.com/photo-1614850523060-8da1d56ae167?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1614850523060-8da1d56ae167?q=80&w=1920', author: 'SIMON LEE' },
  { id: 'abstract-5', category: 'abstract', previewUrl: 'https://images.unsplash.com/photo-1604076913837-52ab5629fba9?q=80&w=400', fullUrl: 'https://images.unsplash.com/photo-1604076913837-52ab5629fba9?q=80&w=1920', author: 'Pawel Czerwinski' },
];