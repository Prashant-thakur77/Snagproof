export const TRADE_LABEL: Record<string, string> = {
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

export function tradeLabel(trade: string): string {
  return TRADE_LABEL[trade] ?? trade.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}
