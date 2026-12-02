import React, { useEffect, useState } from 'react';
import {
  alpha,
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  Stack,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getToolsByCategory, normalizeToolCategory, tools } from '@tools/index';
import { useFocus } from '../contexts/FocusContext';
import { validNamespaces } from '../i18n';
import { getBookmarkedToolPaths } from '@utils/bookmark';

function formatMiniTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenSettings: () => void;
}

export default function Sidebar({
  collapsed,
  onToggleCollapsed,
  onOpenSettings
}: SidebarProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation(validNamespaces);
  const {
    timerRunning,
    remainingSeconds,
    noisePlaying,
    toggleTimer,
    toggleNoise
  } = useFocus();

  const [bookmarkCount, setBookmarkCount] = useState<number>(
    () => getBookmarkedToolPaths().length
  );

  useEffect(() => {
    const syncBookmarks = () =>
      setBookmarkCount(getBookmarkedToolPaths().length);
    window.addEventListener('miaowu-bookmarks-updated', syncBookmarks);
    window.addEventListener('storage', syncBookmarks);
    return () => {
      window.removeEventListener('miaowu-bookmarks-updated', syncBookmarks);
      window.removeEventListener('storage', syncBookmarks);
    };
  }, []);

  const categories = getToolsByCategory([], t);
  const isHome = location.pathname === '/';
  const isFavorites = location.pathname === '/favorites';
  const isFocus = location.pathname === '/focus';
  const focusActive = timerRunning || noisePlaying;

  // 若当前在某个工具内页，高亮其所属大类
  const currentToolCat = (() => {
    const clean = location.pathname.replace(/^\/+/, '');
    const found = tools.find((item) => item.path === clean);
    return found ? normalizeToolCategory(found.type) : null;
  })();

  const navItemSx = (active: boolean) => ({
    borderRadius: '10px',
    mb: 0.4,
    px: collapsed ? 1 : 1.4,
    py: 0.8,
    minHeight: 36,
    justifyContent: collapsed ? 'center' : 'space-between',
    backgroundColor: active
      ? alpha(theme.palette.primary.main, isDark ? 0.18 : 0.11)
      : 'transparent',
    color: active ? 'primary.main' : 'text.primary',
    '&:hover': {
      backgroundColor: active
        ? alpha(theme.palette.primary.main, isDark ? 0.22 : 0.14)
        : isDark
          ? 'rgba(255,255,255,0.04)'
          : 'rgba(36,34,32,0.04)'
    }
  });

  return (
    <Box
      component="aside"
      sx={{
        display: { xs: 'none', md: 'flex' },
        flexDirection: 'column',
        width: collapsed ? 56 : 200,
        minWidth: collapsed ? 56 : 200,
        height: 'calc(100vh - 44px)',
        position: 'sticky',
        top: 44,
        borderRight: '1px solid',
        borderColor: 'divider',
        backgroundColor: isDark ? '#191E19' : '#F6F4EC',
        transition:
          'width 0.18s cubic-bezier(0.22, 1, 0.36, 1), min-width 0.18s cubic-bezier(0.22, 1, 0.36, 1)',
        overflow: 'hidden',
        zIndex: 5
      }}
    >
      {/* 1. 品牌唯一入口 + 折叠按钮 */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent={collapsed ? 'center' : 'space-between'}
        sx={{ px: collapsed ? 0.8 : 1.6, pt: 1.6, pb: 1 }}
      >
        {!collapsed && (
          <Stack
            direction="row"
            spacing={1.1}
            alignItems="center"
            onClick={() => navigate('/')}
            sx={{ cursor: 'pointer', minWidth: 0 }}
          >
            <Box
              component="img"
              src="/cat-avatar.png"
              alt="喵呜工具"
              sx={{
                width: 26,
                height: 26,
                borderRadius: '7px',
                border: isDark
                  ? '1px solid rgba(242,241,236,0.35)'
                  : '1px solid rgba(36,34,32,0.35)'
              }}
            />
            <Typography fontSize={15} fontWeight={800} letterSpacing="-0.02em" noWrap>
              喵呜工具
            </Typography>
          </Stack>
        )}
        <Tooltip title={collapsed ? '展开侧栏' : '收起侧栏'} placement="right" arrow>
          <IconButton
            size="small"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? '展开侧栏' : '收起侧栏'}
            sx={{ borderRadius: '8px', color: 'text.secondary' }}
          >
            <Icon
              icon={collapsed ? 'mdi:dock-left' : 'mdi:Backburger'}
              fontSize={17}
            />
          </IconButton>
        </Tooltip>
      </Stack>

      {/* 2. 导航主体 */}
      <Box sx={{ flex: 1, overflowY: 'auto', px: 1, py: 0.5 }}>
        <List disablePadding>
          <Tooltip title={collapsed ? '工作台' : ''} placement="right" arrow>
            <ListItemButton onClick={() => navigate('/')} sx={navItemSx(isHome)}>
              <Stack direction="row" alignItems="center" spacing={1.2}>
                <Icon
                  icon="mdi:view-dashboard-outline"
                  fontSize={18}
                  color={
                    isHome
                      ? theme.palette.primary.main
                      : theme.palette.text.secondary
                  }
                />
                {!collapsed && (
                  <Typography fontSize={13.5} fontWeight={isHome ? 700 : 500}>
                    工作台
                  </Typography>
                )}
              </Stack>
            </ListItemButton>
          </Tooltip>

          <Tooltip title={collapsed ? '我的收藏' : ''} placement="right" arrow>
            <ListItemButton
              onClick={() => navigate('/favorites')}
              sx={navItemSx(isFavorites)}
            >
              <Stack direction="row" alignItems="center" spacing={1.2}>
                <Icon
                  icon={bookmarkCount > 0 ? 'mdi:heart' : 'mdi:heart-outline'}
                  fontSize={18}
                  color={
                    isFavorites
                      ? theme.palette.primary.main
                      : bookmarkCount > 0
                        ? theme.palette.secondary.main
                        : theme.palette.text.secondary
                  }
                />
                {!collapsed && (
                  <Typography
                    fontSize={13.5}
                    fontWeight={isFavorites ? 700 : 500}
                  >
                    我的收藏
                  </Typography>
                )}
              </Stack>
              {!collapsed && bookmarkCount > 0 && (
                <Typography
                  fontSize={12}
                  color="text.secondary"
                  sx={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {bookmarkCount}
                </Typography>
              )}
            </ListItemButton>
          </Tooltip>

          <Divider sx={{ my: 1 }} />

          {categories.map((cat) => {
            const catPath = `/categories/${cat.type}`;
            const active =
              location.pathname === catPath || currentToolCat === cat.type;
            const label = t(
              `translation:categories.${cat.type}.title`,
              cat.title
            );
            return (
              <Tooltip
                key={cat.type}
                title={collapsed ? label : ''}
                placement="right"
                arrow
              >
                <ListItemButton
                  onClick={() => navigate(catPath)}
                  sx={navItemSx(active)}
                >
                  <Stack direction="row" alignItems="center" spacing={1.2} minWidth={0}>
                    <Icon
                      icon={cat.icon}
                      fontSize={18}
                      color={
                        active
                          ? theme.palette.primary.main
                          : theme.palette.text.secondary
                      }
                    />
                    {!collapsed && (
                      <Typography
                        fontSize={13.5}
                        fontWeight={active ? 700 : 500}
                        noWrap
                      >
                        {label}
                      </Typography>
                    )}
                  </Stack>
                </ListItemButton>
              </Tooltip>
            );
          })}
        </List>
      </Box>

      {/* 3. 底部常驻：专注迷你播放器 + 设置 */}
      <Box
        sx={{
          p: 1,
          borderTop: '1px solid',
          borderColor: 'divider'
        }}
      >
        {collapsed ? (
          <Stack spacing={0.6} alignItems="center">
            <Tooltip
              title={`专注与白噪音（${formatMiniTime(remainingSeconds)}）`}
              placement="right"
              arrow
            >
              <IconButton
                size="small"
                onClick={() => navigate('/focus')}
                sx={{
                  borderRadius: '9px',
                  color:
                    isFocus || focusActive
                      ? 'secondary.main'
                      : 'text.secondary',
                  backgroundColor: focusActive
                    ? alpha(theme.palette.secondary.main, 0.12)
                    : 'transparent'
                }}
              >
                <Icon icon="mdi:timer-outline" fontSize={18} />
              </IconButton>
            </Tooltip>
            <Tooltip title="设置" placement="right" arrow>
              <IconButton
                size="small"
                onClick={onOpenSettings}
                sx={{ borderRadius: '9px', color: 'text.secondary' }}
              >
                <Icon icon="mdi:cog-outline" fontSize={18} />
              </IconButton>
            </Tooltip>
          </Stack>
        ) : (
          <Stack spacing={0.6}>
            {/* 专注迷你播放器 */}
            <Box
              sx={{
                px: 1.1,
                py: 0.75,
                borderRadius: '10px',
                border: '1px solid',
                borderColor:
                  isFocus || focusActive ? 'secondary.main' : 'divider',
                backgroundColor: focusActive
                  ? alpha(theme.palette.secondary.main, isDark ? 0.14 : 0.08)
                  : 'background.paper',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <Stack direction="row" spacing={0.6} alignItems="center">
                <IconButton
                  size="small"
                  onClick={toggleTimer}
                  aria-label={timerRunning ? '暂停专注' : '开始专注'}
                  sx={{ p: 0.35, color: focusActive ? 'secondary.main' : 'primary.main' }}
                >
                  <Icon
                    icon={timerRunning ? 'mdi:pause' : 'mdi:play'}
                    fontSize={16}
                  />
                </IconButton>
                <Typography
                  onClick={() => navigate('/focus')}
                  fontSize={13}
                  fontWeight={700}
                  sx={{
                    cursor: 'pointer',
                    fontVariantNumeric: 'tabular-nums',
                    color: focusActive ? 'secondary.main' : 'text.primary'
                  }}
                >
                  {formatMiniTime(remainingSeconds)}
                </Typography>
              </Stack>

              <Stack direction="row" spacing={0.3} alignItems="center">
                <Tooltip title={noisePlaying ? '静音白噪音' : '播放环境声'} arrow>
                  <IconButton
                    size="small"
                    onClick={toggleNoise}
                    sx={{
                      p: 0.4,
                      color: noisePlaying ? 'secondary.main' : 'text.secondary'
                    }}
                  >
                    <Icon
                      icon={noisePlaying ? 'mdi:weather-rainy' : 'mdi:headphones'}
                      fontSize={15}
                    />
                  </IconButton>
                </Tooltip>
                <Tooltip title="打开专注面板" arrow>
                  <IconButton
                    size="small"
                    onClick={() => navigate('/focus')}
                    sx={{ p: 0.4, color: 'text.secondary' }}
                  >
                    <Icon icon="mdi:chevron-right" fontSize={16} />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Box>

            {/* 设置入口 */}
            <ListItemButton
              onClick={onOpenSettings}
              sx={{
                borderRadius: '10px',
                px: 1.2,
                py: 0.65,
                minHeight: 34
              }}
            >
              <Stack direction="row" spacing={1.1} alignItems="center">
                <Icon
                  icon="mdi:cog-outline"
                  fontSize={17}
                  color={theme.palette.text.secondary}
                />
                <Typography fontSize={13} color="text.secondary" fontWeight={500}>
                  设置
                </Typography>
              </Stack>
            </ListItemButton>
          </Stack>
        )}
      </Box>
    </Box>
  );
}
