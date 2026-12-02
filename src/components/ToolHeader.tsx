import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon, IconifyIcon } from '@iconify/react';
import { isBookmarked, toggleBookmarked } from '@utils/bookmark';
import { DefinedTool } from '@tools/defineTool';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { validNamespaces } from '../i18n';

interface ToolHeaderProps {
  title: string;
  description: string;
  icon?: IconifyIcon | string;
  type: string;
  path: string;
  relatedTools?: DefinedTool[];
}

export default function ToolHeader({
  icon,
  title,
  description,
  path,
  relatedTools = []
}: ToolHeaderProps) {
  const theme = useTheme();
  const navigate = useNavigate();
  const { t } = useTranslation(validNamespaces);
  const [bookmarked, setBookmarked] = useState<boolean>(() =>
    isBookmarked(path)
  );
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  useEffect(() => {
    setBookmarked(isBookmarked(path));
    const sync = () => setBookmarked(isBookmarked(path));
    window.addEventListener('miaowu-bookmarks-updated', sync);
    return () => window.removeEventListener('miaowu-bookmarks-updated', sync);
  }, [path]);

  return (
    <Box pb={2.5} mb={2.5} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Stack
        direction="row"
        alignItems="flex-start"
        justifyContent="space-between"
        spacing={2}
      >
        <Box minWidth={0}>
          <Stack direction="row" spacing={1.2} alignItems="center">
            {icon && (
              <Icon
                icon={icon}
                fontSize={22}
                color={theme.palette.primary.main}
              />
            )}
            <Typography
              fontSize={20}
              fontWeight={800}
              letterSpacing="-0.02em"
              color="text.primary"
            >
              {title}
            </Typography>
          </Stack>
          <Typography
            fontSize={13}
            color="text.secondary"
            mt={0.6}
            lineHeight={1.55}
          >
            {description}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} alignItems="center" flexShrink={0}>
          <Tooltip title={bookmarked ? '取消收藏' : '加入收藏'} arrow>
            <IconButton
              size="small"
              aria-label={bookmarked ? '取消收藏' : '加入收藏'}
              onClick={() => toggleBookmarked(path)}
              sx={{
                width: 34,
                height: 34,
                borderRadius: '8px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper'
              }}
            >
              <Icon
                fontSize={18}
                color={
                  bookmarked
                    ? theme.palette.secondary.main
                    : theme.palette.text.secondary
                }
                icon={bookmarked ? 'mdi:heart' : 'mdi:heart-outline'}
              />
            </IconButton>
          </Tooltip>

          {relatedTools.length > 0 && (
            <>
              <Button
                size="small"
                variant="outlined"
                onClick={(e) => setAnchorEl(e.currentTarget)}
                endIcon={<Icon icon="mdi:chevron-down" fontSize={16} />}
                sx={{
                  height: 34,
                  fontSize: 12.5,
                  borderRadius: '8px',
                  borderColor: 'divider',
                  color: 'text.secondary',
                  backgroundColor: 'background.paper',
                  '&:hover': {
                    borderColor: 'primary.main',
                    color: 'text.primary'
                  }
                }}
              >
                相关工具
              </Button>
              <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={() => setAnchorEl(null)}
                PaperProps={{
                  sx: {
                    mt: 0.6,
                    minWidth: 200,
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider'
                  }
                }}
              >
                {relatedTools.map((rt) => (
                  <MenuItem
                    key={rt.path}
                    onClick={() => {
                      setAnchorEl(null);
                      navigate('/' + rt.path);
                    }}
                    sx={{ fontSize: 13, gap: 1.2, py: 0.9 }}
                  >
                    <Icon
                      icon={rt.icon}
                      fontSize={17}
                      color={theme.palette.text.secondary}
                    />
                    {/*@ts-ignore*/}
                    {t(rt.name)}
                  </MenuItem>
                ))}
              </Menu>
            </>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
