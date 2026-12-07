export interface LocalSymbolEntry {
  id: string;
  label: string;
  keywords: string[];
  svgPath: string; // Inner SVG markup rendered inside viewBox="0 0 64 64"
}

/**
 * Built-in clean open-source SVG symbol pack (CC BY-SA 4.0 compatible, zero network latency).
 * Designed with unmistakable silhouettes and clear strokes for AAC legibility on small grids.
 */
export const LOCAL_SYMBOLS: LocalSymbolEntry[] = [
  { id: 'i', label: 'Yo', keywords: ['yo', 'persona', 'mi'], svgPath: '<circle cx="32" cy="18" r="9" fill="#F59E0B" stroke="#1E293B" stroke-width="2.5"/><path d="M16 52c0-10 7-16 16-16s16 6 16 16" fill="#FCD34D" stroke="#1E293B" stroke-width="2.5"/><path d="M32 38l-5 8h10l-5-8z" fill="#1E293B"/>' },
  { id: 'you', label: 'Tú', keywords: ['tu', 'usted', 'persona'], svgPath: '<circle cx="24" cy="18" r="8" fill="#F59E0B" stroke="#1E293B" stroke-width="2.5"/><path d="M10 50c0-9 6-14 14-14s14 5 14 14" fill="#FDE68A" stroke="#1E293B" stroke-width="2.5"/><path d="M40 30h14m-5-5 6 5-6 5" stroke="#1E293B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'we', label: 'Nosotros', keywords: ['nosotros', 'grupo', 'familia'], svgPath: '<circle cx="22" cy="20" r="7" fill="#F59E0B" stroke="#1E293B" stroke-width="2.5"/><circle cx="42" cy="20" r="7" fill="#38BDF8" stroke="#1E293B" stroke-width="2.5"/><path d="M10 49c0-8 5-13 12-13s12 5 12 13M30 49c0-8 5-13 12-13s12 5 12 13" fill="#FEF3C7" stroke="#1E293B" stroke-width="2.5"/>' },
  { id: 'family', label: 'Familia / Mamá / Papá', keywords: ['mama', 'papa', 'familia', 'personas'], svgPath: '<circle cx="20" cy="18" r="7" fill="#FB7185" stroke="#1E293B" stroke-width="2.5"/><circle cx="44" cy="18" r="7" fill="#60A5FA" stroke="#1E293B" stroke-width="2.5"/><circle cx="32" cy="28" r="5" fill="#FBBF24" stroke="#1E293B" stroke-width="2.5"/><path d="M10 52c0-9 5-15 10-15s10 6 10 15M34 52c0-9 5-15 10-15s10 6 10 15M24 52c0-6 4-10 8-10s8 4 8 10" fill="#FDE68A" stroke="#1E293B" stroke-width="2.5"/>' },
  { id: 'want', label: 'Querer', keywords: ['quiero', 'querer', 'desear'], svgPath: '<path d="M32 50C18 40 12 31 12 22a10 10 0 0 1 20-3 10 10 0 0 1 20 3c0 9-6 18-20 28Z" fill="#22C55E" stroke="#1E293B" stroke-width="2.5"/>' },
  { id: 'go', label: 'Ir', keywords: ['ir', 'vamos', 'caminar'], svgPath: '<circle cx="34" cy="13" r="6" fill="#16A34A" stroke="#1E293B" stroke-width="2.5"/><path d="M24 26l10-3 8 8M30 24l-4 14-10 10M30 38l12 4 6 10" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M46 22h10m-4-4 4 4-4 4" stroke="#16A34A" stroke-width="3" stroke-linecap="round"/>' },
  { id: 'eat', label: 'Comer', keywords: ['comer', 'comida', 'hambre'], svgPath: '<circle cx="32" cy="34" r="18" fill="#FED7AA" stroke="#1E293B" stroke-width="2.5"/><circle cx="32" cy="34" r="11" fill="#FFFFFF" stroke="#EA580C" stroke-width="2"/><path d="M10 14v38M14 14v14M6 14v14M54 14v38M54 14c4 4 4 12 0 16" stroke="#1E293B" stroke-width="2.5" stroke-linecap="round"/>' },
  { id: 'water', label: 'Agua / Beber', keywords: ['agua', 'beber', 'sed', 'jugo', 'leche'], svgPath: '<path d="M32 10C22 25 16 33 16 41a16 16 0 0 0 32 0c0-8-6-16-16-31Z" fill="#38BDF8" stroke="#1E293B" stroke-width="2.5"/><path d="M24 41a8 8 0 0 0 8 8" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"/>' },
  { id: 'help', label: 'Ayuda / Necesitar', keywords: ['ayuda', 'necesito', 'auxilio', 'socorro'], svgPath: '<circle cx="32" cy="32" r="22" fill="#FEE2E2" stroke="#DC2626" stroke-width="3"/><path d="M32 18v28M18 32h28" stroke="#DC2626" stroke-width="6" stroke-linecap="round"/>' },
  { id: 'more', label: 'Más', keywords: ['mas', 'otro', 'agregar'], svgPath: '<rect x="12" y="12" width="40" height="40" rx="10" fill="#DBEAFE" stroke="#2563EB" stroke-width="2.5"/><path d="M32 20v24M20 32h24" stroke="#1D4ED8" stroke-width="5" stroke-linecap="round"/>' },
  { id: 'stop', label: 'Parar / Espera', keywords: ['parar', 'alto', 'espera', 'basta'], svgPath: '<polygon points="22,8 42,8 56,22 56,42 42,56 22,56 8,42 8,22" fill="#EF4444" stroke="#1E293B" stroke-width="2.5"/><path d="M22 32h20" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>' },
  { id: 'yes', label: 'Sí', keywords: ['si', 'bien', 'acuerdo', 'ok'], svgPath: '<circle cx="32" cy="32" r="22" fill="#DCFCE7" stroke="#16A34A" stroke-width="3"/><path d="M20 33l8 8 16-18" stroke="#15803D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'no', label: 'No', keywords: ['no', 'nunca', 'nada'], svgPath: '<circle cx="32" cy="32" r="22" fill="#FEE2E2" stroke="#DC2626" stroke-width="3"/><path d="M22 22l20 20M42 22L22 42" stroke="#DC2626" stroke-width="5" stroke-linecap="round"/>' },
  { id: 'hello', label: 'Hola', keywords: ['hola', 'saludo', 'buenos dias'], svgPath: '<path d="M22 34V16a3 3 0 0 1 6 0v13m0-15a3 3 0 0 1 6 0v15m0-12a3 3 0 0 1 6 0v14m0-8a3 3 0 0 1 6 0v16c0 10-7 16-16 16s-14-6-14-15v-9a3 3 0 0 1 6 0" fill="#FDE68A" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round"/>' },
  { id: 'goodbye', label: 'Adiós', keywords: ['adios', 'chao', 'hasta luego'], svgPath: '<circle cx="32" cy="32" r="21" fill="#FCE7F3" stroke="#DB2777" stroke-width="2.5"/><path d="M20 34c4 7 20 7 24 0" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="25" r="3" fill="#1E293B"/><circle cx="40" cy="25" r="3" fill="#1E293B"/>' },
  { id: 'thanks', label: 'Gracias', keywords: ['gracias', 'agradecer'], svgPath: '<path d="M18 44l10-22a4 4 0 0 1 7 2l-4 14M46 44L36 22a4 4 0 0 0-7 2l4 14" fill="#FBCFE8" stroke="#1E293B" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 48h32" stroke="#DB2777" stroke-width="4" stroke-linecap="round"/>' },
  { id: 'please', label: 'Por favor', keywords: ['por favor', 'pedir', 'amable'], svgPath: '<path d="M32 14l5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2 5-11Z" fill="#F472B6" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>' },
  { id: 'happy', label: 'Feliz / Bien', keywords: ['feliz', 'contento', 'alegre', 'bien', 'gusta'], svgPath: '<circle cx="32" cy="32" r="22" fill="#FDE047" stroke="#1E293B" stroke-width="2.5"/><circle cx="24" cy="26" r="3" fill="#1E293B"/><circle cx="40" cy="26" r="3" fill="#1E293B"/><path d="M21 37c3 7 19 7 22 0" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round"/>' },
  { id: 'sad', label: 'Triste', keywords: ['triste', 'llorar', 'mal'], svgPath: '<circle cx="32" cy="32" r="22" fill="#BFDBFE" stroke="#1E293B" stroke-width="2.5"/><circle cx="24" cy="26" r="3" fill="#1E293B"/><circle cx="40" cy="26" r="3" fill="#1E293B"/><path d="M22 43c4-6 16-6 20 0" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round"/><path d="M42 32c2 3 2 6 0 6s-2-3 0-6Z" fill="#2563EB"/>' },
  { id: 'angry', label: 'Enojado', keywords: ['enojado', 'molesto', 'frustrado'], svgPath: '<circle cx="32" cy="32" r="22" fill="#FCA5A5" stroke="#1E293B" stroke-width="2.5"/><path d="M19 22l9 4M45 22l-9 4" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="29" r="2.8" fill="#1E293B"/><circle cx="40" cy="29" r="2.8" fill="#1E293B"/><path d="M22 43c4-5 16-5 20 0" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>' },
  { id: 'pain', label: 'Dolor / Me duele', keywords: ['dolor', 'duele', 'enfermo', 'medico'], svgPath: '<path d="M32 8l6 14 15-4-8 14 11 11-16-2-2 15-10-12-14 6 6-14-12-8 15-4 9-16Z" fill="#F87171" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>' },
  { id: 'sleep', label: 'Dormir / Cansado', keywords: ['dormir', 'cansado', 'sueno', 'cama', 'descansar'], svgPath: '<path d="M44 38A16 16 0 1 1 28 16a13 13 0 0 0 16 22Z" fill="#818CF8" stroke="#1E293B" stroke-width="2.5"/><path d="M40 14h10l-10 10h10" stroke="#1E293B" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'bathroom', label: 'Baño', keywords: ['bano', 'sanitario', 'wc'], svgPath: '<rect x="16" y="10" width="14" height="22" rx="3" fill="#E0F2FE" stroke="#1E293B" stroke-width="2.5"/><path d="M16 32h32v6c0 9-7 16-16 16s-16-7-16-16v-6Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>' },
  { id: 'home', label: 'Casa', keywords: ['casa', 'hogar', 'inicio'], svgPath: '<path d="M10 31L32 12l22 19" stroke="#1E293B" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 28v24h32V28" fill="#FFEDD5" stroke="#1E293B" stroke-width="2.5"/><rect x="27" y="36" width="10" height="16" fill="#EA580C" stroke="#1E293B" stroke-width="2"/>' },
  { id: 'school', label: 'Escuela', keywords: ['escuela', 'clase', 'estudiar', 'terapia'], svgPath: '<path d="M8 24l24-11 24 11-24 11L8 24Z" fill="#60A5FA" stroke="#1E293B" stroke-width="2.5"/><path d="M18 30v14c0 4 6 7 14 7s14-3 14-7V30" fill="#DBEAFE" stroke="#1E293B" stroke-width="2.5"/>' },
  { id: 'play', label: 'Jugar', keywords: ['jugar', 'juego', 'pelota', 'divertido'], svgPath: '<circle cx="32" cy="32" r="21" fill="#FDBA74" stroke="#1E293B" stroke-width="2.5"/><path d="M12 28c12-4 28-4 40 0M18 47c6-12 6-24 0-30M46 47c-6-12-6-24 0-30" stroke="#1E293B" stroke-width="2.2" fill="none"/>' },
  { id: 'music', label: 'Música', keywords: ['musica', 'cancion', 'escuchar'], svgPath: '<path d="M26 44V16l24-5v28" stroke="#1E293B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="45" r="6" fill="#A855F7" stroke="#1E293B" stroke-width="2.5"/><circle cx="44" cy="40" r="6" fill="#A855F7" stroke="#1E293B" stroke-width="2.5"/>' },
  { id: 'apple', label: 'Fruta / Manzana', keywords: ['fruta', 'manzana', 'merienda'], svgPath: '<path d="M32 20c-9-4-18 4-18 15 0 11 7 19 14 19 2 0 4-1 4-1s2 1 4 1c7 0 14-8 14-19 0-11-9-19-18-15Z" fill="#EF4444" stroke="#1E293B" stroke-width="2.5"/><path d="M32 20c0-6 4-10 9-11" stroke="#16A34A" stroke-width="3" stroke-linecap="round"/>' },
  { id: 'bread', label: 'Pan / Comida', keywords: ['pan', 'desayuno', 'almuerzo', 'cena'], svgPath: '<path d="M12 36c0-13 9-20 20-20s20 7 20 20v12H12V36Z" fill="#FBBF24" stroke="#1E293B" stroke-width="2.5"/><path d="M22 24l4 8M32 22l4 8M42 24l4 8" stroke="#92400E" stroke-width="2.5" stroke-linecap="round"/>' },
  { id: 'question', label: 'Pregunta / Qué', keywords: ['que', 'donde', 'quien', 'cuando', 'como', 'pregunta'], svgPath: '<circle cx="32" cy="32" r="22" fill="#EDE9FE" stroke="#7C3AED" stroke-width="2.8"/><path d="M24 24a8 8 0 1 1 12 7c-3 2-4 3-4 7" stroke="#5B21B6" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="46" r="3" fill="#5B21B6"/>' },
  { id: 'folder', label: 'Temas / Carpeta', keywords: ['temas', 'carpeta', 'categoria', 'palabras'], svgPath: '<path d="M8 18a4 4 0 0 1 4-4h14l5 6h21a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V18Z" fill="#BAE6FD" stroke="#0284C7" stroke-width="2.8"/>' },
  { id: 'chat', label: 'Charla rápida', keywords: ['charla', 'frases', 'hablar', 'conversacion'], svgPath: '<path d="M10 16a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v22a6 6 0 0 1-6 6H26l-12 8v-8h-0a6 6 0 0 1-4-6V16Z" fill="#99F6E4" stroke="#0D9488" stroke-width="2.8"/><path d="M20 23h24M20 31h16" stroke="#115E59" stroke-width="3" stroke-linecap="round"/>' },
  { id: 'look', label: 'Ver / Mirar', keywords: ['ver', 'mirar', 'ojos'], svgPath: '<path d="M8 32s9-14 24-14 24 14 24 14-9 14-24 14S8 32 8 32Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.8"/><circle cx="32" cy="32" r="8" fill="#0EA5E9" stroke="#1E293B" stroke-width="2.4"/><circle cx="32" cy="32" r="3" fill="#1E293B"/>' },
  { id: 'make', label: 'Hacer', keywords: ['hacer', 'trabajar', 'crear'], svgPath: '<circle cx="32" cy="32" r="14" fill="#86EFAC" stroke="#1E293B" stroke-width="2.8"/><circle cx="32" cy="32" r="5" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.4"/><path d="M32 10v8M32 46v8M10 32h8M46 32h8" stroke="#1E293B" stroke-width="4" stroke-linecap="round"/>' },
  { id: 'time', label: 'Tiempo / Ahora', keywords: ['ahora', 'despues', 'tiempo', 'cuando', 'reloj', 'esperar'], svgPath: '<circle cx="32" cy="32" r="22" fill="#E0E7FF" stroke="#1E293B" stroke-width="2.8"/><path d="M32 18v14l10 6" stroke="#1E293B" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>' },
  { id: 'whiteboard', label: 'Pizarra', keywords: ['pizarra', 'dibujar', 'escribir', 'afasia'], svgPath: '<rect x="10" y="12" width="44" height="34" rx="4" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.8"/><path d="M18 36c6-12 10-12 14 0s8 4 14-8" stroke="#0D9488" stroke-width="3.5" stroke-linecap="round"/><path d="M22 52h20" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>' },
  { id: 'big', label: 'Grande / Mucho', keywords: ['grande', 'mucho', 'fuerte'], svgPath: '<circle cx="32" cy="32" r="22" fill="#93C5FD" stroke="#1D4ED8" stroke-width="2.8"/><path d="M20 20l-6-6M44 20l6-6M20 44l-6 6M44 44l6 6" stroke="#1D4ED8" stroke-width="3" stroke-linecap="round"/>' },
  { id: 'like', label: 'Me gusta', keywords: ['gusta', 'bien', 'rico', 'bueno'], svgPath: '<path d="M14 30h10v22H14z" fill="#3B82F6" stroke="#1E293B" stroke-width="2.4"/><path d="M24 30l8-16a4 4 0 0 1 7 3l-2 11h11a4 4 0 0 1 4 5l-3 15a5 5 0 0 1-5 4H24V30Z" fill="#93C5FD" stroke="#1E293B" stroke-width="2.4" stroke-linejoin="round"/>' },
];

const symbolIndex = new Map(LOCAL_SYMBOLS.map((s) => [s.id, s]));

export function getLocalSymbol(id: string): LocalSymbolEntry | undefined {
  return symbolIndex.get(id);
}

export function searchLocalSymbols(query: string): LocalSymbolEntry[] {
  const q = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!q) return LOCAL_SYMBOLS;
  return LOCAL_SYMBOLS.filter((item) => {
    const labelNorm = item.label
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return labelNorm.includes(q) || item.keywords.some((k) => k.includes(q));
  });
}

export interface ArasaacSearchResult {
  id: string;
  url: string;
  label: string;
}

/**
 * Optional on-demand ARASAAC API query (CC BY-NC-SA 4.0).
 * Never bundled in the repository; queried strictly when enabled by the user.
 */
export async function searchArasaacSymbols(
  query: string,
  locale = 'es',
): Promise<ArasaacSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const lang = locale.split(/[-_]/)[0] || 'es';
  const res = await fetch(
    `https://api.arasaac.org/v1/pictograms/${encodeURIComponent(lang)}/search/${encodeURIComponent(trimmed)}`,
  );
  if (!res.ok) return [];
  const data = (await res.json()) as Array<{ _id: number; keywords?: Array<{ keyword: string }> }>;
  return data.slice(0, 18).map((item) => ({
    id: String(item._id),
    url: `https://static.arasaac.org/pictograms/${item._id}/${item._id}_300.png`,
    label: item.keywords?.[0]?.keyword ?? trimmed,
  }));
}
