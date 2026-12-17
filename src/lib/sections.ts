// Supermarket sections, in the order people usually walk a Spanish supermarket.
export const SECTIONS = [
  'Frutería',
  'Panadería',
  'Carne y pescado',
  'Lácteos y huevos',
  'Despensa',
  'Congelados',
  'Bebidas',
  'Bebé',
  'Limpieza',
  'Higiene',
  'Otros',
] as const;

const WORDS: Record<(typeof SECTIONS)[number], string[]> = {
  Frutería: ['manzana', 'plátano', 'platano', 'naranja', 'limón', 'limon', 'pera', 'uva', 'fresa', 'kiwi', 'melón', 'melon', 'sandía', 'aguacate', 'tomate', 'lechuga', 'cebolla', 'ajo', 'patata', 'zanahoria', 'pimiento', 'calabacín', 'calabacin', 'pepino', 'espinaca', 'brócoli', 'brocoli', 'fruta', 'verdura', 'champiñ', 'perejil', 'mandarina', 'piña'],
  Panadería: ['pan', 'barra', 'baguette', 'chapata', 'bollo', 'croissant', 'magdalena', 'galleta', 'tostada', 'biscote'],
  'Carne y pescado': ['pollo', 'carne', 'ternera', 'cerdo', 'filete', 'hamburguesa', 'salchicha', 'jamón', 'jamon', 'pavo', 'chorizo', 'lomo', 'pescado', 'salmón', 'salmon', 'merluza', 'atún fresco', 'gamba', 'langostino', 'bacalao', 'embutido', 'fiambre'],
  'Lácteos y huevos': ['leche', 'yogur', 'queso', 'mantequilla', 'nata', 'huevo', 'kéfir', 'kefir', 'batido', 'flan', 'natillas'],
  Despensa: ['arroz', 'pasta', 'macarrón', 'macarron', 'espagueti', 'lenteja', 'garbanzo', 'alubia', 'aceite', 'vinagre', 'sal', 'azúcar', 'azucar', 'harina', 'atún', 'atun', 'tomate frito', 'café', 'cafe', 'cacao', 'cereal', 'mermelada', 'especia', 'caldo', 'conserva', 'galletas', 'miel', 'infusión', 'té'],
  Congelados: ['congelad', 'helado', 'pizza', 'guisante', 'croqueta', 'hielo'],
  Bebidas: ['agua', 'zumo', 'refresco', 'cerveza', 'vino', 'coca', 'tónica', 'tonica', 'gaseosa'],
  Bebé: ['pañal', 'panal', 'toallita', 'potito', 'papilla', 'leche de fórmula', 'biberón', 'biberon', 'chupete', 'crema del pañal'],
  Limpieza: ['lavavajillas', 'detergente', 'suavizante', 'lejía', 'lejia', 'friegasuelos', 'estropajo', 'bayeta', 'bolsa de basura', 'bolsas de basura', 'papel de cocina', 'limpiacristales', 'fregona', 'esponja'],
  Higiene: ['papel higiénico', 'papel higienico', 'champú', 'champu', 'gel', 'pasta de dientes', 'cepillo', 'desodorante', 'compresa', 'tampón', 'crema', 'colonia', 'algodón', 'maquinilla', 'jabón', 'jabon'],
  Otros: [],
};

export function guessSection(name: string): string {
  const n = name.toLowerCase();
  // Longest keyword wins, so "leche de fórmula" beats "leche".
  let best: { section: string; len: number } = { section: 'Otros', len: 0 };
  for (const [section, words] of Object.entries(WORDS)) {
    for (const w of words) if (n.includes(w) && w.length > best.len) best = { section, len: w.length };
  }
  return best.section;
}
