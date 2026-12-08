import type { Suggestions } from "@/lib/ai/schemas";

/** Hand-written suggestions for well-known stops, used when the AI service is unavailable. */
export const CURATED: Record<string, Suggestions> = {
  delhi: {
    see: [
      { name: "Humayun's Tomb", why: "Mughal garden tomb, quieter than the Red Fort" },
      { name: "Old Delhi lanes", why: "Chandni Chowk on foot or by cycle rickshaw" },
      { name: "Lodhi Garden", why: "Shady walk with 15th-century tombs" },
    ],
    eat: [
      { name: "Paranthe Wali Gali", why: "Stuffed parathas since the 1870s" },
      { name: "Chole bhature", why: "A North Indian breakfast staple" },
    ],
    bestTime: "Early morning for monuments; Old Delhi after 10 AM when shops open.",
    tip: "The metro is the fastest way across the city.",
  },
  jaipur: {
    see: [
      { name: "Amber Fort", why: "Hilltop fort; go at opening time to beat crowds" },
      { name: "Hawa Mahal", why: "Best seen from the cafés opposite at sunrise" },
      { name: "Nahargarh Fort", why: "Sunset view over the pink city" },
    ],
    eat: [
      { name: "Dal baati churma", why: "The classic Rajasthani thali" },
      { name: "Pyaaz kachori", why: "Jaipur's famous onion snack" },
    ],
    bestTime: "Forts from 8 to 11 AM; bazaars in the evening.",
    tip: "A composite ticket covers several monuments over two days.",
  },
  ajmer: {
    see: [
      { name: "Ajmer Sharif Dargah", why: "Sufi shrine; cover your head inside" },
      { name: "Ana Sagar Lake", why: "Lakeside walk and pavilions" },
    ],
    eat: [{ name: "Sohan halwa", why: "Ajmer's best-known sweet" }],
    bestTime: "Morning at the Dargah; evenings by the lake.",
    tip: "Pushkar is only 30 minutes away by road.",
  },
  pushkar: {
    see: [
      { name: "Pushkar Lake ghats", why: "Evening aarti at Varaha Ghat" },
      { name: "Savitri Temple", why: "Ropeway or hike for the sunset" },
      { name: "Desert dunes", why: "Camel or jeep safari at dusk" },
    ],
    eat: [
      { name: "Malpua", why: "Sweet pancakes from the market" },
      { name: "Rooftop cafés", why: "Falafel and thalis with lake views (vegetarian town)" },
    ],
    bestTime: "Sunrise and sunset at the ghats.",
    tip: "Pushkar is vegetarian and alcohol-free.",
  },
  udaipur: {
    see: [
      { name: "City Palace", why: "Huge lakeside palace complex" },
      { name: "Lake Pichola boat ride", why: "Sunset ride past Jag Mandir" },
      { name: "Bagore ki Haveli", why: "Evening folk dance show" },
    ],
    eat: [
      { name: "Dal baati at Ambrai Ghat", why: "Dinner with a palace view" },
      { name: "Mirchi bada", why: "Spicy local snack" },
    ],
    bestTime: "Boat rides an hour before sunset.",
    tip: "Book the evening dance show seats early.",
  },
  agra: {
    see: [
      { name: "Taj Mahal", why: "Go at sunrise for soft light and short queues (closed Fridays)" },
      { name: "Agra Fort", why: "Red sandstone fort with views of the Taj" },
      { name: "Mehtab Bagh", why: "Garden across the river for a sunset view of the Taj" },
    ],
    eat: [
      { name: "Agra petha", why: "Translucent pumpkin sweet the city is known for" },
      { name: "Bedai and jalebi", why: "The classic Agra breakfast" },
    ],
    bestTime: "Taj Mahal at sunrise; Mehtab Bagh at sunset.",
    tip: "Book Taj tickets online to skip the ticket queue.",
  },
  varanasi: {
    see: [
      { name: "Dashashwamedh Ghat", why: "Evening Ganga aarti" },
      { name: "Sunrise boat ride", why: "See the ghats wake up from the river" },
      { name: "Sarnath", why: "Where the Buddha gave his first sermon, 30 minutes away" },
    ],
    eat: [
      { name: "Kachori sabzi", why: "The local breakfast" },
      { name: "Banarasi paan and lassi", why: "Try both near Godowlia" },
    ],
    bestTime: "Boat at sunrise; aarti from 6:30 PM.",
    tip: "Reach the ghats on foot; cars can't enter the old city lanes.",
  },
  goa: {
    see: [
      { name: "Fontainhas", why: "Colourful Latin quarter in Panaji" },
      { name: "Old Goa churches", why: "Basilica of Bom Jesus and Se Cathedral" },
      { name: "South Goa beaches", why: "Palolem and Agonda are calmer than the north" },
    ],
    eat: [
      { name: "Goan fish curry rice", why: "The everyday Goan meal" },
      { name: "Bebinca", why: "Layered coconut dessert" },
    ],
    bestTime: "Beaches early morning and at sunset; churches mid-morning.",
    tip: "Hire a scooter for short hops between beaches.",
  },
  manali: {
    see: [
      { name: "Old Manali", why: "Cafés and wooden houses by the river" },
      { name: "Hadimba Temple", why: "Wooden temple in a cedar forest" },
      { name: "Solang Valley", why: "Paragliding in summer, snow in winter" },
    ],
    eat: [
      { name: "Siddu", why: "Steamed Himachali bread with ghee" },
      { name: "River trout", why: "Fresh local fish" },
    ],
    bestTime: "Day trips leave early; roads get busy after 10 AM.",
    tip: "Check if the Atal Tunnel and Rohtang permits are needed for your dates.",
  },
  mumbai: {
    see: [
      { name: "Gateway of India and Colaba", why: "Walk the old harbour district" },
      { name: "Marine Drive", why: "Sea-front promenade at sunset" },
      { name: "Elephanta Caves", why: "Rock-cut temples, an hour by ferry" },
    ],
    eat: [
      { name: "Vada pav", why: "Mumbai's street-food staple" },
      { name: "Pav bhaji at Juhu", why: "Beach-side classic" },
    ],
    bestTime: "Ferries in the morning; Marine Drive after 6 PM.",
    tip: "Local trains are fastest, but avoid peak hours with luggage.",
  },
};

/** Used for places without hand-written notes. */
export const GENERIC: Suggestions = {
  see: [
    { name: "Old town on foot", why: "Most places are best explored in the first hours of the day" },
    { name: "The main market", why: "Busy in the evening; good for local crafts and snacks" },
    { name: "A viewpoint at sunset", why: "Ask locals for the highest roof or hill nearby" },
  ],
  eat: [
    { name: "The local thali", why: "Ask where people who live there eat" },
    { name: "Street-food lane", why: "Pick stalls with a queue and food cooked fresh" },
  ],
  bestTime: "Mornings and late afternoons are cooler and less crowded.",
  tip: "Keep some cash for small shops and autos.",
};

/** Curated notes for a place (case and spacing ignored), or the generic notes. Safe to use in the browser. */
export function curatedFor(place: string): Suggestions {
  return CURATED[place.trim().toLowerCase()] ?? GENERIC;
}
