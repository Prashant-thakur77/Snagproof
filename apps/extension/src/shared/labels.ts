import type { SeverityId, TradeId } from './prompts';

export const SEVERITY_LABEL: Record<SeverityId, string> = {
  cosmetic: 'Cosmetic',
  functional: 'Functional',
  safety: 'Safety',
};

export const TRADE_LABEL: Record<TradeId, string> = {
  electrical: 'Electrical',
  plumbing: 'Plumbing',
  drywall: 'Drywall',
  painting: 'Painting',
  carpentry_millwork: 'Carpentry & millwork',
  doors_hardware: 'Doors & hardware',
  flooring: 'Flooring',
  windows_glazing: 'Windows & glazing',
  hvac: 'HVAC',
  appliances: 'Appliances',
  cleaning: 'Cleaning',
  general: 'General',
};

/** Rooms offered to the model when the text comes from outside a project. */
export const DEFAULT_ROOMS = ['Entry', 'Kitchen', 'Living room', 'Dining room', 'Bedroom', 'Primary bedroom', 'Bathroom', 'Hallway', 'Laundry', 'Balcony', 'Garage'];
