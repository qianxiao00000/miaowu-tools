import React from 'react';
import { Box, Button, Card, CardContent, Typography } from '@mui/material';

interface State {
  hasError: boolean;
  message: string;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || '页面渲染出现意外错误' };
  }

  componentDidCatch(error: Error) {
    console.error('Miaowu ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box
          display="flex"
          alignItems="center"
          justifyContent="center"
          minHeight="70vh"
          p={3}
        >
          <Card sx={{ maxWidth: 460, width: '100%' }}>
            <CardContent sx={{ p: 3.5, textAlign: 'center' }}>
              <Box
                component="img"
                src="/cat-avatar.png"
                alt="喵呜"
                sx={{ width: 56, height: 56, borderRadius: '16px', mb: 1.5 }}
              />
              <Typography fontSize={18} fontWeight={800} mb={1}>
                哎呀，刚才走神了一下
              </Typography>
              <Typography fontSize={13.5} color="text.secondary" mb={2.5}>
                {this.state.message}
              </Typography>
              <Button
                variant="contained"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  window.location.href = '/';
                }}
              >
                返回首页
              </Button>
            </CardContent>
          </Card>
        </Box>
      );
    }
    return this.props.children;
  }
}
