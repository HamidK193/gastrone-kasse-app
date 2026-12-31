// Startliste für ein leeres Lager, gemeinsam für App und Web: Zutaten und Waren, die die Speisekarte (scripts/pilot/card.ts)
// selbst nennt, mit der Gruppe für den ersten Vorschlag an Ordnern. Reine Daten ohne Importe, damit auch ein Node-Skript sie
// lesen kann. Keine Bestände, Preise oder Lieferanten. Was die Karte nicht benennt (etwa Teigmischungen oder die Basis der
// Schorlen), fehlt hier und wird von Hand erfasst.
export type StarterUnit = 'g' | 'ml' | 'Stück';
export type StarterSupply = { group: string; name: string; unit: StarterUnit };

const group = (name: string, unit: StarterUnit, names: string[]): StarterSupply[] => names.map(row => ({ group: name, name: row, unit }));

export const stockStarter: readonly StarterSupply[] = [
  ...group('Milch & Pflanzendrinks', 'ml', ['Kuhmilch', 'Laktosefreie Milch', 'Haferdrink', 'Sojadrink', 'Mandeldrink', 'Kokosdrink', 'Sahne']),
  ...group('Kaffee, Tee & Kakao', 'g', ['Espressobohnen', 'Matcha', 'Chai', 'Trinkschokolade', 'Weiße Trinkschokolade',
    'Schwarztee', 'Grüntee', 'Rooibostee', 'Früchtetee', 'Kräutertee', 'Minze', 'Ingwer']),
  ...group('Säfte & Obst', 'ml', ['Apfelsaft', 'Maracujasaft', 'Traubensaft', 'Johannisbeersaft']),
  ...group('Säfte & Obst', 'Stück', ['Orangen', 'Zitronen']),
  ...group('Fruchtpürees', 'g', ['Himbeerpüree', 'Blaubeerpüree', 'Mangopüree', 'Erdbeerpüree']),
  ...group('Softgetränke & Wasser', 'Stück', ['Coca-Cola 0,2 l', 'Coca-Cola Zero 0,2 l', 'Fanta 0,2 l', 'Sprite 0,2 l', 'Mezzo Mix 0,2 l', 'Orangina 0,2 l',
    'Wasser Classic 0,25 l', 'Wasser Classic 0,5 l', 'Wasser Naturell 0,25 l', 'Wasser Naturell 0,5 l']),
  ...group('Eier, Käse & Joghurt', 'Stück', ['Eier']),
  ...group('Eier, Käse & Joghurt', 'g', ['Feta', 'Joghurt']),
  ...group('Brot', 'Stück', ['Bauernbrot', 'Vollkornbrot', 'Vollkorntoast', 'Brioche', 'Glutenfreies Brot']),
  ...group('Fleisch & Fisch', 'g', ['Bacon', 'Sucuk', 'Räucherlachs']),
  ...group('Gemüse & Aufstriche', 'Stück', ['Avocados']),
  ...group('Gemüse & Aufstriche', 'g', ['Guacamole', 'Hummus', 'Rote Bete', 'Chili-Mayo', 'Chiliflocken']),
  ...group('Süßes, Sirup & Eis', 'g', ['Honig', 'Apfelmus', 'Vanilleeis', 'Açaí', 'Haferflocken']),
  ...group('Süßes, Sirup & Eis', 'ml', ['Agavensirup', 'Ahornsirup', 'Kaffeesirup']),
  ...group('Kuchen', 'Stück', ['Käsekuchen', 'Karottenkuchen', 'Karotte-Walnuss-Kuchen', 'Himbeer-Nuss-Kuchen', 'Kirsch-Streuselkuchen', 'Zwetschge-Streuselkuchen',
    'Schoko-Birne-Kuchen', 'Nuss-Schoko-Kuchen', 'Double-Schoko-Kuchen', 'Apfelkuchen', 'Maracuja-Käsekuchen', 'San Sebastian Cheesecake', 'Zimtschnecken']),
];

/** Dieselbe Liste als Ordner mit den Namen ihrer Zutaten, in der Reihenfolge der Startliste. */
export const starterFolders: readonly { name: string; supplies: readonly string[] }[] = [...new Set(stockStarter.map(row => row.group))]
  .map(name => ({ name, supplies: stockStarter.filter(row => row.group === name).map(row => row.name) }));
