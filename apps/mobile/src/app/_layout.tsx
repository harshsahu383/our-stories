
import React, { useEffect, useRef, useState } from 'react';

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
} from 'expo-router';

import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';

import {
  restoreAuthSession,
  getCurrentUser,
  clearAuthSession,
} from '@/services/api';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const router = useRouter();
  const segments = useSegments();

  const [authReady, setAuthReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const routeCheckInProgress = useRef(false);

  // Validate the saved session once when the app starts.
  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      try {
        const hasToken = await restoreAuthSession();

        if (hasToken) {
          await getCurrentUser();

          if (mounted) {
            setAuthenticated(true);
          }
        } else {
          if (mounted) {
            setAuthenticated(false);
          }
        }
      } catch (error) {
        console.error('Authentication initialization failed:', error);

        await clearAuthSession();

        if (mounted) {
          setAuthenticated(false);
        }
      } finally {
        if (mounted) {
          setAuthReady(true);
          await SplashScreen.hideAsync();
        }
      }
    }

    void initializeAuth();

    return () => {
      mounted = false;
    };
  }, []);

  // Protect private routes without redirecting users
  // away from Signup, Login, or Email Verification.
  // Protect private routes and validate sessions after login.
  useEffect(() => {
    if (!authReady) return;

    const firstSegment = segments[0];

    const isPublicRoute =
      firstSegment === 'login' ||
      firstSegment === 'signup' ||
      firstSegment === 'verify-email' ||
      firstSegment === 'activate-gift' ||
      firstSegment === undefined;

    if (isPublicRoute || authenticated || routeCheckInProgress.current) {
      return;
    }

    let mounted = true;

    async function validateRouteSession() {
      routeCheckInProgress.current = true;

      try {
        const hasToken = await restoreAuthSession();

        if (!hasToken) {
          throw new Error('No authentication token found.');
        }

        await getCurrentUser();

        if (mounted) {
          setAuthenticated(true);
        }
      } catch (error) {
        console.error('Private route authentication failed:', error);

        await clearAuthSession();

        if (mounted) {
          setAuthenticated(false);
          router.replace('/');
        }
      } finally {
        routeCheckInProgress.current = false;
      }
    }

    void validateRouteSession();

    return () => {
      mounted = false;
    };
  }, [authReady, authenticated, segments, router]);

  if (!authReady) {
    return null;
  }

  return (
    <ThemeProvider
      value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}
    >
      <AnimatedSplashOverlay />

      <Stack
        screenOptions={{
          headerShown: false,
        }}
      />
    </ThemeProvider>
  );
}
