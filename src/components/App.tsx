import { BrowserRouter, useLocation, useRoutes } from 'react-router-dom';
import routesConfig from '../config/routesConfig';
import Navbar from './Navbar';
import Sidebar from './Sidebar';
import SettingsDrawer from './SettingsDrawer';
import { Suspense, useState, useEffect } from 'react';
import Loading from './Loading';
import { Box, CssBaseline, Theme, ThemeProvider } from '@mui/material';
import { CustomSnackBarProvider } from '../contexts/CustomSnackBarContext';
import { SnackbarProvider } from 'notistack';
import { tools } from '../tools';
import './index.css';
import { darkTheme, lightTheme } from '../config/muiConfig';
import ScrollToTopButton from './ScrollToTopButton';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { UserTypeFilterProvider } from 'providers/UserTypeFilterProvider';
import { recordRecentToolPath } from '@utils/recentTools';
import FileDropOverlay from './FileDropOverlay';
import { IncomingFileProvider } from '../contexts/IncomingFileContext';
import { FocusProvider } from '../contexts/FocusContext';
import FocusStudioPage from '../pages/focus';
import FavoritesPage from '../pages/favorites';
import ErrorBoundary from './ErrorBoundary';

export type Mode = 'dark' | 'light' | 'system';

const validToolPaths = new Set(tools.map((tool) => tool.path));

const RouteRecentTracker = () => {
  const location = useLocation();
  useEffect(() => {
    const cleanPath = location.pathname.replace(/^\/+/, '');
    if (validToolPaths.has(cleanPath)) {
      recordRecentToolPath(cleanPath);
    }
  }, [location.pathname]);
  return null;
};

const AppRoutes = () => {
  const updatedRoutesConfig = [
    ...routesConfig,
    { path: '/focus', element: <FocusStudioPage /> },
    { path: '/favorites', element: <FavoritesPage /> }
  ];
  tools.forEach((tool) => {
    updatedRoutesConfig.push({ path: tool.path, element: tool.component() });
  });
  return useRoutes(updatedRoutesConfig);
};

function App() {
  const [mode, setMode] = useState<Mode>(
    () => (localStorage.getItem('theme') || 'light') as Mode
  );
  const [theme, setTheme] = useState<Theme>(() => getTheme(mode));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('miaowu_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => setTheme(getTheme(mode)), [mode]);

  useEffect(() => {
    const systemDarkModeQuery = window.matchMedia(
      '(prefers-color-scheme: dark)'
    );
    const handleThemeChange = (e: MediaQueryListEvent) => {
      if ((localStorage.getItem('theme') || 'light') === 'system') {
        setTheme(e.matches ? darkTheme : lightTheme);
      }
    };
    systemDarkModeQuery.addEventListener('change', handleThemeChange);

    return () => {
      systemDarkModeQuery.removeEventListener('change', handleThemeChange);
    };
  }, []);

  const handleSelectMode = (next: Mode) => {
    setMode(next);
    localStorage.setItem('theme', next);
  };

  const handleSetSidebarCollapsed = (flag: boolean) => {
    setSidebarCollapsed(flag);
    try {
      localStorage.setItem('miaowu_sidebar_collapsed', flag ? '1' : '0');
    } catch {}
  };

  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <SnackbarProvider
          maxSnack={5}
          anchorOrigin={{
            vertical: 'bottom',
            horizontal: 'right'
          }}
        >
          <CustomSnackBarProvider>
            <UserTypeFilterProvider>
              <IncomingFileProvider>
                <FocusProvider>
                  <BrowserRouter>
                    <RouteRecentTracker />
                    <FileDropOverlay />
                    <Navbar
                      mode={mode}
                      onChangeMode={() => handleSelectMode(nextMode(mode))}
                    />
                    <Box
                      display="flex"
                      width="100%"
                      minHeight="calc(100vh - 44px)"
                    >
                      <Sidebar
                        collapsed={sidebarCollapsed}
                        onToggleCollapsed={() =>
                          handleSetSidebarCollapsed(!sidebarCollapsed)
                        }
                        onOpenSettings={() => setSettingsOpen(true)}
                      />
                      <Box component="main" flex={1} minWidth={0}>
                        <ErrorBoundary>
                          <Suspense fallback={<Loading />}>
                            <AppRoutes />
                          </Suspense>
                        </ErrorBoundary>
                      </Box>
                    </Box>
                    <SettingsDrawer
                      open={settingsOpen}
                      onClose={() => setSettingsOpen(false)}
                      mode={mode}
                      onSelectMode={handleSelectMode}
                      sidebarCollapsed={sidebarCollapsed}
                      onToggleSidebarCollapsed={handleSetSidebarCollapsed}
                    />
                  </BrowserRouter>
                </FocusProvider>
              </IncomingFileProvider>
            </UserTypeFilterProvider>
          </CustomSnackBarProvider>
        </SnackbarProvider>
        <ScrollToTopButton />
      </ThemeProvider>
    </I18nextProvider>
  );
}

function getTheme(mode: Mode): Theme {
  switch (mode) {
    case 'dark':
      return darkTheme;
    case 'light':
      return lightTheme;
    default:
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? darkTheme
        : lightTheme;
  }
}

function nextMode(mode: Mode): Mode {
  return mode === 'light' ? 'dark' : mode === 'dark' ? 'system' : 'light';
}

export default App;
