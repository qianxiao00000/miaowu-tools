import { Box } from '@mui/material';
import React, { ReactNode } from 'react';
import { Helmet } from 'react-helmet';
import ToolHeader from './ToolHeader';
import { getToolsByCategory, normalizeToolCategory } from '@tools/index';
import { getI18nNamespaceFromToolCategory } from '../utils/string';
import { IconifyIcon } from '@iconify/react';
import { useTranslation } from 'react-i18next';
import { ToolCategory } from '@tools/defineTool';
import { FullI18nKey } from '../i18n';

export default function ToolLayout({
  children,
  icon,
  i18n,
  type,
  fullPath
}: {
  icon?: IconifyIcon | string;
  type: ToolCategory;
  fullPath: string;
  children: ReactNode;
  i18n?: {
    name: FullI18nKey;
    description: FullI18nKey;
    shortDescription: FullI18nKey;
  };
}) {
  const { t } = useTranslation([
    'translation',
    getI18nNamespaceFromToolCategory(type)
  ]);

  //@ts-ignore
  const toolTitle: string = t(i18n.name);
  //@ts-ignore
  const toolDescription: string = t(i18n.description);

  const displayCategory = normalizeToolCategory(type);
  const categoryData = getToolsByCategory([], t).find(
    (category) => category.type === displayCategory
  );
  const relatedTools =
    categoryData?.tools
      .filter((tool) => tool.path !== fullPath)
      .slice(0, 8) ?? [];

  return (
    <Box
      width="100%"
      minHeight="calc(100vh - 44px)"
      sx={{
        backgroundColor: 'background.default',
        px: { xs: 2.5, md: 4 },
        py: 3.5
      }}
    >
      <Helmet>
        <title>{`${toolTitle} - 喵呜工具`}</title>
      </Helmet>
      <Box width="100%" maxWidth={1040} mx="auto">
        <ToolHeader
          title={toolTitle}
          description={toolDescription}
          icon={icon}
          type={type}
          path={fullPath}
          relatedTools={relatedTools}
        />
        {children}
      </Box>
    </Box>
  );
}
