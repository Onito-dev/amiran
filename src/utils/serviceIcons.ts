import {
  Briefcase, Building2, CreditCard, FileSpreadsheet, Car, Fuel, LineChart,
  FileText, ShieldCheck, Scale, HeartPulse, GraduationCap, Home, Stamp,
  Truck, Globe, Landmark, Users, ClipboardList, Wallet, Clock, HelpCircle,
  type LucideIcon,
} from 'lucide-react';

// Explicit icon map — keeps the bundle small (a wildcard `import * as Lucide`
// would pull every icon in the library into the JS bundle).
const SERVICE_ICONS: Record<string, LucideIcon> = {
  Briefcase,
  Building2,
  CreditCard,
  FileSpreadsheet,
  Car,
  Fuel,
  LineChart,
  FileText,
  ShieldCheck,
  Scale,
  HeartPulse,
  GraduationCap,
  Home,
  Stamp,
  Truck,
  Globe,
  Landmark,
  Users,
  ClipboardList,
  Wallet,
};

// Resolve a service icon by name with a safe fallback.
export function getServiceIcon(iconName: string): LucideIcon {
  return SERVICE_ICONS[iconName] || Briefcase;
}

export { Clock, HelpCircle };
