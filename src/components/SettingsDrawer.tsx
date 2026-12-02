import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { Mode } from './App';
import {
  getDefaultExportDir,
  pickDefaultExportDir,
  setDefaultExportDir
} from '@utils/desktopBridge';
import { useFocus } from '../contexts/FocusContext';
import { SoundChannelId } from '@utils/ambientAudioEngine';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  mode: Mode;
  onSelectMode: (mode: Mode) => void;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapsed: (collapsed: boolean) => void;
}

const DEFAULT_SCENES: {
  label: string;
  volumes: Partial<Record<SoundChannelId, number>>;
}[] = [
  { label: '雨夜读书', volumes: { rain: 0.6, wind: 0.2 } },
  { label: '壁炉冬夜', volumes: { fire: 0.65, rain: 0.2 } },
  { label: '海边午后', volumes: { ocean: 0.6, wind: 0.25 } },
  { label: '深度屏蔽', volumes: { pink: 0.45 } }
];

export default function SettingsDrawer({
  open,
  onClose,
  mode,
  onSelectMode,
  sidebarCollapsed,
  onToggleSidebarCollapsed
}: SettingsDrawerProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { applyNoiseScene } = useFocus();

  const [exportDir, setExportDir] = useState<string>(() =>
    getDefaultExportDir()
  );
  const [bellEnabled, setBellEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('miaowu_bell_muted') !== '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (open) {
      setExportDir(getDefaultExportDir());
    }
  }, [open]);

  const handleBellChange = (checked: boolean) => {
    setBellEnabled(checked);
    try {
      localStorage.setItem('miaowu_bell_muted', checked ? '0' : '1');
    } catch {}
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: 340,
          backgroundColor: 'background.paper',
          borderLeft: isDark
            ? '1px solid rgba(242, 241, 236, 0.12)'
            : '1px solid rgba(36, 34, 32, 0.1)',
          p: 2.5,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between'
        }
      }}
    >
      <Box>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          mb={2}
        >
          <Typography fontSize={16} fontWeight={800}>
            设置
          </Typography>
          <IconButton size="small" onClick={onClose} aria-label="关闭设置">
            <Icon icon="mdi:close" fontSize={18} />
          </IconButton>
        </Stack>

        <Divider sx={{ mb: 2.5 }} />

        {/* 1. 外观 */}
        <Box mb={3}>
          <Typography fontSize={13} fontWeight={700} mb={1}>
            外观主题
          </Typography>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={mode}
            onChange={(_e, val) => {
              if (val) onSelectMode(val);
            }}
          >
            <ToggleButton value="light" sx={{ fontSize: 13 }}>
              浅色
            </ToggleButton>
            <ToggleButton value="dark" sx={{ fontSize: 13 }}>
              深色
            </ToggleButton>
            <ToggleButton value="system" sx={{ fontSize: 13 }}>
              跟随系统
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {/* 2. 默认导出目录 */}
        <Box mb={3}>
          <Typography fontSize={13} fontWeight={700} mb={0.6}>
            默认导出文件夹
          </Typography>
          <Typography
            fontSize={12}
            color="text.secondary"
            mb={1.2}
            sx={{ wordBreak: 'break-all' }}
          >
            {exportDir
              ? exportDir
              : '未设置（每次保存文件时弹出系统保存框）'}
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              onClick={async () => {
                const picked = await pickDefaultExportDir();
                if (picked) setExportDir(picked);
              }}
            >
              选择文件夹
            </Button>
            {exportDir && (
              <Button
                size="small"
                color="secondary"
                onClick={() => {
                  setDefaultExportDir('');
                  setExportDir('');
                }}
              >
                恢复每次询问
              </Button>
            )}
          </Stack>
        </Box>

        {/* 3. 界面与专注 */}
        <Box mb={3}>
          <Typography fontSize={13} fontWeight={700} mb={1}>
            界面与专注
          </Typography>
          <Stack spacing={1.2}>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
            >
              <Typography fontSize={13} color="text.primary">
                收起左侧导航栏
              </Typography>
              <Switch
                size="small"
                checked={sidebarCollapsed}
                onChange={(e) => onToggleSidebarCollapsed(e.target.checked)}
              />
            </Stack>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
            >
              <Typography fontSize={13} color="text.primary">
                专注结束播放提示音
              </Typography>
              <Switch
                size="small"
                checked={bellEnabled}
                onChange={(e) => handleBellChange(e.target.checked)}
              />
            </Stack>
          </Stack>
        </Box>

        {/* 4. 快速切换白噪音场景 */}
        <Box>
          <Typography fontSize={13} fontWeight={700} mb={1}>
            快速开启白噪音场景
          </Typography>
          <Stack direction="row" spacing={0.8} flexWrap="wrap" useFlexGap>
            {DEFAULT_SCENES.map((s) => (
              <Button
                key={s.label}
                size="small"
                variant="outlined"
                onClick={() => applyNoiseScene(s.volumes)}
                sx={{ fontSize: 12, py: 0.4, px: 1.2 }}
              >
                {s.label}
              </Button>
            ))}
          </Stack>
        </Box>
      </Box>

      <Box pt={2} sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1.2} alignItems="center">
          <Box
            component="img"
            src="/cat-avatar.png"
            alt="喵呜工具"
            sx={{ width: 28, height: 28, borderRadius: '8px' }}
          />
          <Box>
            <Typography fontSize={13} fontWeight={700}>
              喵呜工具
            </Typography>
            <Typography fontSize={11.5} color="text.secondary">
              离线本地桌面工具箱 · v1.0
            </Typography>
          </Box>
        </Stack>
      </Box>
    </Drawer>
  );
}
