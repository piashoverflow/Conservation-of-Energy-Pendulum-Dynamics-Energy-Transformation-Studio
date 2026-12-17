export type Lang = 'bn' | 'en';

export type ModuleId = 1 | 2 | 3;

export type EverydayDevice = 'motor' | 'bulb' | 'heater';

export type EnergySystemId =
  | 'hydro'
  | 'solarWind'
  | 'biomassGeo'
  | 'fossil'
  | 'nuclear'
  | 'everyday';

export interface EnergyStage {
  id: string;
  title: Record<Lang, string>;
  energyForm: Record<Lang, string>;
  color: string;
  icon: 'reservoir' | 'flow' | 'turbine' | 'grid' | 'sunWind' | 'inverter' | 'biomass' | 'boiler' | 'coal' | 'nuclear' | 'battery' | 'circuit' | 'device';
}

export interface EnergySystemConfig {
  id: EnergySystemId;
  name: Record<Lang, string>;
  shortName: Record<Lang, string>;
  category: 'renewable' | 'nonRenewable' | 'device';
  categoryLabel: Record<Lang, string>;
  unit: 'MW' | 'J/s';
  minInput: number;
  maxInput: number;
  defaultInput: number;
  stepInput: number;
  usefulPercent: number;
  wastePercent: number;
  usefulLabel: Record<Lang, string>;
  wasteLabel: Record<Lang, string>;
  carbonGPerKwh: number; // g CO2e / kWh
  carbonRating: 'minimal' | 'low' | 'moderate' | 'high';
  sustainabilityScore: number; // 0-100
  co2Plume: boolean;
  chainFormula: Record<Lang, string>;
  summaryNote: Record<Lang, string>;
  stages: EnergyStage[];
}
