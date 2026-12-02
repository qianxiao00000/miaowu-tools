import React, { useEffect, useState } from 'react';
import {
  Box,
  Grid,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
  useTheme
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate, useParams } from 'react-router-dom';
import { filterTools, getToolsByCategory } from '../../tools';
import { getToolCategoryTitle } from '@utils/string';
import { Icon } from '@iconify/react';
import { Helmet } from 'react-helmet';
import { useTranslation } from 'react-i18next';
import { validNamespaces } from '../../i18n';
import { getBookmarkedToolPaths, toggleBookmarked } from '@utils/bookmark';

export default function ToolsByCategory() {
  const navigate = useNavigate();
  const theme = useTheme();
  const { categoryName } = useParams();
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [bookmarks, setBookmarks] = useState<string[]>(() =>
    getBookmarkedToolPaths()
  );
  const { t } = useTranslation(validNamespaces);

  useEffect(() => {
    setSearchTerm('');
    window.scrollTo({ top: 0 });
  }, [categoryName]);

  useEffect(() => {
    const sync = () => setBookmarks(getBookmarkedToolPaths());
    window.addEventListener('miaowu-bookmarks-updated', sync);
    return () => window.removeEventListener('miaowu-bookmarks-updated', sync);
  }, []);

  const rawTitle = getToolCategoryTitle(categoryName as string, t);
  const toolsByCategory = getToolsByCategory([], t).find(
    ({ type }) => type === categoryName
  );
  const categoryDefinedTools = toolsByCategory?.tools ?? [];
  const categoryTools = filterTools(categoryDefinedTools, searchTerm, [], t);

  return (
    <Box
      sx={{
        minHeight: 'calc(100vh - 44px)',
        backgroundColor: 'background.default',
        px: { xs: 2.5, md: 4 },
        py: 3.5
      }}
    >
      <Helmet>
        <title>{rawTitle} - 喵呜工具</title>
      </Helmet>

      <Box maxWidth={1040} mx="auto">
        {/* 页面标题行：左标题 / 右本类筛选 */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', sm: 'center' }}
          spacing={1.5}
          pb={2}
          mb={2.5}
          sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Typography fontSize={20} fontWeight={800} letterSpacing="-0.02em">
            {rawTitle}
          </Typography>

          <TextField
            size="small"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="在本类中筛选"
            aria-label="在本类中筛选"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon
                    sx={{ color: 'text.secondary', fontSize: 17 }}
                  />
                </InputAdornment>
              ),
              sx: {
                height: 34,
                fontSize: 13,
                borderRadius: '8px',
                backgroundColor: 'background.paper',
                minWidth: { sm: 220 }
              }
            }}
          />
        </Stack>

        {/* 两列 56px 紧凑列表 */}
        <Grid container spacing={1.2}>
          {categoryTools.map((tool) => {
            const pinned = bookmarks.includes(tool.path);
            return (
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
                    flex={1}
                  >
                    <Icon
                      icon={tool.icon ?? 'ph:compass-tool-thin'}
                      fontSize={18}
                      color={theme.palette.text.secondary}
                      style={{ flexShrink: 0 }}
                    />
                    <Typography
                      fontSize={14}
                      fontWeight={700}
                      color="text.primary"
                      noWrap
                      sx={{ flexShrink: 0 }}
                    >
                      {/*@ts-ignore*/}
                      {t(tool.name)}
                    </Typography>
                    <Typography
                      fontSize={13}
                      color="text.secondary"
                      noWrap
                      sx={{ opacity: 0.88 }}
                    >
                      {/*@ts-ignore*/}
                      {t(tool.shortDescription)}
                    </Typography>
                  </Stack>

                  <IconButton
                    size="small"
                    aria-label={pinned ? '取消收藏' : '收藏'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleBookmarked(tool.path);
                    }}
                    sx={{ p: 0.5, flexShrink: 0 }}
                  >
                    <Icon
                      icon={pinned ? 'mdi:heart' : 'mdi:heart-outline'}
                      fontSize={17}
                      color={
                        pinned
                          ? theme.palette.secondary.main
                          : theme.palette.text.secondary
                      }
                    />
                  </IconButton>
                </Box>
              </Grid>
            );
          })}
        </Grid>
      </Box>
    </Box>
  );
}
