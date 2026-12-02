import React, { useState } from 'react';
import {
  alpha,
  Box,
  Button,
  Grid,
  IconButton,
  InputBase,
  Slider,
  Stack,
  TextField,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { Helmet } from 'react-helmet';
import { FocusModeType, useFocus } from '../../contexts/FocusContext';
import { SOUND_CHANNELS, SoundChannelId } from '@utils/ambientAudioEngine';

const PRESETS: { id: FocusModeType; label: string }[] = [
  { id: 'focus25', label: '25 分' },
  { id: 'deep45', label: '45 分' },
  { id: 'short5', label: '5 分' },
  { id: 'long15', label: '15 分' }
];

const SCENES: {
  name: string;
  volumes: Partial<Record<SoundChannelId, number>>;
}[] = [
  { name: '雨夜读书', volumes: { rain: 0.65, wind: 0.25 } },
  { name: '壁炉冬夜', volumes: { fire: 0.7, rain: 0.25 } },
  { name: '海边午后', volumes: { ocean: 0.65, wind: 0.3 } },
  { name: '安静书屋', volumes: { cafe: 0.55, rain: 0.2 } },
  { name: '深度屏蔽', volumes: { pink: 0.45 } }
];

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FocusStudioPage() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const {
    mode,
    totalSeconds,
    remainingSeconds,
    timerRunning,
    goalText,
    stats,
    setGoalText,
    selectPreset,
    toggleTimer,
    resetTimer,
    noisePlaying,
    channelVolumes,
    toggleNoise,
    setChannelVolume,
    applyNoiseScene
  } = useFocus();

  const [zenMode, setZenMode] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customMins, setCustomMins] = useState('30');

  const progress =
    totalSeconds > 0
      ? Math.max(
          0,
          Math.min(1, (totalSeconds - remainingSeconds) / totalSeconds)
        )
      : 0;
  const radius = 98;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - progress);

  const ringColor = timerRunning
    ? theme.palette.secondary.main
    : theme.palette.primary.main;

  const timerRing = (
    <Box
      sx={{
        position: 'relative',
        width: 224,
        height: 224,
        mx: 'auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <svg width="224" height="224" style={{ transform: 'rotate(-90deg)' }}>
        <circle
          cx="112"
          cy="112"
          r={radius}
          fill="none"
          stroke={isDark ? 'rgba(242,241,236,0.1)' : 'rgba(36,34,32,0.08)'}
          strokeWidth="8"
        />
        <circle
          cx="112"
          cy="112"
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeOffset}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>

      <Box sx={{ position: 'absolute', textAlign: 'center', width: 160 }}>
        <Typography
          sx={{
            fontSize: 44,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.05
          }}
        >
          {formatClock(remainingSeconds)}
        </Typography>
        <InputBase
          value={goalText}
          onChange={(e) => setGoalText(e.target.value)}
          placeholder="写下专注小目标…"
          inputProps={{ style: { textAlign: 'center' } }}
          sx={{
            mt: 0.6,
            fontSize: 12.5,
            color: 'text.secondary',
            width: '100%'
          }}
        />
      </Box>
    </Box>
  );

  if (zenMode) {
    return (
      <Box
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: 1300,
          backgroundColor: 'background.default',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          p: 4
        }}
      >
        <Button
          variant="outlined"
          size="small"
          onClick={() => setZenMode(false)}
          startIcon={<Icon icon="mdi:fullscreen-exit" fontSize={16} />}
          sx={{ position: 'absolute', top: 60, right: 24 }}
        >
          退出全屏
        </Button>

        {timerRing}

        <Stack direction="row" spacing={1.2} mt={3.5} alignItems="center">
          <Button
            variant="contained"
            onClick={toggleTimer}
            startIcon={
              <Icon icon={timerRunning ? 'mdi:pause' : 'mdi:play'} fontSize={18} />
            }
            sx={{ px: 3.5 }}
          >
            {timerRunning ? '暂停' : '开始专注'}
          </Button>
          <Button
            variant="outlined"
            onClick={toggleNoise}
            startIcon={
              <Icon
                icon={noisePlaying ? 'mdi:volume-high' : 'mdi:volume-off'}
                fontSize={18}
              />
            }
          >
            {noisePlaying ? '静音环境声' : '开启环境声'}
          </Button>
          <IconButton size="small" onClick={resetTimer} aria-label="重置">
            <Icon icon="mdi:restart" fontSize={19} />
          </IconButton>
        </Stack>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: 'calc(100vh - 44px)',
        backgroundColor: 'background.default',
        px: { xs: 2.5, md: 4 },
        py: 4
      }}
    >
      <Helmet title="专注与白噪音 - 喵呜工具" />
      <Box maxWidth={680} mx="auto">
        {/* 1. 居中主角：计时环 */}
        {timerRing}

        {/* 2. 时长预设与开始按钮 */}
        <Stack
          direction="row"
          spacing={1}
          justifyContent="center"
          alignItems="center"
          mt={2.5}
          flexWrap="wrap"
          useFlexGap
        >
          {PRESETS.map((p) => {
            const active = mode === p.id && !showCustom;
            return (
              <Button
                key={p.id}
                size="small"
                variant={active ? 'contained' : 'outlined'}
                onClick={() => {
                  setShowCustom(false);
                  selectPreset(p.id);
                }}
                sx={{
                  minWidth: 64,
                  fontSize: 13,
                  borderColor: active ? 'primary.main' : 'divider',
                  color: active ? undefined : 'text.secondary'
                }}
              >
                {p.label}
              </Button>
            );
          })}
          <Button
            size="small"
            variant={mode === 'custom' || showCustom ? 'contained' : 'outlined'}
            onClick={() => setShowCustom((prev) => !prev)}
            sx={{
              fontSize: 13,
              borderColor:
                mode === 'custom' || showCustom ? 'primary.main' : 'divider',
              color:
                mode === 'custom' || showCustom ? undefined : 'text.secondary'
            }}
          >
            自定义
          </Button>
        </Stack>

        {showCustom && (
          <Stack
            direction="row"
            spacing={1}
            justifyContent="center"
            alignItems="center"
            mt={1.5}
          >
            <TextField
              size="small"
              type="number"
              value={customMins}
              onChange={(e) => setCustomMins(e.target.value)}
              inputProps={{ min: 1, max: 180 }}
              sx={{ width: 88 }}
            />
            <Typography fontSize={13} color="text.secondary">
              分钟
            </Typography>
            <Button
              size="small"
              variant="outlined"
              onClick={() => {
                selectPreset('custom', parseInt(customMins, 10) || 30);
                setShowCustom(false);
              }}
            >
              确定
            </Button>
          </Stack>
        )}

        <Stack
          direction="row"
          spacing={1}
          justifyContent="center"
          alignItems="center"
          mt={2.5}
        >
          <Button
            variant="contained"
            size="large"
            onClick={toggleTimer}
            startIcon={
              <Icon icon={timerRunning ? 'mdi:pause' : 'mdi:play'} fontSize={19} />
            }
            sx={{ px: 4.5 }}
          >
            {timerRunning ? '暂停专注' : '开始专注'}
          </Button>
          <IconButton
            onClick={resetTimer}
            aria-label="重置计时"
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: '10px',
              backgroundColor: 'background.paper'
            }}
          >
            <Icon icon="mdi:restart" fontSize={19} />
          </IconButton>
        </Stack>

        {/* 3. 环境声控制区（3×2 紧凑滑杆，无副标题） */}
        <Box
          mt={5}
          p={2.5}
          sx={{
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
            backgroundColor: 'background.paper'
          }}
        >
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            mb={2}
          >
            <Typography fontSize={15} fontWeight={700}>
              环境声
            </Typography>
            <Button
              size="small"
              variant={noisePlaying ? 'contained' : 'outlined'}
              onClick={toggleNoise}
              startIcon={
                <Icon
                  icon={noisePlaying ? 'mdi:volume-high' : 'mdi:play'}
                  fontSize={16}
                />
              }
              sx={{ fontSize: 12.5, py: 0.35 }}
            >
              {noisePlaying ? '播放中' : '开启环境声'}
            </Button>
          </Stack>

          <Grid container spacing={2}>
            {SOUND_CHANNELS.map((ch) => {
              const vol = channelVolumes[ch.id] || 0;
              const active = noisePlaying && vol > 0.01;
              return (
                <Grid item xs={12} sm={4} key={ch.id}>
                  <Stack
                    direction="row"
                    spacing={1.2}
                    alignItems="center"
                    sx={{
                      px: 1.2,
                      py: 0.8,
                      borderRadius: '8px',
                      backgroundColor: active
                        ? alpha(theme.palette.primary.main, isDark ? 0.12 : 0.06)
                        : 'transparent'
                    }}
                  >
                    <IconButton
                      size="small"
                      onClick={() =>
                        setChannelVolume(ch.id, vol > 0.01 ? 0 : 0.55)
                      }
                      sx={{
                        p: 0.4,
                        color: active ? 'primary.main' : 'text.secondary'
                      }}
                    >
                      <Icon icon={ch.icon} fontSize={18} />
                    </IconButton>
                    <Typography
                      fontSize={13}
                      fontWeight={active ? 700 : 500}
                      noWrap
                      sx={{ minWidth: 54 }}
                    >
                      {ch.name}
                    </Typography>
                    <Slider
                      size="small"
                      value={Math.round(vol * 100)}
                      onChange={(_e, v) =>
                        setChannelVolume(ch.id, (v as number) / 100)
                      }
                      sx={{ flex: 1 }}
                    />
                  </Stack>
                </Grid>
              );
            })}
          </Grid>

          <Stack
            direction="row"
            spacing={1}
            alignItems="center"
            mt={2.2}
            pt={1.8}
            flexWrap="wrap"
            useFlexGap
            sx={{ borderTop: '1px solid', borderColor: 'divider' }}
          >
            <Typography fontSize={12.5} color="text.secondary" mr={0.5}>
              场景
            </Typography>
            {SCENES.map((sc) => (
              <Button
                key={sc.name}
                size="small"
                variant="outlined"
                onClick={() => applyNoiseScene(sc.volumes)}
                sx={{
                  fontSize: 12,
                  py: 0.25,
                  px: 1.2,
                  borderColor: 'divider',
                  color: 'text.primary'
                }}
              >
                {sc.name}
              </Button>
            ))}
          </Stack>
        </Box>

        {/* 4. 底部统计与全屏沉浸 */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          mt={2.5}
          px={0.5}
        >
          <Typography
            fontSize={13}
            color="text.secondary"
            sx={{ fontVariantNumeric: 'tabular-nums' }}
          >
            今日 {stats.completedSessions} 轮 · {stats.totalMinutes} 分钟
          </Typography>
          <Button
            size="small"
            onClick={() => setZenMode(true)}
            startIcon={<Icon icon="mdi:fullscreen" fontSize={16} />}
            sx={{ fontSize: 12.5, color: 'text.secondary' }}
          >
            全屏沉浸
          </Button>
        </Stack>
      </Box>
    </Box>
  );
}
