import { createTheme, ThemeOptions } from '@mui/material';

const FONT_STACK =
  "'Microsoft YaHei UI', 'Microsoft YaHei', 'PingFang SC', 'Hiragino Sans GB', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif";

const sharedThemeOptions: ThemeOptions = {
  shape: {
    borderRadius: 12
  },
  typography: {
    fontFamily: FONT_STACK,
    button: {
      textTransform: 'none',
      fontWeight: 600
    }
  },
  zIndex: { snackbar: 100000 }
};

export const lightTheme = createTheme({
  ...sharedThemeOptions,
  palette: {
    mode: 'light',
    primary: {
      main: '#3F7F28',
      light: '#6FB952',
      dark: '#2F641C',
      contrastText: '#FFFFFF'
    },
    secondary: {
      main: '#DE5D88',
      light: '#F48FB1',
      dark: '#B8436A',
      contrastText: '#FFFFFF'
    },
    background: {
      default: '#FAF8F2',
      paper: '#FFFFFF',
      hover: '#F4F8EF',
      lightSecondary: '#EEF6E6',
      darkSecondary: '#559E3B'
    },
    text: {
      primary: '#242220',
      secondary: '#6B665F'
    },
    divider: 'rgba(36, 34, 32, 0.09)'
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          border: '1px solid rgba(36, 34, 32, 0.1)',
          boxShadow: 'none',
          backgroundImage: 'none',
          transition: 'border-color 0.16s ease, background-color 0.16s ease'
        }
      }
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none'
        },
        rounded: {
          borderRadius: 12
        }
      }
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: '#FFFFFF',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(36, 34, 32, 0.14)'
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#3F7F28'
          }
        }
      }
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8
        }
      }
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          borderRadius: '12px !important',
          border: '1px solid rgba(36, 34, 32, 0.1)',
          boxShadow: 'none',
          '&:before': { display: 'none' }
        }
      }
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10
        }
      }
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          boxShadow: 'none',
          '&:hover': {
            boxShadow: 'none'
          }
        },
        contained: {
          color: '#FFFFFF',
          backgroundColor: '#3F7F28',
          '&:hover': {
            backgroundColor: '#31661E'
          }
        }
      }
    }
  }
});

export const darkTheme = createTheme({
  ...sharedThemeOptions,
  palette: {
    mode: 'dark',
    primary: {
      main: '#84CE65',
      light: '#A8E08F',
      dark: '#5B9F3F',
      contrastText: '#141A13'
    },
    secondary: {
      main: '#F08CAE',
      light: '#F7B3C9',
      dark: '#CF6287',
      contrastText: '#1B1316'
    },
    background: {
      default: '#151915',
      paper: '#1D231D',
      hover: '#242C24',
      lightSecondary: '#222A21',
      darkSecondary: '#5B9F3F'
    },
    text: {
      primary: '#F2F1EC',
      secondary: '#9CA49A'
    },
    divider: 'rgba(242, 241, 236, 0.1)'
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          border: '1px solid rgba(242, 241, 236, 0.11)',
          boxShadow: 'none',
          backgroundImage: 'none',
          transition: 'border-color 0.16s ease, background-color 0.16s ease'
        }
      }
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none'
        },
        rounded: {
          borderRadius: 12
        }
      }
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'rgba(242, 241, 236, 0.16)'
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#84CE65'
          }
        }
      }
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8
        }
      }
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          borderRadius: '12px !important',
          border: '1px solid rgba(242, 241, 236, 0.11)',
          boxShadow: 'none',
          '&:before': { display: 'none' }
        }
      }
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10
        }
      }
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          boxShadow: 'none',
          '&:hover': {
            boxShadow: 'none'
          }
        },
        contained: {
          color: '#141A13',
          backgroundColor: '#84CE65',
          '&:hover': {
            backgroundColor: '#96DC79'
          }
        }
      }
    }
  }
});
