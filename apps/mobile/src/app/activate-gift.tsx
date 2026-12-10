
import React, { useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useRouter } from 'expo-router';

import {
  requestGiftActivation,
  verifyGiftActivation,
} from '@/services/api';

type ActivationStep = 'details' | 'verify';

export default function ActivateGiftScreen() {
  const router = useRouter();

  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');

  const [step, setStep] = useState<ActivationStep>('details');
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const cleanEmail = email.trim().toLowerCase();

  // STEP 1: Validate gift and request OTP.
  const handleRequestOTP = async () => {
    if (!code.trim() || !cleanEmail) {
      Alert.alert(
        'Missing details',
        'Please enter your gift activation code and email address.'
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Alert.alert('Invalid email', 'Please enter a valid email address.');
      return;
    }

    try {
      setSubmitting(true);

      const result = await requestGiftActivation({
        code: code.trim(),
        email: cleanEmail,
      });

      setPasswordRequired(result.passwordRequired);
      setStep('verify');

      Alert.alert(
        'OTP sent',
        `A verification code has been sent to ${result.email}.`
      );
    } catch (error) {
      Alert.alert(
        'Unable to activate gift',
        error instanceof Error
          ? error.message
          : 'Please check your gift code and email address.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // STEP 2: Verify OTP and activate gift.
  const handleVerifyOTP = async () => {
    if (!otp.trim() || otp.trim().length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit OTP.');
      return;
    }

    if (passwordRequired && password.length < 8) {
      Alert.alert(
        'Password required',
        'Please create a password containing at least 8 characters.'
      );
      return;
    }

    try {
      setSubmitting(true);

      await verifyGiftActivation({
        code: code.trim(),
        email: cleanEmail,
        otp: otp.trim(),
        ...(passwordRequired ? { password } : {}),
      });

      Alert.alert(
        'Gift activated!',
        'Your gift has been successfully activated. Welcome to Our Stories!',
        [
          {
            text: 'Continue',
            onPress: () => router.replace('/dashboard'),
          },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Verification failed',
        error instanceof Error
          ? error.message
          : 'Unable to verify your OTP. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            if (step === 'verify') {
              setStep('details');
              setOtp('');
              setPassword('');
            } else {
              router.back();
            }
          }}
          disabled={submitting}
        >
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <Text style={styles.brand}>our stories</Text>

          <View style={styles.iconCircle}>
            <Text style={styles.giftIcon}>🎁</Text>
          </View>

          <Text style={styles.title}>
            {step === 'details'
              ? 'A gift of memories.'
              : 'Almost there.'}
          </Text>

          <Text style={styles.subtitle}>
            {step === 'details'
              ? 'Someone special has gifted you a lifetime of memories. Enter your gift details to get started.'
              : `Verify your email to activate your gift. We've sent a 6-digit OTP to ${cleanEmail}.`}
          </Text>
        </View>

        <View style={styles.card}>
          {step === 'details' ? (
            <>
              <Text style={styles.cardTitle}>Activate your gift</Text>

              <Text style={styles.label}>GIFT ACTIVATION CODE</Text>

              <TextInput
                style={styles.input}
                placeholder="Enter your gift code"
                placeholderTextColor="#999999"
                value={code}
                onChangeText={setCode}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!submitting}
              />

              <Text style={styles.label}>REGISTERED EMAIL ADDRESS</Text>

              <TextInput
                style={styles.input}
                placeholder="Enter your email address"
                placeholderTextColor="#999999"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!submitting}
              />

              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  submitting && styles.disabledButton,
                ]}
                onPress={handleRequestOTP}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Verify Gift Details
                  </Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={styles.cardTitle}>Email verification</Text>

              <Text style={styles.label}>6-DIGIT VERIFICATION CODE</Text>

              <TextInput
                style={[styles.input, styles.otpInput]}
                placeholder="000000"
                placeholderTextColor="#999999"
                value={otp}
                onChangeText={(value) =>
                  setOtp(value.replace(/\D/g, '').slice(0, 6))
                }
                keyboardType="number-pad"
                maxLength={6}
                editable={!submitting}
              />

              {passwordRequired && (
                <>
                  <Text style={styles.label}>CREATE YOUR PASSWORD</Text>

                  <TextInput
                    style={styles.input}
                    placeholder="Minimum 8 characters"
                    placeholderTextColor="#999999"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                    editable={!submitting}
                  />

                  <Text style={styles.helperText}>
                    This password will be used to log in to your new account.
                  </Text>
                </>
              )}

              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  submitting && styles.disabledButton,
                ]}
                onPress={handleVerifyOTP}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Activate My Gift
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => {
                  setStep('details');
                  setOtp('');
                  setPassword('');
                }}
                disabled={submitting}
              >
                <Text style={styles.secondaryButtonText}>
                  Change gift details
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <Text style={styles.footer}>
          A lifetime of memories. A legacy of love.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8F3',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 55,
    paddingBottom: 35,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 10,
  },
  backText: {
    color: '#52694F',
    fontSize: 15,
    fontWeight: '700',
  },
  header: {
    alignItems: 'center',
    marginTop: 25,
    marginBottom: 30,
  },
  brand: {
    color: '#52694F',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  iconCircle: {
    width: 85,
    height: 85,
    borderRadius: 43,
    backgroundColor: '#E3EBDD',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    marginBottom: 20,
  },
  giftIcon: {
    fontSize: 39,
  },
  title: {
    color: '#263728',
    fontSize: 29,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: '#788276',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 330,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E5E9DF',
  },
  cardTitle: {
    color: '#263728',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 25,
  },
  label: {
    color: '#52694F',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 9,
    marginTop: 14,
  },
  input: {
    width: '100%',
    minHeight: 54,
    borderWidth: 1,
    borderColor: '#E2E7DE',
    borderRadius: 13,
    paddingHorizontal: 15,
    color: '#263728',
    backgroundColor: '#FCFDFB',
    fontSize: 14,
  },
  otpInput: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 10,
    textAlign: 'center',
  },
  helperText: {
    color: '#888888',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
  },
  primaryButton: {
    minHeight: 56,
    borderRadius: 14,
    backgroundColor: '#52694F',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  disabledButton: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  secondaryButtonText: {
    color: '#52694F',
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    color: '#92998F',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 35,
  },
});
