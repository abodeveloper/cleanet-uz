/**
 * Logistika demo ma'lumoti va tracker simulyatori ULASHADIGAN qiymatlar
 * (`seed-demo-logistics.ts`, `tracker-simulate.ts`). Alohida faylda: seed
 * skriptini import qilish uni ishga tushirib yuborardi.
 */
/** Demo mashinalar — tracker ID'lari simulyator bilan bir xil. */
export const DEMO_VEHICLES = [
  { name: 'Damas', plate: '01D101MO', tracker: 'DEMOT1', sim: '+998935550101' },
  { name: 'Labo', plate: '01D202MO', tracker: 'DEMOT2', sim: '+998935550102' },
  { name: 'Cobalt', plate: '01D303MO', tracker: 'DEMOT3', sim: '+998935550103' },
] as const;


/** Toshkent mahallalari — mijozlar va GPS yo'llari shu nuqtalar orasida. */
export const PLACES = [
  { name: 'Chilonzor tumani, 12-kvartal, 18-uy', lat: 41.2758, lng: 69.1985 },
  { name: 'Yunusobod tumani, 5-mavze, 31-uy', lat: 41.3672, lng: 69.2869 },
  { name: "Mirzo Ulug'bek tumani, Buyuk Ipak yo'li 55", lat: 41.3263, lng: 69.3352 },
  { name: 'Sergeli tumani, Yangi Sergeli 7', lat: 41.229, lng: 69.219 },
  { name: 'Yakkasaroy tumani, Shota Rustaveli 22', lat: 41.287, lng: 69.258 },
  { name: 'Olmazor tumani, Qorasaroy 14', lat: 41.348, lng: 69.214 },
  { name: 'Yashnobod tumani, Aviasozlar 3-mavze', lat: 41.293, lng: 69.342 },
  { name: 'Shayxontohur tumani, Navoiy 40', lat: 41.326, lng: 69.228 },
  { name: 'Uchtepa tumani, 23-mavze, 9-uy', lat: 41.296, lng: 69.177 },
  { name: 'Mirobod tumani, Oybek 18', lat: 41.296, lng: 69.279 },
];
