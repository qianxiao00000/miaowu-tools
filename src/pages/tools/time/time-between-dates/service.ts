import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import duration from 'dayjs/plugin/duration';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(duration);

export const unitHierarchy = [
  'years',
  'months',
  'days',
  'hours',
  'minutes',
  'seconds',
  'milliseconds'
] as const;

export type TimeUnit = (typeof unitHierarchy)[number];
export type TimeDifference = Record<TimeUnit, number>;

export const WEEKDAY_ZH = [
  '星期日',
  '星期一',
  '星期二',
  '星期三',
  '星期四',
  '星期五',
  '星期六'
];

export const COMMON_TIMEZONES: { value: string; label: string }[] = [
  { value: 'local', label: '当前本地时区' },
  { value: 'GMT+8', label: '北京时间 / 新加坡 (UTC+8)' },
  { value: 'GMT+9', label: '东京 / 首尔 (UTC+9)' },
  { value: 'GMT+0', label: '伦敦 / 标准时间 (UTC+0)' },
  { value: 'GMT+1', label: '柏林 / 巴黎 (UTC+1)' },
  { value: 'GMT+4', label: '迪拜 (UTC+4)' },
  { value: 'GMT+10', label: '悉尼 (UTC+10)' },
  { value: 'GMT-5', label: '纽约 / 美东标准 (UTC-5)' },
  { value: 'GMT-4', label: '纽约 / 美东夏令 (UTC-4)' },
  { value: 'GMT-8', label: '洛杉矶 / 美西标准 (UTC-8)' },
  { value: 'GMT-7', label: '洛杉矶 / 美西夏令 (UTC-7)' }
];

export const tzMap: { [abbr: string]: string } = {
  EST: 'America/New_York',
  EDT: 'America/New_York',
  CST: 'America/Chicago',
  CDT: 'America/Chicago',
  MST: 'America/Denver',
  MDT: 'America/Denver',
  PST: 'America/Los_Angeles',
  PDT: 'America/Los_Angeles',
  GMT: 'Etc/GMT',
  UTC: 'Etc/UTC'
};

export const calculateTimeBetweenDates = (
  startDate: Date,
  endDate: Date
): TimeDifference => {
  let start = dayjs(startDate);
  let end = dayjs(endDate);

  if (end.isBefore(start)) {
    [start, end] = [end, start];
  }

  const years = end.diff(start, 'year');
  const startPlusYears = start.add(years, 'year');

  const months = end.diff(startPlusYears, 'month');
  const startPlusMonths = startPlusYears.add(months, 'month');

  const days = end.diff(startPlusMonths, 'day');
  const startPlusDays = startPlusMonths.add(days, 'day');

  const hours = end.diff(startPlusDays, 'hour');
  const startPlusHours = startPlusDays.add(hours, 'hour');

  const minutes = end.diff(startPlusHours, 'minute');
  const startPlusMinutes = startPlusHours.add(minutes, 'minute');

  const seconds = end.diff(startPlusMinutes, 'second');
  const startPlusSeconds = startPlusMinutes.add(seconds, 'second');

  const milliseconds = end.diff(startPlusSeconds, 'millisecond');

  return {
    years,
    months,
    days,
    hours,
    minutes,
    seconds,
    milliseconds
  };
};

export const formatTimeDifference = (
  difference: TimeDifference,
  includeUnits: TimeUnit[] = unitHierarchy.slice(0, -2)
): string => {
  const normalized = { ...difference };

  if (normalized.milliseconds >= 1000) {
    normalized.seconds += Math.floor(normalized.milliseconds / 1000);
    normalized.milliseconds %= 1000;
  }
  if (normalized.seconds >= 60) {
    normalized.minutes += Math.floor(normalized.seconds / 60);
    normalized.seconds %= 60;
  }
  if (normalized.minutes >= 60) {
    normalized.hours += Math.floor(normalized.minutes / 60);
    normalized.minutes %= 60;
  }
  if (normalized.hours >= 24) {
    normalized.days += Math.floor(normalized.hours / 24);
    normalized.hours %= 24;
  }

  const unitLabels: Record<TimeUnit, string> = {
    years: '年',
    months: '个月',
    days: '天',
    hours: '小时',
    minutes: '分钟',
    seconds: '秒',
    milliseconds: '毫秒'
  };

  const parts = unitHierarchy
    .filter((key) => includeUnits.includes(key) && normalized[key] > 0)
    .map((key) => `${normalized[key]} ${unitLabels[key]}`);

  if (parts.length === 0) {
    return '0 分钟（同一时间）';
  }

  return parts.join(' ');
};

export const getTimeWithTimezone = (
  dateString: string,
  timeString: string,
  tz: string
): Date => {
  const safeTime = timeString && timeString.trim() ? timeString.trim() : '00:00';
  if (!dateString) {
    throw new Error('请选择有效的日期');
  }

  if (tz === 'local') {
    const parsed = dayjs(`${dateString}T${safeTime}`);
    if (!parsed.isValid()) throw new Error('日期或时间格式无效');
    return parsed.toDate();
  }

  if (tzMap[tz]) {
    return dayjs
      .tz(`${dateString} ${safeTime}`, 'YYYY-MM-DD HH:mm', tzMap[tz])
      .toDate();
  }

  const match = tz.match(/^GMT(?:([+-]\d{1,2})(?::(\d{2}))?)?$/);
  if (!match) {
    throw new Error('不支持的时区格式');
  }

  const utcDate = dayjs.utc(`${dateString}T${safeTime}Z`);
  if (!utcDate.isValid()) {
    throw new Error('日期或时间格式无效');
  }

  const offsetHours = match[1] ? parseInt(match[1], 10) : 0;
  const offsetMinutes = match[2] ? parseInt(match[2], 10) : 0;
  const totalOffsetMinutes =
    offsetHours * 60 + (offsetHours < 0 ? -offsetMinutes : offsetMinutes);

  return utcDate.subtract(totalOffsetMinutes, 'minute').toDate();
};

export const formatTimeWithLargestUnit = (
  difference: TimeDifference,
  largestUnit: TimeUnit
): string => {
  const largestUnitIndex = unitHierarchy.indexOf(largestUnit);
  const unitsToInclude = unitHierarchy.slice(
    largestUnitIndex,
    unitHierarchy.length - 1
  );
  return formatTimeDifference(difference, unitsToInclude);
};

/**
 * 统计两个日期之间的周一至周五工作日数量（不含法定调休，按标准自然周计算）
 */
export function countWeekdaysBetween(startDate: Date, endDate: Date): number {
  let s = dayjs(startDate).startOf('day');
  let e = dayjs(endDate).startOf('day');
  if (e.isBefore(s)) {
    [s, e] = [e, s];
  }
  const totalDays = e.diff(s, 'day');
  if (totalDays === 0) return 0;

  const fullWeeks = Math.floor(totalDays / 7);
  let workdays = fullWeeks * 5;
  const remainder = totalDays % 7;
  for (let i = 0; i < remainder; i++) {
    const dow = s.add(i, 'day').day();
    if (dow !== 0 && dow !== 6) {
      workdays += 1;
    }
  }
  return workdays;
}

/**
 * 按工作日往后/往前推算日期
 */
export function addWorkdays(base: Date, amount: number): Date {
  let cursor = dayjs(base);
  let remaining = Math.abs(Math.trunc(amount));
  const step = amount >= 0 ? 1 : -1;
  while (remaining > 0) {
    cursor = cursor.add(step, 'day');
    const dow = cursor.day();
    if (dow !== 0 && dow !== 6) {
      remaining -= 1;
    }
  }
  return cursor.toDate();
}
