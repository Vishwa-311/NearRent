import {
  BookOpen, Camera, Dumbbell, Gamepad2, Guitar, House, LayoutGrid, Package, PartyPopper, Shirt, Tent, Wrench, Bike,
} from 'lucide-react';

// One line icon per category (same stroke and size everywhere), used by the
// category bar and as the placeholder when a listing has no photo.
export const CATEGORY_ICONS = {
  cameras: Camera,
  electronics: Gamepad2,
  tools: Wrench,
  outdoor: Tent,
  sports: Dumbbell,
  vehicles: Bike,
  party: PartyPopper,
  music: Guitar,
  home: House,
  fashion: Shirt,
  books: BookOpen,
  other: Package,
};

export const ALL_ICON = LayoutGrid;

export function iconFor(category) {
  return CATEGORY_ICONS[category] || Package;
}
