import React, { useEffect, useMemo, useRef, useState } from 'react';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import {
  alpha,
  Autocomplete,
  Box,
  Divider,
  InputAdornment,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
import { Icon } from '@iconify/react';
import { Mode } from 'components/App';
import { useTranslation } from 'react-i18next';
import {
  filterTools,
  getToolsByCategory,
  normalizeToolCategory,
  tools
} from '@tools/index';
import { ToolCategory } from '@tools/defineTool';
import { validNamespaces } from '../../i18n';
import { getToolCategoryTitle } from '@utils/string';

interface MiaowuWindowAPI {
  minimize: () => void;
  toggleMaximize: () => void;
  close: () => void;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  isAlwaysOnTop?: () => Promise<boolean>;
  setAlwaysOnTop?: (flag: boolean) => Promise<boolean>;
}

declare global {
  interface Window {
    miaowuWindow?: MiaowuWindowAPI;
  }
}

interface NavbarProps {
  mode: Mode;
  onChangeMode: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ mode, onChangeMode }) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation(validNamespaces);

  const [isMaximized, setIsMaximized] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const hasNativeControls = Boolean(window.miaowuWindow);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    if (!window.miaowuWindow) {
      return () => window.removeEventListener('keydown', onKeyDown);
    }
    window.miaowuWindow
      .isMaximized()
      .then((val) => setIsMaximized(val))
      .catch(() => {});
    window.miaowuWindow
      .isAlwaysOnTop?.()
      .then((val) => setAlwaysOnTop(val))
      .catch(() => {});
    const unsubscribe = window.miaowuWindow.onMaximizedChange((val) => {
      setIsMaximized(val);
    });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // 计算精简面包屑
  const breadcrumbs = useMemo(() => {
    const p = location.pathname;
    if (p === '/') return [{ label: '工作台' }];
    if (p === '/favorites') {
      return [{ label: '工作台', to: '/' }, { label: '我的收藏' }];
    }
    if (p === '/focus') {
      return [{ label: '工作台', to: '/' }, { label: '专注与白噪音' }];
    }
    if (p.startsWith('/categories/')) {
      const cat = p.replace('/categories/', '') as ToolCategory;
      return [
        { label: '工作台', to: '/' },
        { label: getToolCategoryTitle(cat, t) }
      ];
    }
    const clean = p.replace(/^\/+/, '');
    const matchedTool = tools.find((item) => item.path === clean);
    if (matchedTool) {
      const normCat = normalizeToolCategory(matchedTool.type);
      const catObj = getToolsByCategory([], t).find((c) => c.type === normCat);
      return [
        { label: '工作台', to: '/' },
        {
          label: catObj?.rawTitle || getToolCategoryTitle(normCat, t),
          to: `/categories/${normCat}`
        },
        { label: t(matchedTool.name) }
      ];
    }
    return [{ label: '工作台', to: '/' }];
  }, [location.pathname, t]);

  // 唯一全局搜索选项（按 7 大类排序）
  const searchOptions = useMemo(() => {
    const list = searchQuery.trim()
      ? filterTools(tools, searchQuery.trim(), [], t)
      : tools;
    const order = [
      'converters',
      'pdf',
      'image-generic',
      'video',
      'json',
      'string',
      'time'
    ];
    return [...list].sort(
      (a, b) =>
        order.indexOf(normalizeToolCategory(a.type)) -
        order.indexOf(normalizeToolCategory(b.type))
    );
  }, [searchQuery, t]);

  const handleTogglePin = async () => {
    if (!window.miaowuWindow?.setAlwaysOnTop) return;
    const next = await window.miaowuWindow.setAlwaysOnTop(!alwaysOnTop);
    setAlwaysOnTop(next);
  };

  const modeLabel =
    mode === 'dark'
      ? '深色（点击切换）'
      : mode === 'light'
        ? '浅色（点击切换）'
        : '跟随系统（点击切换）';

  return (
    <AppBar
      position="sticky"
      elevation={0}
      className="titlebar-drag"
      onDoubleClick={() => window.miaowuWindow?.toggleMaximize()}
      sx={{
        height: 44,
        backgroundColor: isDark
          ? 'rgba(21, 25, 21, 0.96)'
          : 'rgba(250, 248, 242, 0.96)',
        backdropFilter: 'blur(10px)',
        borderBottom: '1px solid',
        borderColor: 'divider',
        color: 'text.primary',
        zIndex: (th) => th.zIndex.appBar + 10
      }}
    >
      <Toolbar
        disableGutters
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr minmax(240px, 420px) 1fr',
          alignItems: 'center',
          width: '100%',
          minHeight: '44px !important',
          height: 44,
          pl: 1.5,
          pr: hasNativeControls ? 0 : 1.5
        }}
      >
        {/* 左侧：24px 小猫图标 + 面包屑（去掉重复的喵呜工具大字） */}
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          minWidth={0}
          className="titlebar-no-drag"
          sx={{ justifySelf: 'start', overflow: 'hidden', pr: 1 }}
        >
          <Box
            component={Link}
            to="/"
            sx={{
              display: { xs: 'flex', md: 'none' },
              alignItems: 'center',
              flexShrink: 0
            }}
          >
            <Box
              component="img"
              src="/cat-avatar.png"
              alt="工作台"
              sx={{
                width: 24,
                height: 24,
                borderRadius: '6px',
                objectFit: 'cover',
                border: isDark
                  ? '1px solid rgba(242,241,236,0.35)'
                  : '1px solid rgba(36,34,32,0.3)'
              }}
            />
          </Box>

          <Stack
            direction="row"
            spacing={0.6}
            alignItems="center"
            minWidth={0}
            sx={{ overflow: 'hidden' }}
          >
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <React.Fragment key={`${crumb.label}-${idx}`}>
                  {idx > 0 && (
                    <Typography fontSize={12} color="text.secondary" sx={{ opacity: 0.5 }}>
                      /
                    </Typography>
                  )}
                  {crumb.to && !isLast ? (
                    <Typography
                      component={Link}
                      to={crumb.to}
                      fontSize={12.5}
                      color="text.secondary"
                      noWrap
                      sx={{
                        '&:hover': { color: 'text.primary' }
                      }}
                    >
                      {crumb.label}
                    </Typography>
                  ) : (
                    <Typography
                      fontSize={12.5}
                      fontWeight={600}
                      color="text.primary"
                      noWrap
                    >
                      {crumb.label}
                    </Typography>
                  )}
                </React.Fragment>
              );
            })}
          </Stack>
        </Stack>

        {/* 中间：全应用唯一的全局搜索框 */}
        <Box className="titlebar-no-drag" sx={{ width: '100%' }}>
          <Autocomplete
            size="small"
            open={searchOpen}
            onOpen={() => setSearchOpen(true)}
            onClose={() => setSearchOpen(false)}
            autoHighlight
            options={searchOptions}
            noOptionsText="未找到匹配工具"
            filterOptions={(opts) => opts}
            groupBy={(opt) => normalizeToolCategory(opt.type)}
            renderGroup={(params) => (
              <li key={params.key}>
                <Box
                  sx={{
                    position: 'sticky',
                    top: -8,
                    px: 1.5,
                    py: 0.6,
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: 'primary.main',
                    backgroundColor: isDark ? '#222A21' : '#EEF6E6',
                    zIndex: 1
                  }}
                >
                  {getToolCategoryTitle(params.group, t)}
                </Box>
                <ul style={{ padding: 0, margin: 0 }}>{params.children}</ul>
              </li>
            )}
            inputValue={searchQuery}
            onInputChange={(_e, val, reason) => {
              if (reason !== 'reset') setSearchQuery(val);
            }}
            getOptionLabel={(opt) => t(opt.name)}
            isOptionEqualToValue={(a, b) => a.path === b.path}
            popupIcon={null}
            onChange={(_e, val) => {
              if (val) {
                setSearchQuery('');
                setSearchOpen(false);
                searchInputRef.current?.blur();
                navigate('/' + val.path);
              }
            }}
            renderOption={(props, opt) => (
              <Box
                component="li"
                {...props}
                key={opt.path}
                sx={{ py: '6px !important', px: '12px !important' }}
              >
                <Stack
                  direction="row"
                  spacing={1.2}
                  alignItems="center"
                  width="100%"
                  minWidth={0}
                >
                  <Icon
                    icon={opt.icon}
                    fontSize={17}
                    color={theme.palette.text.secondary}
                  />
                  <Typography fontSize={13} fontWeight={600} noWrap>
                    {t(opt.name)}
                  </Typography>
                  <Typography
                    fontSize={12}
                    color="text.secondary"
                    noWrap
                    sx={{ ml: 'auto !important', pl: 1 }}
                  >
                    {t(opt.shortDescription)}
                  </Typography>
                </Stack>
              </Box>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                inputRef={searchInputRef}
                placeholder="搜索工具"
                InputProps={{
                  ...params.InputProps,
                  startAdornment: (
                    <InputAdornment position="start" sx={{ ml: 0.4, mr: 0.2 }}>
                      <Icon
                        icon="mdi:magnify"
                        fontSize={16}
                        color={theme.palette.text.secondary}
                      />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <Typography
                      fontSize={11}
                      fontWeight={600}
                      color="text.secondary"
                      sx={{
                        px: 0.7,
                        py: 0.15,
                        borderRadius: '5px',
                        border: '1px solid',
                        borderColor: 'divider',
                        lineHeight: 1.3,
                        opacity: 0.75,
                        mr: -0.4
                      }}
                    >
                      Ctrl K
                    </Typography>
                  ),
                  sx: {
                    height: 30,
                    fontSize: 12.5,
                    borderRadius: '8px',
                    backgroundColor: isDark
                      ? 'rgba(29, 35, 29, 0.9)'
                      : 'rgba(255, 255, 255, 0.9)',
                    '& input': {
                      py: '0 !important'
                    }
                  }
                }}
              />
            )}
          />
        </Box>

        {/* 右侧：仅留置顶 + 主题 + 窗口三键 */}
        <Stack
          direction="row"
          alignItems="center"
          spacing={0.4}
          height="100%"
          className="titlebar-no-drag"
          sx={{ justifySelf: 'end' }}
        >
          {hasNativeControls && (
            <Tooltip title={alwaysOnTop ? '取消窗口置顶' : '窗口置顶'} arrow>
              <IconButton
                size="small"
                onClick={handleTogglePin}
                aria-label="窗口置顶"
                sx={{
                  width: 30,
                  height: 30,
                  borderRadius: '8px',
                  color: alwaysOnTop ? 'primary.main' : 'text.secondary',
                  backgroundColor: alwaysOnTop
                    ? alpha(theme.palette.primary.main, 0.12)
                    : 'transparent'
                }}
              >
                <Icon
                  icon={alwaysOnTop ? 'mdi:pin' : 'mdi:pin-outline'}
                  fontSize={16}
                />
              </IconButton>
            </Tooltip>
          )}

          <Tooltip title={modeLabel} arrow>
            <IconButton
              onClick={onChangeMode}
              aria-label={modeLabel}
              size="small"
              sx={{
                width: 30,
                height: 30,
                borderRadius: '8px',
                color: 'text.secondary',
                mr: hasNativeControls ? 0.4 : 0
              }}
            >
              <Icon
                fontSize={17}
                icon={
                  mode === 'dark'
                    ? 'ic:round-dark-mode'
                    : mode === 'light'
                      ? 'ic:round-light-mode'
                      : 'ic:round-contrast'
                }
              />
            </IconButton>
          </Tooltip>

          {hasNativeControls && (
            <>
              <Divider orientation="vertical" flexItem sx={{ my: 1.4 }} />
              <Stack direction="row" height="100%">
                <Box
                  component="button"
                  type="button"
                  aria-label="最小化"
                  onClick={() => window.miaowuWindow?.minimize()}
                  sx={{
                    width: 42,
                    height: '100%',
                    border: 'none',
                    background: 'transparent',
                    color: 'text.secondary',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    '&:hover': {
                      backgroundColor: isDark
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(36,34,32,0.06)',
                      color: 'text.primary'
                    }
                  }}
                >
                  <Icon icon="mdi:window-minimize" fontSize={15} />
                </Box>
                <Box
                  component="button"
                  type="button"
                  aria-label={isMaximized ? '还原' : '最大化'}
                  onClick={() => window.miaowuWindow?.toggleMaximize()}
                  sx={{
                    width: 42,
                    height: '100%',
                    border: 'none',
                    background: 'transparent',
                    color: 'text.secondary',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    '&:hover': {
                      backgroundColor: isDark
                        ? 'rgba(255,255,255,0.08)'
                        : 'rgba(36,34,32,0.06)',
                      color: 'text.primary'
                    }
                  }}
                >
                  <Icon
                    icon={
                      isMaximized
                        ? 'mdi:window-restore'
                        : 'mdi:window-maximize'
                    }
                    fontSize={14}
                  />
                </Box>
                <Box
                  component="button"
                  type="button"
                  aria-label="关闭"
                  onClick={() => window.miaowuWindow?.close()}
                  sx={{
                    width: 44,
                    height: '100%',
                    border: 'none',
                    background: 'transparent',
                    color: 'text.secondary',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    '&:hover': {
                      backgroundColor: '#E14B5A',
                      color: '#FFFFFF'
                    }
                  }}
                >
                  <Icon icon="mdi:window-close" fontSize={16} />
                </Box>
              </Stack>
            </>
          )}
        </Stack>
      </Toolbar>
    </AppBar>
  );
};

export default Navbar;
