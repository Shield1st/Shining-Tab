export interface UnsplashImage {
  id: string;
  category: 'nature' | 'city' | 'minimal' | 'abstract' | 'architecture' | 'technology';
  previewUrl: string;
  fullUrl: string;
  author: string;
}

export const UNSPLASH_CATEGORIES = [
  { id: 'nature', name: '自然' },
  { id: 'city', name: '城市' },
  { id: 'minimal', name: '极简' },
  { id: 'abstract', name: '抽象' },
  { id: 'architecture', name: '建筑' },
  { id: 'technology', name: '科技' },
] as const;

// Helper to generate URL
const makeUrl = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?q=80&w=${w}`;

export const UNSPLASH_IMAGES: UnsplashImage[] = [
  // --- Nature ---
  { id: 'nature-1', category: 'nature', author: 'Patrick Hendry', previewUrl: makeUrl('1472214103451-9374bd1c798e', 400), fullUrl: makeUrl('1472214103451-9374bd1c798e', 1920) },
  { id: 'nature-2', category: 'nature', author: 'Lukasz Szmigiel', previewUrl: makeUrl('1441974231531-c6227db76b6e', 400), fullUrl: makeUrl('1441974231531-c6227db76b6e', 1920) },
  { id: 'nature-3', category: 'nature', author: 'V2osk', previewUrl: makeUrl('1470071459604-3b5ec3a7fe05', 400), fullUrl: makeUrl('1470071459604-3b5ec3a7fe05', 1920) },
  { id: 'nature-4', category: 'nature', author: 'Simon Matzinger', previewUrl: makeUrl('1501854140884-074cf2b2b3af', 400), fullUrl: makeUrl('1501854140884-074cf2b2b3af', 1920) },
  { id: 'nature-5', category: 'nature', author: 'David Marcu', previewUrl: makeUrl('1469474968028-56623f02e42e', 400), fullUrl: makeUrl('1469474968028-56623f02e42e', 1920) },
  { id: 'nature-6', category: 'nature', author: 'Adam Chang', previewUrl: makeUrl('1426604966848-d7adac402bff', 400), fullUrl: makeUrl('1426604966848-d7adac402bff', 1920) },
  { id: 'nature-7', category: 'nature', author: 'Luca Bravo', previewUrl: makeUrl('1470770841072-f978cf4d019e', 400), fullUrl: makeUrl('1470770841072-f978cf4d019e', 1920) },
  { id: 'nature-8', category: 'nature', author: 'Ken Cheung', previewUrl: makeUrl('1504198458649-3128b932f49e', 400), fullUrl: makeUrl('1504198458649-3128b932f49e', 1920) },
  { id: 'nature-9', category: 'nature', author: 'Sébastien Goldberg', previewUrl: makeUrl('1497449493050-aad1e7cad165', 400), fullUrl: makeUrl('1497449493050-aad1e7cad165', 1920) },
  { id: 'nature-10', category: 'nature', author: 'Bailey Zindel', previewUrl: makeUrl('1483086431886-3594a8979545', 400), fullUrl: makeUrl('1483086431886-3594a8979545', 1920) },
  { id: 'nature-11', category: 'nature', author: 'Casey Horner', previewUrl: makeUrl('1500534623283-312aade485b7', 400), fullUrl: makeUrl('1500534623283-312aade485b7', 1920) },
  { id: 'nature-12', category: 'nature', author: 'Dave Hoefler', previewUrl: makeUrl('1508739776765-5049f63284ba', 400), fullUrl: makeUrl('1508739776765-5049f63284ba', 1920) },
  { id: 'nature-13', category: 'nature', author: 'Eberhard Grossgasteiger', previewUrl: makeUrl('1483356256511-b48749959172', 400), fullUrl: makeUrl('1483356256511-b48749959172', 1920) },
  { id: 'nature-14', category: 'nature', author: 'Kristopher Roller', previewUrl: makeUrl('1493130952181-4f6c941076cb', 400), fullUrl: makeUrl('1493130952181-4f6c941076cb', 1920) },
  { id: 'nature-15', category: 'nature', author: 'Tim Swaan', previewUrl: makeUrl('1475113548554-5a36f1f523d6', 400), fullUrl: makeUrl('1475113548554-5a36f1f523d6', 1920) },

  // --- City ---
  { id: 'city-1', category: 'city', author: 'Pedro Lastra', previewUrl: makeUrl('1477959858617-67f85cf4f1df', 400), fullUrl: makeUrl('1477959858617-67f85cf4f1df', 1920) },
  { id: 'city-2', category: 'city', author: 'Ben O\'Bro', previewUrl: makeUrl('1480714378408-67cf0d13bc1b', 400), fullUrl: makeUrl('1480714378408-67cf0d13bc1b', 1920) },
  { id: 'city-3', category: 'city', author: 'Florian Wehde', previewUrl: makeUrl('1519501025264-65ba15a82390', 400), fullUrl: makeUrl('1519501025264-65ba15a82390', 1920) },
  { id: 'city-4', category: 'city', author: 'Jamie Davies', previewUrl: makeUrl('1449824913929-651196d2858f', 400), fullUrl: makeUrl('1449824913929-651196d2858f', 1920) },
  { id: 'city-5', category: 'city', author: 'Denys Nevozhai', previewUrl: makeUrl('1514565131-fce0801e5785', 400), fullUrl: makeUrl('1514565131-fce0801e5785', 1920) },
  { id: 'city-6', category: 'city', author: 'Anders Jildén', previewUrl: makeUrl('1444723121867-f602db712d4d', 400), fullUrl: makeUrl('1444723121867-f602db712d4d', 1920) },
  { id: 'city-7', category: 'city', author: 'Sean Pollock', previewUrl: makeUrl('1480072723804-36652b0c18e3', 400), fullUrl: makeUrl('1480072723804-36652b0c18e3', 1920) },
  { id: 'city-8', category: 'city', author: 'Alex Knight', previewUrl: makeUrl('1486325212027-8081e485255e', 400), fullUrl: makeUrl('1486325212027-8081e485255e', 1920) },
  { id: 'city-9', category: 'city', author: 'Osman Rana', previewUrl: makeUrl('1496442226666-8d4d0e62e6e9', 400), fullUrl: makeUrl('1496442226666-8d4d0e62e6e9', 1920) },
  { id: 'city-10', category: 'city', author: 'Andrea Cau', previewUrl: makeUrl('1518430271229-e4777929c554', 400), fullUrl: makeUrl('1518430271229-e4777929c554', 1920) },
  { id: 'city-11', category: 'city', author: 'Jürgen Scheeff', previewUrl: makeUrl('1470075801209-17f9e15fcedf', 400), fullUrl: makeUrl('1470075801209-17f9e15fcedf', 1920) },
  { id: 'city-12', category: 'city', author: 'Chuttersnap', previewUrl: makeUrl('1495571246968-6387741276db', 400), fullUrl: makeUrl('1495571246968-6387741276db', 1920) },

  // --- Minimal ---
  { id: 'minimal-1', category: 'minimal', author: 'Wing Ho', previewUrl: makeUrl('1494438639946-1ebd1d20bf85', 400), fullUrl: makeUrl('1494438639946-1ebd1d20bf85', 1920) },
  { id: 'minimal-2', category: 'minimal', author: 'Martin Jernberg', previewUrl: makeUrl('1487147264018-f937fba0c817', 400), fullUrl: makeUrl('1487147264018-f937fba0c817', 1920) },
  { id: 'minimal-3', category: 'minimal', author: 'Dawid Zawiła', previewUrl: makeUrl('1507525428034-b723cf961d3e', 400), fullUrl: makeUrl('1507525428034-b723cf961d3e', 1920) },
  { id: 'minimal-4', category: 'minimal', author: 'Nandhu Kumar', previewUrl: makeUrl('1464822759023-fed622ff2c3b', 400), fullUrl: makeUrl('1464822759023-fed622ff2c3b', 1920) },
  { id: 'minimal-5', category: 'minimal', author: 'Roland Hechanova', previewUrl: makeUrl('1458682625221-3a45f8a844c7', 400), fullUrl: makeUrl('1458682625221-3a45f8a844c7', 1920) },
  { id: 'minimal-6', category: 'minimal', author: 'Bench Accounting', previewUrl: makeUrl('1457369055297-d4c425e37532', 400), fullUrl: makeUrl('1457369055297-d4c425e37532', 1920) },
  { id: 'minimal-7', category: 'minimal', author: 'Fabio Mangione', previewUrl: makeUrl('1471958680802-1345a694ba6d', 400), fullUrl: makeUrl('1471958680802-1345a694ba6d', 1920) },
  { id: 'minimal-8', category: 'minimal', author: 'Kari Shea', previewUrl: makeUrl('1488998427799-e3362cec87c3', 400), fullUrl: makeUrl('1488998427799-e3362cec87c3', 1920) },
  { id: 'minimal-9', category: 'minimal', author: 'Annie Spratt', previewUrl: makeUrl('1496065187959-7f07b8353c55', 400), fullUrl: makeUrl('1496065187959-7f07b8353c55', 1920) },
  { id: 'minimal-10', category: 'minimal', author: 'Markus Spiske', previewUrl: makeUrl('1510843485504-374b1829b410', 400), fullUrl: makeUrl('1510843485504-374b1829b410', 1920) },

  // --- Abstract ---
  { id: 'abstract-1', category: 'abstract', author: 'Codioful', previewUrl: makeUrl('1550684848-fac1c5b4e853', 400), fullUrl: makeUrl('1550684848-fac1c5b4e853', 1920) },
  { id: 'abstract-2', category: 'abstract', author: 'Geio Tischler', previewUrl: makeUrl('1541701494587-cb58502866ab', 400), fullUrl: makeUrl('1541701494587-cb58502866ab', 1920) },
  { id: 'abstract-3', category: 'abstract', author: 'Milad Fakurian', previewUrl: makeUrl('1618005182384-a83a8bd57fbe', 400), fullUrl: makeUrl('1618005182384-a83a8bd57fbe', 1920) },
  { id: 'abstract-4', category: 'abstract', author: 'SIMON LEE', previewUrl: makeUrl('1614850523060-8da1d56ae167', 400), fullUrl: makeUrl('1614850523060-8da1d56ae167', 1920) },
  { id: 'abstract-5', category: 'abstract', author: 'Pawel Czerwinski', previewUrl: makeUrl('1604076913837-52ab5629fba9', 400), fullUrl: makeUrl('1604076913837-52ab5629fba9', 1920) },
  { id: 'abstract-6', category: 'abstract', author: 'Jr Korpa', previewUrl: makeUrl('1550751827-4bd374c3f58b', 400), fullUrl: makeUrl('1550751827-4bd374c3f58b', 1920) },
  { id: 'abstract-7', category: 'abstract', author: 'Lucas Benjamin', previewUrl: makeUrl('1506318137071-a8bcbf7fe5ed', 400), fullUrl: makeUrl('1506318137071-a8bcbf7fe5ed', 1920) },
  { id: 'abstract-8', category: 'abstract', author: 'Daniele Levis Pelusi', previewUrl: makeUrl('1485627658391-1365e4e0dbfe', 400), fullUrl: makeUrl('1485627658391-1365e4e0dbfe', 1920) },
  { id: 'abstract-9', category: 'abstract', author: 'Joel Filipe', previewUrl: makeUrl('1488229297570-40f29f087449', 400), fullUrl: makeUrl('1488229297570-40f29f087449', 1920) },
  { id: 'abstract-10', category: 'abstract', author: 'Rodion Kutsaev', previewUrl: makeUrl('1509666537727-92123855761a', 400), fullUrl: makeUrl('1509666537727-92123855761a', 1920) },

  // --- Architecture ---
  { id: 'arch-1', category: 'architecture', author: 'Simone Hutsch', previewUrl: makeUrl('1516455594105-6d9945858bee', 400), fullUrl: makeUrl('1516455594105-6d9945858bee', 1920) },
  { id: 'arch-2', category: 'architecture', author: 'Joel Filipe', previewUrl: makeUrl('1485627941502-d2e642960b02', 400), fullUrl: makeUrl('1485627941502-d2e642960b02', 1920) },
  { id: 'arch-3', category: 'architecture', author: 'Jared Rice', previewUrl: makeUrl('1495036593914-a5b0d4590b08', 400), fullUrl: makeUrl('1495036593914-a5b0d4590b08', 1920) },
  { id: 'arch-4', category: 'architecture', author: 'Anders Jildén', previewUrl: makeUrl('1486718448742-164392ec81e5', 400), fullUrl: makeUrl('1486718448742-164392ec81e5', 1920) },
  { id: 'arch-5', category: 'architecture', author: 'Alex Vasey', previewUrl: makeUrl('1483653364400-eedcfb9f1ee0', 400), fullUrl: makeUrl('1483653364400-eedcfb9f1ee0', 1920) },

  // --- Technology ---
  { id: 'tech-1', category: 'technology', author: 'Alex Knight', previewUrl: makeUrl('1484662020986-75935d2ebc66', 400), fullUrl: makeUrl('1484662020986-75935d2ebc66', 1920) },
  { id: 'tech-2', category: 'technology', author: 'Christopher Gower', previewUrl: makeUrl('1519389950473-47ba0277781c', 400), fullUrl: makeUrl('1519389950473-47ba0277781c', 1920) },
  { id: 'tech-3', category: 'technology', author: 'Christian Wiediger', previewUrl: makeUrl('1518770660439-4636190af475', 400), fullUrl: makeUrl('1518770660439-4636190af475', 1920) },
  { id: 'tech-4', category: 'technology', author: 'Taras Shypka', previewUrl: makeUrl('1526374965328-7f61d4dc18c5', 400), fullUrl: makeUrl('1526374965328-7f61d4dc18c5', 1920) },
  { id: 'tech-5', category: 'technology', author: 'Lorenzo Herrera', previewUrl: makeUrl('1550745165-9bc0b252726f', 400), fullUrl: makeUrl('1550745165-9bc0b252726f', 1920) }
];
