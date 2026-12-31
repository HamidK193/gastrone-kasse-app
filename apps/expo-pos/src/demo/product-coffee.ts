import type { ModifierGroup } from './modifiers';

const milkOptions = [
  { id: 'whole', name: 'Vollmilch', priceCents: 0 },
  { id: 'oat', name: 'Hafermilch', priceCents: 50 },
  { id: 'lactose-free', name: 'Laktosefrei', priceCents: 30 },
];

export function coffeeGroups(id: string): ModifierGroup[] {
  const withMilk = id === 'cappuccino' || id === 'latte-macchiato';
  const espresso = id === 'espresso';
  return [
    // Keep the Cappuccino milk selection and the Espresso options usable by existing callers.
    {
      id: 'milk', name: 'Milch', required: withMilk, min: withMilk ? 1 : 0, max: 1,
      options: withMilk ? milkOptions.map(option => ({ ...option })) : [
        { id: 'black', name: 'Ohne Milch', priceCents: 0 },
        ...milkOptions.map(option => ({ ...option })),
      ],
    },
    {
      id: 'size', name: 'Größe', required: false, min: 0, max: 1,
      options: espresso ? [
        { id: 'normal', name: 'Doppio', priceCents: 0 },
        { id: 'large', name: 'Groß · 3 Shots', priceCents: 80 },
      ] : [
        { id: 'normal', name: 'Klein', priceCents: 0 },
        { id: 'large', name: 'Groß', priceCents: 80 },
      ],
    },
    {
      id: 'coffee-extras', name: 'Extras', required: false, min: 0, max: 2,
      options: [
        { id: 'shot', name: 'Extra Shot', priceCents: 70 },
        { id: 'decaf', name: 'Entkoffeiniert', priceCents: 0 },
      ],
    },
  ];
}
