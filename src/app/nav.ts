import type { ComponentType } from 'react';
import {
  Activity, BadgeCheck, BellRing, Bolt, Box, Briefcase, Building2, ClipboardList, CloudSun, Droplets, Fan, FileText, Flame, Fuel, GraduationCap, LayoutDashboard,
  Lightbulb, MoveVertical, Network, Package, ParkingSquare, PlaneTakeoff, PlayCircle, Radio, Settings, Siren, Users, Zap,
} from 'lucide-react';

export interface PageDef { id: string; path: string; icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; phase: number }
export interface NavGroup { id: string; pages: PageDef[] }
const p = (id: string, icon: PageDef['icon'], phase: number, path = `/${id}`): PageDef => ({ id, icon, path, phase });

export const NAV: NavGroup[] = [
  { id: 'operate', pages: [p('overview', LayoutDashboard, 1, '/'), p('airport3d', Box, 2, '/3d'), p('flights', PlaneTakeoff, 3), p('alarms', BellRing, 1), p('trends', Activity, 1)] },
  { id: 'airside', pages: [p('traffic', Radio, 3), p('agl', Lightbulb, 5), p('navaids', CloudSun, 5), p('stands', ParkingSquare, 3), p('fuel', Fuel, 6), p('rescue', Siren, 6)] },
  { id: 'terminal', pages: [p('pax', Users, 4), p('baggage', Briefcase, 4), p('security', BadgeCheck, 7), p('lifts', MoveVertical, 7), p('cargo', Package, 8)] },
  { id: 'building', pages: [p('electrical', Zap, 5), p('hvac', Fan, 7), p('water', Droplets, 7), p('fire', Flame, 6), p('it', Network, 7), p('energy', Bolt, 7)] },
  { id: 'learn', pages: [p('learn', GraduationCap, 10), p('sim', PlayCircle, 9)] },
  { id: 'records', pages: [p('assets', Building2, 8), p('reports', FileText, 8), p('admin', Settings, 1)] },
];
export const PAGES = NAV.flatMap((g) => g.pages);
export const LogIcon = ClipboardList;
