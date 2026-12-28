/** Texts for engine objects: kinds, points, events, alarms, faults, commands, weather. */
export const core: Record<string, string> = {
  'kind.board': 'Board', 'kind.ups': 'UPS', 'kind.wxstation': 'Weather station',
  'about.board': 'A low-voltage board. It shares power between the machines that it feeds.',
  'about.ups': 'An uninterruptible power supply (UPS). Its battery carries critical equipment without any break.',
  'about.wxstation': 'Measures wind, visibility, cloud, rain, pressure and temperature near the runway.',

  'point.temp': 'Air temperature', 'point.rh': 'Relative humidity', 'point.wind': 'Wind speed', 'point.winddir': 'Wind direction',
  'point.vis': 'Visibility', 'point.ceiling': 'Cloud height', 'point.rain': 'Rain', 'point.qnh': 'Air pressure (QNH)',

  'ev.sim_start': 'Simulation started with seed {seed}.', 'ev.weather': 'Weather changes to: {preset}.',
  'ev.command': '{role}: {cmd} {asset}', 'ev.refused': 'Refused: {cmd} {asset}. {reason}',
  'ev.fault': 'Fault at {asset}: {type}.', 'ev.repaired': 'Repaired at {asset}: {type}.',
  'ev.alarm_on': 'Alarm at {asset}: {code}.', 'ev.alarm_clear': 'Alarm ends at {asset}: {code}.', 'ev.unshelved': 'Shelved time ended for {asset}: {code}.',
  'ev.board_off': '{asset} has no power.', 'ev.board_on': '{asset} has power again.',

  'wx.clear': 'Clear', 'wx.hot': 'Very hot', 'wx.haze': 'Haze', 'wx.rain': 'Rain', 'wx.storm': 'Thunderstorm', 'wx.fog': 'Fog', 'wx.west': 'West wind',

  'alarm.WX_LIGHTNING': 'Lightning near the airport', 'alarm.WX_LIGHTNING.means': 'Lightning is close. People on the apron are at risk.',
  'alarm.WX_LIGHTNING.check': 'Check if the ground stop is active and the apron is clear of people.',
  'alarm.WX_LOW_VIS': 'Low visibility', 'alarm.WX_LOW_VIS.means': 'Visibility is below 800 m. Pilots and drivers see little.',
  'alarm.WX_LOW_VIS.check': 'Check the landing category and the airfield lights.',
  'alarm.WX_WIND': 'Strong wind gusts', 'alarm.WX_WIND.means': 'Gusts are above 30 knots. Bridges, loading and landings can be limited.',
  'alarm.WX_WIND.check': 'Check the runway in use and the crosswind.',
  'alarm.EL_BOARD_DEAD': 'Board has no power', 'alarm.EL_BOARD_DEAD.means': 'Everything that this board feeds has stopped.',
  'alarm.EL_BOARD_DEAD.check': 'Check the breaker of this board first. Then check the board that feeds it.',

  'fault.board_trip': 'breaker tripped', 'fault.sensor_stuck': 'sensor stuck at the last value',

  'cmd.alarm.ack': 'acknowledge alarm', 'cmd.alarm.comment': 'comment on alarm', 'cmd.alarm.shelve': 'shelve alarm',
  'cmd.ctl.mode': 'change auto/manual', 'cmd.ctl.out': 'change output', 'cmd.ctl.sp': 'change setpoint',
  'cmd.weather.set': 'change the weather', 'cmd.fault.add': 'start a fault', 'cmd.fault.clear': 'repair a fault',

  'refused.role': 'Your role may not do this.', 'refused.not_found': 'This is not possible here.', 'refused.unknown_command': 'This command does not exist.',
  'refused.in_auto': 'The control is in automatic. Take manual control first.', 'refused.critical_no_shelve': 'A critical alarm cannot be shelved.',
  'refused.already': 'This fault is already running.',

  'role.admin': 'Administrator', 'role.duty': 'Duty manager', 'role.engineer': 'Engineer', 'role.ground': 'Ground controller',
  'role.terminal': 'Terminal manager', 'role.student': 'Student', 'role.viewer': 'Viewer',
};
Object.assign(core, {
  'system.traffic': 'Runway and traffic', 'system.agl': 'Airfield lighting', 'system.navaids': 'Navigation', 'system.stands': 'Stands', 'system.pax': 'Passengers', 'system.baggage': 'Baggage', 'system.fuel': 'Fuel',
  'system.electrical': 'Electrical', 'system.hvac': 'HVAC', 'system.water': 'Water and drainage', 'system.fire': 'Fire safety', 'system.rescue': 'Rescue and fire', 'system.security': 'Security', 'system.lifts': 'Lifts and escalators',
  'system.it': 'IT and communications', 'system.energy': 'Lighting and energy', 'system.cargo': 'Cargo and landside', 'system.weather': 'Weather', 'system.core': 'Airport',
});
