import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Grid,
  IconButton,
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
import { getBookmarkedToolPaths, toggleBookmarked } from '@utils/bookmark';

export default function FavoritesPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const { t } = useTranslation(validNamespaces);

  const [paths, setPaths] = useState<string[]>(() => getBookmarkedToolPaths());

  useEffect(() => {
    const sync = () => setPaths(getBookmarkedToolPaths());
    window.addEventListener('miaowu-bookmarks-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('miaowu-bookmarks-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const favoriteTools = useMemo(() => {
    const map = new Map<string, DefinedTool>();
    for (const item of tools) map.set(item.path, item);
    return paths
      .map((p) => map.get(p))
      .filter((item): item is DefinedTool => Boolean(item));
  }, [paths]);

  return (
    <Box
      sx={{
        minHeight: 'calc(100vh - 44px)',
        backgroundColor: 'background.default',
        px: { xs: 2.5, md: 4 },
        py: 3.5
      }}
    >
      <Helmet title="我的收藏 - 喵呜工具" />
      <Box maxWidth={1040} mx="auto">
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          mb={2.5}
        >
          <Typography fontSize={20} fontWeight={800} letterSpacing="-0.02em">
            我的收藏
          </Typography>
          <Typography fontSize={12.5} color="text.secondary">
            {favoriteTools.length > 0
              ? `共 ${favoriteTools.length} 个收藏工具`
              : ''}
          </Typography>
        </Stack>

        {favoriteTools.length === 0 ? (
          <Box
            sx={{
              p: 6,
              borderRadius: '12px',
              border: '1px dashed',
              borderColor: 'divider',
              backgroundColor: 'background.paper',
              textAlign: 'center'
            }}
          >
            <Icon
              icon="mdi:heart-outline"
              fontSize={28}
              color={theme.palette.text.secondary}
            />
            <Typography fontSize={14} fontWeight={600} mt={1}>
              还没有收藏的工具
            </Typography>
            <Typography fontSize={12.5} color="text.secondary" mt={0.5}>
              在分类列表或工具页右上角点击 ♡ 即可收藏到这里，并优先展示在工作台。
            </Typography>
          </Box>
        ) : (
          <Grid container spacing={1.2}>
            {favoriteTools.map((tool) => (
              <Grid item xs={12} md={6} key={tool.path}>
                <Box
                  onClick={() => navigate('/' + tool.path)}
                  sx={{
                    height: 56,
                    px: 2,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider',
                    backgroundColor: 'background.paper',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    cursor: 'pointer',
                    transition: 'border-color 0.16s ease',
                    '&:hover': {
                      borderColor: 'primary.main'
                    }
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={1.4}
                    alignItems="center"
                    minWidth={0}
                  >
                    <Icon
                      icon={tool.icon}
                      fontSize={18}
                      color={theme.palette.text.secondary}
                    />
                    <Typography
                      fontSize={14}
                      fontWeight={700}
                      noWrap
                      sx={{ flexShrink: 0 }}
                    >
                      {t(tool.name)}
                    </Typography>
                    <Typography fontSize={13} color="text.secondary" noWrap>
                      {t(tool.shortDescription)}
                    </Typography>
                  </Stack>

                  <IconButton
                    size="small"
                    aria-label="取消收藏"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleBookmarked(tool.path);
                    }}
                  >
                    <Icon
                      icon="mdi:heart"
                      fontSize={17}
                      color={theme.palette.secondary.main}
                    />
                  </IconButton>
                </Box>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    </Box>
  );
}
