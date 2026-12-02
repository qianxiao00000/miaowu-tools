import React, { useContext, useMemo, useState } from 'react';
import {
  alpha,
  Box,
  Button,
  Chip,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Switch,
  FormControlLabel,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import dayjs from 'dayjs';
import {
  addWorkdays,
  calculateTimeBetweenDates,
  COMMON_TIMEZONES,
  countWeekdaysBetween,
  formatTimeDifference,
  getTimeWithTimezone,
  WEEKDAY_ZH
} from './service';
import { CustomSnackBarContext } from 'contexts/CustomSnackBarContext';

type CalcTab = 'between' | 'offset';
type OffsetUnit = 'day' | 'workday' | 'week' | 'month' | 'year';

const todayStr = () => dayjs().format('YYYY-MM-DD');
const nowTimeStr = () => dayjs().format('HH:mm');

export default function TimeBetweenDates() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { showSnackBar } = useContext(CustomSnackBarContext);

  const [tab, setTab] = useState<CalcTab>('between');

  // === 模式 1：日期间隔计算 ===
  const [startDate, setStartDate] = useState<string>(todayStr());
  const [startTime, setStartTime] = useState<string>('00:00');
  const [startTz, setStartTz] = useState<string>('local');

  const [endDate, setEndDate] = useState<string>(
    dayjs().add(7, 'day').format('YYYY-MM-DD')
  );
  const [endTime, setEndTime] = useState<string>('00:00');
  const [endTz, setEndTz] = useState<string>('local');
  const [includeEndDay, setIncludeEndDay] = useState<boolean>(false);

  // === 模式 2：日期加减推算 ===
  const [baseDate, setBaseDate] = useState<string>(todayStr());
  const [direction, setDirection] = useState<'after' | 'before'>('after');
  const [offsetAmount, setOffsetAmount] = useState<string>('30');
  const [offsetUnit, setOffsetUnit] = useState<OffsetUnit>('day');

  const handleSwap = () => {
    setStartDate(endDate);
    setStartTime(endTime);
    setStartTz(endTz);
    setEndDate(startDate);
    setEndTime(startTime);
    setEndTz(startTz);
  };

  const copyText = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => showSnackBar(`已复制：${text}`, 'success'))
      .catch(() => {});
  };

  const betweenStats = useMemo(() => {
    try {
      const sDate = getTimeWithTimezone(startDate, startTime, startTz);
      const rawEnd = getTimeWithTimezone(endDate, endTime, endTz);
      const eDate = includeEndDay
        ? dayjs(rawEnd).add(1, 'day').toDate()
        : rawEnd;

      const isReversed = dayjs(rawEnd).isBefore(dayjs(sDate));
      const diffMs = Math.abs(eDate.getTime() - sDate.getTime());
      const diffObj = calculateTimeBetweenDates(sDate, eDate);
      const exactText = formatTimeDifference(diffObj, [
        'years',
        'months',
        'days',
        'hours',
        'minutes'
      ]);

      const totalSeconds = Math.floor(diffMs / 1000);
      const totalMinutes = Math.floor(diffMs / 60000);
      const totalHours = Math.round((diffMs / 3600000) * 100) / 100;
      const totalDaysFloat = Math.round((diffMs / 86400000) * 100) / 100;
      const wholeDays = Math.floor(diffMs / 86400000);
      const weeks = Math.floor(wholeDays / 7);
      const remDays = wholeDays % 7;
      const workdays = countWeekdaysBetween(sDate, eDate);

      const startWeekday = WEEKDAY_ZH[dayjs(startDate).day()] ?? '';
      const endWeekday = WEEKDAY_ZH[dayjs(endDate).day()] ?? '';

      return {
        error: null as string | null,
        isReversed,
        exactText,
        startWeekday,
        endWeekday,
        cards: [
          {
            label: '折合总天数',
            value: `${totalDaysFloat.toLocaleString('zh-CN')} 天`,
            sub: includeEndDay ? '已含结束日当天 (+1 天)' : '按起止时刻精确折算'
          },
          {
            label: '工作日参考',
            value: `${workdays.toLocaleString('zh-CN')} 天`,
            sub: `周末约 ${Math.max(0, wholeDays - workdays)} 天（不含法定调休）`
          },
          {
            label: '折合周数',
            value:
              weeks > 0
                ? remDays > 0
                  ? `${weeks} 周 ${remDays} 天`
                  : `${weeks} 周`
                : `${remDays} 天`,
            sub: `共 ${wholeDays.toLocaleString('zh-CN')} 个整天`
          },
          {
            label: '总小时数',
            value: `${totalHours.toLocaleString('zh-CN')} 小时`,
            sub: '精确到小数点后两位'
          },
          {
            label: '总分钟数',
            value: `${totalMinutes.toLocaleString('zh-CN')} 分钟`,
            sub: '点击卡片可复制结果'
          },
          {
            label: '总秒数',
            value: `${totalSeconds.toLocaleString('zh-CN')} 秒`,
            sub: '点击卡片可复制结果'
          }
        ]
      };
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : '日期格式有误，请检查输入',
        isReversed: false,
        exactText: '',
        startWeekday: '',
        endWeekday: '',
        cards: []
      };
    }
  }, [startDate, startTime, startTz, endDate, endTime, endTz, includeEndDay]);

  const offsetResult = useMemo(() => {
    const base = dayjs(baseDate);
    const num = Number(offsetAmount);
    if (!base.isValid() || !Number.isFinite(num) || num < 0) {
      return null;
    }
    const signed = direction === 'after' ? num : -num;
    let target: dayjs.Dayjs;
    if (offsetUnit === 'workday') {
      target = dayjs(addWorkdays(base.toDate(), signed));
    } else {
      target = base.add(signed, offsetUnit);
    }

    const formatted = target.format('YYYY 年 MM 月 DD 日');
    const iso = target.format('YYYY-MM-DD');
    const weekday = WEEKDAY_ZH[target.day()];
    const diffFromToday = target
      .startOf('day')
      .diff(dayjs().startOf('day'), 'day');
    const todayHint =
      diffFromToday === 0
        ? '就是今天'
        : diffFromToday > 0
          ? `距离今天还有 ${diffFromToday} 天`
          : `距离今天已过去 ${Math.abs(diffFromToday)} 天`;

    return { formatted, iso, weekday, todayHint };
  }, [baseDate, direction, offsetAmount, offsetUnit]);

  const cardSx = {
    p: 2.5,
    borderRadius: '12px',
    border: '1px solid',
    borderColor: 'divider',
    backgroundColor: 'background.paper'
  };

  return (
    <Stack spacing={2.5}>
      {/* 顶部模式切换栏 */}
      <Box
        sx={{
          borderBottom: '1px solid',
          borderColor: 'divider'
        }}
      >
        <Tabs
          value={tab}
          onChange={(_e, v: CalcTab) => setTab(v)}
          sx={{
            minHeight: 40,
            '& .MuiTab-root': {
              minHeight: 40,
              py: 1,
              px: 2,
              fontSize: 13.5,
              fontWeight: 600,
              textTransform: 'none'
            }
          }}
        >
          <Tab
            value="between"
            icon={<Icon icon="mdi:calendar-expand-horizontal" fontSize={17} />}
            iconPosition="start"
            label="两个日期间隔"
          />
          <Tab
            value="offset"
            icon={<Icon icon="mdi:calendar-arrow-right" fontSize={17} />}
            iconPosition="start"
            label="日期加减推算"
          />
        </Tabs>
      </Box>

      {tab === 'between' ? (
        <>
          {/* 起止日期输入双栏 */}
          <Grid container spacing={2} alignItems="stretch">
            <Grid item xs={12} md={5.5}>
              <Box sx={{ ...cardSx, height: '100%' }}>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  mb={2}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography fontSize={14} fontWeight={700}>
                      开始日期与时间
                    </Typography>
                    {betweenStats.startWeekday && (
                      <Chip
                        size="small"
                        label={betweenStats.startWeekday}
                        sx={{ height: 22, fontSize: 11.5 }}
                      />
                    )}
                  </Stack>
                  <Stack direction="row" spacing={0.5}>
                    <Button
                      size="small"
                      onClick={() => {
                        setStartDate(todayStr());
                        setStartTime('00:00');
                      }}
                      sx={{ fontSize: 12, minWidth: 0, px: 1, py: 0.2 }}
                    >
                      今天
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        setStartDate(todayStr());
                        setStartTime(nowTimeStr());
                      }}
                      sx={{ fontSize: 12, minWidth: 0, px: 1, py: 0.2 }}
                    >
                      此刻
                    </Button>
                  </Stack>
                </Stack>

                <Stack spacing={1.8}>
                  <Stack direction="row" spacing={1.5}>
                    <TextField
                      label="开始日期"
                      type="date"
                      size="small"
                      fullWidth
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                    <TextField
                      label="开始时间"
                      type="time"
                      size="small"
                      sx={{ width: 150, flexShrink: 0 }}
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Stack>
                  <FormControl size="small" fullWidth>
                    <InputLabel>开始时区</InputLabel>
                    <Select
                      label="开始时区"
                      value={startTz}
                      onChange={(e) => setStartTz(e.target.value)}
                    >
                      {COMMON_TIMEZONES.map((tz) => (
                        <MenuItem key={tz.value} value={tz.value}>
                          {tz.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Stack>
              </Box>
            </Grid>

            {/* 中间一键互换 */}
            <Grid
              item
              xs={12}
              md={1}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Tooltip title="互换开始与结束时间" arrow>
                <IconButton
                  onClick={handleSwap}
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    backgroundColor: 'background.paper',
                    width: 38,
                    height: 38,
                    '&:hover': {
                      borderColor: 'primary.main',
                      color: 'primary.main'
                    }
                  }}
                >
                  <Icon icon="mdi:swap-horizontal" fontSize={20} />
                </IconButton>
              </Tooltip>
            </Grid>

            <Grid item xs={12} md={5.5}>
              <Box sx={{ ...cardSx, height: '100%' }}>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  mb={2}
                >
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography fontSize={14} fontWeight={700}>
                      结束日期与时间
                    </Typography>
                    {betweenStats.endWeekday && (
                      <Chip
                        size="small"
                        label={betweenStats.endWeekday}
                        sx={{ height: 22, fontSize: 11.5 }}
                      />
                    )}
                  </Stack>
                  <Stack direction="row" spacing={0.5}>
                    <Button
                      size="small"
                      onClick={() => {
                        setEndDate(todayStr());
                        setEndTime('00:00');
                      }}
                      sx={{ fontSize: 12, minWidth: 0, px: 1, py: 0.2 }}
                    >
                      今天
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        setEndDate(dayjs().endOf('year').format('YYYY-MM-DD'));
                        setEndTime('00:00');
                      }}
                      sx={{ fontSize: 12, minWidth: 0, px: 1, py: 0.2 }}
                    >
                      年末
                    </Button>
                  </Stack>
                </Stack>

                <Stack spacing={1.8}>
                  <Stack direction="row" spacing={1.5}>
                    <TextField
                      label="结束日期"
                      type="date"
                      size="small"
                      fullWidth
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                    <TextField
                      label="结束时间"
                      type="time"
                      size="small"
                      sx={{ width: 150, flexShrink: 0 }}
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Stack>
                  <FormControl size="small" fullWidth>
                    <InputLabel>结束时区</InputLabel>
                    <Select
                      label="结束时区"
                      value={endTz}
                      onChange={(e) => setEndTz(e.target.value)}
                    >
                      {COMMON_TIMEZONES.map((tz) => (
                        <MenuItem key={tz.value} value={tz.value}>
                          {tz.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Stack>
              </Box>
            </Grid>
          </Grid>

          {/* 快捷跨度与包含结束日开关 */}
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            justifyContent="space-between"
            spacing={1}
            sx={{ px: 0.5 }}
          >
            <Stack direction="row" spacing={0.8} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography fontSize={12.5} color="text.secondary" mr={0.5}>
                快捷跨度：
              </Typography>
              {[
                { label: '7 天', days: 7 },
                { label: '30 天', days: 30 },
                { label: '90 天', days: 90 },
                { label: '180 天', days: 180 },
                { label: '1 年', days: 365 }
              ].map((preset) => (
                <Chip
                  key={preset.label}
                  label={`+${preset.label}`}
                  size="small"
                  clickable
                  onClick={() =>
                    setEndDate(
                      dayjs(startDate || todayStr())
                        .add(preset.days, 'day')
                        .format('YYYY-MM-DD')
                    )
                  }
                  sx={{ fontSize: 12 }}
                />
              ))}
            </Stack>

            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={includeEndDay}
                  onChange={(e) => setIncludeEndDay(e.target.checked)}
                />
              }
              label={
                <Typography fontSize={12.5} color="text.secondary">
                  包含结束日期当天（首尾都算 +1 天）
                </Typography>
              }
              sx={{ mr: 0 }}
            />
          </Stack>

          {/* 计算结果展示 */}
          {betweenStats.error ? (
            <Box
              sx={{
                ...cardSx,
                borderColor: 'error.main',
                color: 'error.main',
                fontSize: 13.5
              }}
            >
              {betweenStats.error}
            </Box>
          ) : (
            <>
              <Box
                onClick={() => copyText(betweenStats.exactText)}
                sx={{
                  ...cardSx,
                  py: 3,
                  cursor: 'pointer',
                  textAlign: 'center',
                  backgroundColor: isDark
                    ? alpha(theme.palette.primary.main, 0.1)
                    : alpha(theme.palette.primary.main, 0.05),
                  borderColor: alpha(theme.palette.primary.main, 0.3),
                  transition: 'border-color 0.15s ease',
                  '&:hover': {
                    borderColor: 'primary.main'
                  }
                }}
              >
                <Typography fontSize={12.5} color="text.secondary" mb={0.6}>
                  精确相差时长
                  {betweenStats.isReversed ? '（结束早于开始，已取绝对间隔）' : ''}
                  {' · 点击可复制'}
                </Typography>
                <Typography
                  fontSize={{ xs: 22, sm: 28 }}
                  fontWeight={800}
                  color="primary.main"
                >
                  {betweenStats.exactText}
                </Typography>
              </Box>

              <Grid container spacing={1.5}>
                {betweenStats.cards.map((item) => (
                  <Grid item xs={12} sm={6} md={4} key={item.label}>
                    <Box
                      onClick={() => copyText(item.value)}
                      sx={{
                        ...cardSx,
                        p: 2,
                        cursor: 'pointer',
                        transition: 'border-color 0.15s ease',
                        '&:hover': {
                          borderColor: 'primary.main'
                        }
                      }}
                    >
                      <Typography fontSize={12} color="text.secondary">
                        {item.label}
                      </Typography>
                      <Typography
                        fontSize={19}
                        fontWeight={700}
                        color="text.primary"
                        my={0.4}
                      >
                        {item.value}
                      </Typography>
                      <Typography fontSize={11.5} color="text.secondary">
                        {item.sub}
                      </Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </>
          )}
        </>
      ) : (
        /* === 模式 2：日期加减推算 === */
        <Grid container spacing={2.5} alignItems="stretch">
          <Grid item xs={12} md={6}>
            <Box sx={{ ...cardSx, height: '100%' }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                mb={2}
              >
                <Typography fontSize={14} fontWeight={700}>
                  推算条件
                </Typography>
                <Button
                  size="small"
                  onClick={() => setBaseDate(todayStr())}
                  sx={{ fontSize: 12, minWidth: 0, px: 1, py: 0.2 }}
                >
                  设为今天
                </Button>
              </Stack>

              <Stack spacing={2}>
                <TextField
                  label="基准日期"
                  type="date"
                  size="small"
                  fullWidth
                  value={baseDate}
                  onChange={(e) => setBaseDate(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />

                <Stack direction="row" spacing={1.5}>
                  <FormControl size="small" sx={{ minWidth: 148, flexShrink: 0 }}>
                    <InputLabel>推算方向</InputLabel>
                    <Select
                      label="推算方向"
                      value={direction}
                      onChange={(e) =>
                        setDirection(e.target.value as 'after' | 'before')
                      }
                    >
                      <MenuItem value="after">往后推算 (+)</MenuItem>
                      <MenuItem value="before">往前推算 (-)</MenuItem>
                    </Select>
                  </FormControl>

                  <TextField
                    label="数值"
                    type="number"
                    size="small"
                    fullWidth
                    value={offsetAmount}
                    onChange={(e) => setOffsetAmount(e.target.value)}
                    inputProps={{ min: 0, max: 99999 }}
                  />

                  <FormControl size="small" sx={{ minWidth: 136, flexShrink: 0 }}>
                    <InputLabel>单位</InputLabel>
                    <Select
                      label="单位"
                      value={offsetUnit}
                      onChange={(e) =>
                        setOffsetUnit(e.target.value as OffsetUnit)
                      }
                    >
                      <MenuItem value="day">天（自然日）</MenuItem>
                      <MenuItem value="workday">工作日</MenuItem>
                      <MenuItem value="week">周</MenuItem>
                      <MenuItem value="month">个月</MenuItem>
                      <MenuItem value="year">年</MenuItem>
                    </Select>
                  </FormControl>
                </Stack>

                <Stack direction="row" spacing={0.8} flexWrap="wrap" useFlexGap>
                  {[
                    { label: '+7 天', dir: 'after', val: '7', unit: 'day' },
                    { label: '+30 天', dir: 'after', val: '30', unit: 'day' },
                    { label: '+100 天', dir: 'after', val: '100', unit: 'day' },
                    {
                      label: '+15 工作日',
                      dir: 'after',
                      val: '15',
                      unit: 'workday'
                    },
                    { label: '-30 天', dir: 'before', val: '30', unit: 'day' },
                    { label: '+1 年', dir: 'after', val: '1', unit: 'year' }
                  ].map((item) => (
                    <Chip
                      key={item.label}
                      label={item.label}
                      size="small"
                      clickable
                      onClick={() => {
                        setDirection(item.dir as 'after' | 'before');
                        setOffsetAmount(item.val);
                        setOffsetUnit(item.unit as OffsetUnit);
                      }}
                      sx={{ fontSize: 12 }}
                    />
                  ))}
                </Stack>
              </Stack>
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box
              onClick={() =>
                offsetResult &&
                copyText(`${offsetResult.iso}（${offsetResult.weekday}）`)
              }
              sx={{
                ...cardSx,
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                cursor: offsetResult ? 'pointer' : 'default',
                backgroundColor: isDark
                  ? alpha(theme.palette.primary.main, 0.1)
                  : alpha(theme.palette.primary.main, 0.05),
                borderColor: alpha(theme.palette.primary.main, 0.3)
              }}
            >
              {offsetResult ? (
                <>
                  <Typography fontSize={12.5} color="text.secondary" mb={1}>
                    推算目标日期 · 点击复制
                  </Typography>
                  <Typography
                    fontSize={{ xs: 24, sm: 28 }}
                    fontWeight={800}
                    color="primary.main"
                  >
                    {offsetResult.formatted}
                  </Typography>
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    mt={1.2}
                  >
                    <Chip
                      label={offsetResult.weekday}
                      color="primary"
                      size="small"
                      sx={{ fontWeight: 600 }}
                    />
                    <Typography fontSize={13} color="text.secondary">
                      {offsetResult.todayHint}
                    </Typography>
                  </Stack>
                </>
              ) : (
                <Typography color="text.secondary" fontSize={13.5}>
                  请输入有效的基准日期与非负推算数值
                </Typography>
              )}
            </Box>
          </Grid>
        </Grid>
      )}
    </Stack>
  );
}
