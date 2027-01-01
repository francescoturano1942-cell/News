/* Tutte le fonti dell'app: per aggiungere un argomento si tocca solo questo file. */
const G = (q, giorni) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:' + (giorni || 7) + 'd') + '&hl=it&gl=IT&ceid=IT:it';
const ANSA = s => `https://www.ansa.it/sito/notizie/${s}/${s}_rss.xml`;
/* ogni feed: [nome, indirizzo, filtro facoltativo sul testo] */
const SEZIONI = {
  cronaca: { nome: 'Cronaca', c: '#d4001a', c2: '#8f0013', ci: '#fff', tab: {
    tutto: ['Ultime', [['ANSA', ANSA('cronaca')], ['ANSA', ANSA('topnews')], ['ANSA', ANSA('mondo')], ['Google News', 'https://news.google.com/rss?hl=it&gl=IT&ceid=IT:it']]],
    italia: ['Italia', [['ANSA', ANSA('cronaca')]]],
    roma: ['Roma', [['Google News', G('Roma cronaca', 2)]]],
    mondo: ['Mondo', [['ANSA', ANSA('mondo')]]] } },
  sport: { nome: 'Sport', c: '#0b5c2e', c2: '#06391c', ci: '#fff', tab: {
    asroma: ['AS Roma', [['Romanews', 'https://www.romanews.eu/feed/'], ['Google News', G('"AS Roma" calcio', 3)]], '#8e1f2f', '#ffc72c'],
    virtus: ['Virtus Roma', [['Google News', G('"Virtus Roma" basket', 30)]], '#0a3a82', '#ffb81c'],
    f1: ['Formula 1', [['Motorsport', 'https://it.motorsport.com/rss/f1/news/'], ['Google News', G('"Formula 1"', 3)]], '#c8001e', '#fff'],
    lakers: ['Lakers', [['NBA Religion', 'https://www.nbareligion.com/feed/', /lakers/i], ['Google News', G('Lakers NBA', 7)]], '#552583', '#fdb927'],
    nba: ['NBA', [['NBA Religion', 'https://www.nbareligion.com/feed/'], ['Google News', G('NBA basket', 3)]], '#17408b', '#fff'],
    altro: ['Altro sport', [['ANSA', ANSA('sport')]]] } },
  economia: { nome: 'Economia', c: '#12324a', c2: '#071a29', ci: '#fff', tab: {
    indici: ['Borse'], cambi: ['Cambi'],
    notizie: ['Notizie', [['ANSA', ANSA('economia')], ['Google News', G('borsa mercati economia', 2)]]] } },
  cinema: { nome: 'Cinema Roma', c: '#5a1246', c2: '#330726', ci: '#fff', tab: { film: ['Per film'], sale: ['Per cinema'] } },
  metal: { nome: 'Heavy metal', c: '#111', c2: '#3a0008', ci: '#fff', tab: {
    tutto: ['Tutto', [['TrueMetal', 'https://www.truemetal.it/feed'], ['Metalitalia', 'https://metalitalia.com/feed/']]],
    concerti: ['Concerti', [['TrueMetal', 'https://www.truemetal.it/feed', /concert|tour|live|festival|\bdat[ae]\b/i], ['Metalitalia', 'https://metalitalia.com/feed/', /concert|tour|festival|\bdat[ae]\b/i], ['Google News', G('concerto metal Italia', 14)]]] } },
  fumetti: { nome: 'Fumetti e manga', c: '#ffd400', c2: '#ff9f00', ci: '#111', tab: {
    tutto: ['Tutto', [['MangaForever', 'https://www.mangaforever.net/feed'], ['Lo Spazio Bianco', 'https://www.lospaziobianco.it/feed/'], ['Google News', G('fumetti OR manga', 5)]]],
    fumetti: ['Fumetti', [['Lo Spazio Bianco', 'https://www.lospaziobianco.it/feed/'], ['Google News', G('fumetti OR "Sergio Bonelli" OR "Panini Comics"', 7)]]],
    manga: ['Manga', [['MangaForever', 'https://www.mangaforever.net/feed'], ['Google News', G('manga OR "Star Comics" OR "J-Pop Manga"', 7)]]] } }
};
const INDICI = [
  ['Italia', [['FTSEMIB.MI', 'FTSE MIB']]],
  ['Europa', [['^STOXX50E', 'Euro Stoxx 50'], ['^STOXX', 'Stoxx 600'], ['^GDAXI', 'DAX Francoforte'], ['^FCHI', 'CAC 40 Parigi'], ['^FTSE', 'FTSE 100 Londra'], ['^IBEX', 'IBEX 35 Madrid'], ['^SSMI', 'SMI Zurigo']]],
  ['Stati Uniti', [['^GSPC', 'S&P 500'], ['^DJI', 'Dow Jones'], ['^IXIC', 'Nasdaq'], ['^NDX', 'Nasdaq 100'], ['^RUT', 'Russell 2000']]],
  ['Asia', [['^N225', 'Nikkei Tokyo'], ['^HSI', 'Hang Seng Hong Kong'], ['000001.SS', 'Shanghai'], ['^KS11', 'KOSPI Seul'], ['^TWII', 'Taiwan'], ['^BSESN', 'Sensex Mumbai']]]
];
const CAMBI = [
  ['Euro', [['EURUSD=X', 'Euro / Dollaro'], ['EURGBP=X', 'Euro / Sterlina'], ['EURJPY=X', 'Euro / Yen'], ['EURCHF=X', 'Euro / Franco svizzero'], ['EURCNY=X', 'Euro / Yuan']]],
  ['Sterlina e dollaro', [['GBPUSD=X', 'Sterlina / Dollaro'], ['GBPJPY=X', 'Sterlina / Yen'], ['USDJPY=X', 'Dollaro / Yen'], ['USDCHF=X', 'Dollaro / Franco svizzero']]]
];
const CS = 'https://www.comingsoon.it/cinema/roma/';
const SALE = 'Adriano Multisala|adriano-multisala/467;Alhambra|alhambra/469;Andromeda|andromeda/473;Antares|antares/474;Apollo 11|apollo-11/4481;Atlantic|atlantic/483;Azzurro Scipioni|azzurro-scipioni/485;Barberini|barberini/486;Broadway|broadway/487;Caravaggio|caravaggio/491;Casa del Cinema|casa-del-cinema/4989;Cineclub Alphaville|cineclub-alphaville/1624;Cineland|cineland/495;Cinema Teatro S. Timoteo|cinema-teatro-s-timoteo/5267;Cinema Troisi|cinema-troisi/547;Dei Piccoli|dei-piccoli/498;Delle Provincie d\'Essai|delle-provincie-d-essai/500;Don Bosco|don-bosco/501;Doria|doria/502;Eden|eden/504;Eurcine|eurcine/508;Farnese|farnese/510;FCE Majestic|fce-majestic/6301;Giulio Cesare|giulio-cesare/515;Greenwich|greenwich/517;Intrastevere|intrastevere/520;Jolly|jolly/521;Lux|lux/525;Madison|madison/526;Mignon|mignon/529;Nuovo Cinema Aquila|nuovo-cinema-aquila/5031;Nuovo Olimpia|nuovo-olimpia/531;Nuovo Sacher|nuovo-sacher/532;Nuovo Teatro Ateneo|nuovo-teatro-ateneo/6290;Odeon Multiscreen|odeon-multiscreen/533;Quattro Fontane|quattro-fontane/537;Savoy|savoy/549;The Screen Cinemas Roma Ottavia|the-screen-cinemas-roma-ottavia/1678;The Space Cinema Moderno|the-space-cinema-moderno/558;The Space Cinema Parco de\' Medici|the-space-cinema-parco-de-medici/557;Tibur|tibur/551;Tiziano d\'Essai|tiziano-d-essai/552;Trianon|trianon/553;UCI Cinemas Porta di Roma|uci-cinemas-porta-di-roma/4997;UCI Cinemas Roma Est|uci-cinemas-roma-est/4916;UCI Luxe Maximo|uci-luxe-maximo/6000'
  .split(';').map(x => { const [n, p] = x.split('|'); return { n, u: CS + p + '/' } });
