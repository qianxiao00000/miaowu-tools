import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  alpha,
  Box,
  Button,
  Grid,
  Stack,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { tools } from '@tools/index';
import { DefinedTool } from '@tools/defineTool';
import { validNamespaces } from '../../i18n';
import { getBookmarkedToolPaths } from '@utils/bookmark';
import { clearRecentToolPaths, getRecentToolPaths } from '@utils/recentTools';

const DEFAULT_PINNED_PATHS = [
  'converters/word-to-pdf',
  'converters/pdf-to-word',
  'image-generic/doc-scanner',
  'image-generic/privacy-mosaic',
  'image-generic/id-photo-helper',
  'pdf/images-to-a4-pdf',
  'pdf/pdf-watermark',
  'time/batch-rename'
];

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export default function Home() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const navigate = useNavigate();
  const { t } = useTranslation(validNamespaces);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [bookmarkedPaths, setBookmarkedPaths] = useState<string[]>(() =>
    getBookmarkedToolPaths()
  );
  const [recentPaths, setRecentPaths] = useState<string[]>(() =>
    getRecentToolPaths()
  );

  useEffect(() => {
    const syncRecent = () => setRecentPaths(getRecentToolPaths());
    const syncBookmarks = () => setBookmarkedPaths(getBookmarkedToolPaths());
    window.addEventListener('miaowu-recent-updated', syncRecent);
    window.addEventListener('miaowu-bookmarks-updated', syncBookmarks);
    window.addEventListener('storage', syncRecent);
    return () => {
      window.removeEventListener('miaowu-recent-updated', syncRecent);
      window.removeEventListener('miaowu-bookmarks-updated', syncBookmarks);
      window.removeEventListener('storage', syncRecent);
    };
  }, []);

  const toolMap = useMemo(() => {
    const m = new Map<string, DefinedTool>();
    for (const item of tools) m.set(item.path, item);
    return m;
  }, []);

  const recentTools = useMemo(
    () =>
      recentPaths
        .map((p) => toolMap.get(p))
        .filter((item): item is DefinedTool => Boolean(item))
        .slice(0, 6),
    [recentPaths, toolMap]
  );

  // 常用工具 8 个：收藏优先排前面，不足 8 个用默认高频补齐
  const commonTools = useMemo(() => {
    const seen = new Set<string>();
    const list: DefinedTool[] = [];
    for (const p of [...bookmarkedPaths, ...DEFAULT_PINNED_PATHS]) {
      if (list.length >= 8) break;
      const found = toolMap.get(p);
      if (found && !seen.has(found.path)) {
        seen.add(found.path);
        list.push(found);
      }
    }
    return list;
  }, [bookmarkedPaths, toolMap]);

  const dispatchPickedFiles = (files: File[]) => {
    if (!files.length) return;
    window.dispatchEvent(
      new CustomEvent('miaowu-files-selected', { detail: files })
    );
  };

  return (
    <Box
      sx={{
        minHeight: 'calc(100vh - 44px)',
        backgroundColor: 'background.default',
        px: { xs: 2.5, md: 4 },
        py: 3.5
      }}
    >
      <Helmet title="工作台 - 喵呜工具" />
      <Box maxWidth={1040} mx="auto">
        {/* 1. 页面标题行：左问候 + 右打开文件 */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          mb={2.5}
        >
          <Typography fontSize={20} fontWeight={800} letterSpacing="-0.02em">
            {getGreeting()}
          </Typography>
          <Button
            variant="outlined"
            size="small"
            onClick={() => fileInputRef.current?.click()}
            startIcon={<Icon icon="mdi:folder-open-outline" fontSize={16} />}
            sx={{
              fontSize: 13,
              px: 1.6,
              py: 0.55,
              borderColor: 'divider',
              color: 'text.primary',
              backgroundColor: 'background.paper',
              '&:hover': {
                borderColor: 'primary.main',
                backgroundColor: 'background.paper'
              }
            }}
          >
            打开文件…
          </Button>
        </Stack>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            const list = Array.from(e.target.files || []);
            dispatchPickedFiles(list);
            e.target.value = '';
          }}
        />

        {/* 2. 中央大拖放区（高 140px） */}
        <Box
          onClick={() => fileInputRef.current?.click()}
          sx={{
            height: 140,
            borderRadius: '12px',
            border: '1px dashed',
            borderColor: isDark
              ? 'rgba(242, 241, 236, 0.22)'
              : 'rgba(36, 34, 32, 0.22)',
            backgroundColor: 'background.paper',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'border-color 0.16s ease, background-color 0.16s ease',
            '&:hover': {
              borderColor: 'primary.main',
              backgroundColor: alpha(
                theme.palette.primary.main,
                isDark ? 0.08 : 0.04
              )
            }
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center">
            <Icon
              icon="mdi:tray-arrow-down"
              fontSize={20}
              color={theme.palette.primary.main}
            />
            <Typography fontSize={14.5} fontWeight={700} color="text.primary">
              拖入文件，或按 Ctrl+V 粘贴截图 / 文本
            </Typography>
          </Stack>
          <Typography fontSize={12.5} color="text.secondary" mt={0.8}>
            支持 Word · PDF · Excel · PPT · 图片 · 字幕，自动匹配工具并直接载入
          </Typography>
        </Box>

        {/* 3. 最近使用（单行横向列表） */}
        {recentTools.length > 0 && (
          <Box mt={4}>
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              mb={1.2}
            >
              <Typography fontSize={15} fontWeight={700}>
                最近使用
              </Typography>
              <Button
                size="small"
                onClick={() => clearRecentToolPaths()}
                sx={{
                  fontSize: 12,
                  color: 'text.secondary',
                  minWidth: 'auto',
                  px: 0.8,
                  py: 0.2
                }}
              >
                清空
              </Button>
            </Stack>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {recentTools.map((tool) => (
                <Box
                  key={tool.path}
                  onClick={() => navigate('/' + tool.path)}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.9,
                    px: 1.5,
                    py: 0.75,
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: 'divider',
                    backgroundColor: 'background.paper',
                    cursor: 'pointer',
                    transition: 'border-color 0.16s ease',
                    '&:hover': {
                      borderColor: 'primary.main'
                    }
                  }}
                >
                  <Icon
                    icon={tool.icon}
                    fontSize={16}
                    color={theme.palette.text.secondary}
                  />
                  <Typography fontSize={13} fontWeight={600}>
                    {t(tool.name)}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </Box>
        )}

        {/* 4. 常用工具（4×2 网格，8 个） */}
        <Box mt={4}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            mb={1.4}
          >
            <Typography fontSize={15} fontWeight={700}>
              常用工具
            </Typography>
            <Typography fontSize={12} color="text.secondary">
              收藏的工具会自动排在前面
            </Typography>
          </Stack>

          <Grid container spacing={1.5}>
            {commonTools.map((tool) => {
              const pinned = bookmarkedPaths.includes(tool.path);
              return (
                <Grid item xs={12} sm={6} md={3} key={tool.path}>
                  <Box
                    onClick={() => navigate('/' + tool.path)}
                    sx={{
                      height: '100%',
                      p: 2,
                      borderRadius: '12px',
                      border: '1px solid',
                      borderColor: 'divider',
                      backgroundColor: 'background.paper',
                      cursor: 'pointer',
                      transition: 'border-color 0.16s ease',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 1,
                      '&:hover': {
                        borderColor: 'primary.main'
                      }
                    }}
                  >
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Icon
                        icon={tool.icon}
                        fontSize={19}
                        color={theme.palette.primary.main}
                      />
                      {pinned && (
                        <Icon
                          icon="mdi:heart"
                          fontSize={14}
                          color={theme.palette.secondary.main}
                        />
                      )}
                    </Stack>
                    <Box>
                      <Typography fontSize={14} fontWeight={700} noWrap>
                        {t(tool.name)}
                      </Typography>
                      <Typography
                        fontSize={12}
                        color="text.secondary"
                        noWrap
                        mt={0.3}
                      >
                        {t(tool.shortDescription)}
                      </Typography>
                    </Box>
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      </Box>
    </Box>
  );
}
