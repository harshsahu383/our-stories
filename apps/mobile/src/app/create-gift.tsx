
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Linking,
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
import RazorpayCheckout from 'react-native-razorpay';

import {
    createGift,
    createRazorpayOrder,
    validateFirstGiftCoupon,
    verifyRazorpayPayment,
    type Gift,
    type FirstGiftCouponQuote,
    type RazorpayPaymentDetails,
} from '@/services/api';

const GIFT_PRICE = 3499;
const FIRST_GIFT_COUPON = 'FIRSTGIFT';
const FIRST_GIFT_DISCOUNT_RUPEES = 1500;
const APP_LINK = process.env.EXPO_PUBLIC_APP_LINK;

function formatRupees(amountInPaise: number) {
    return `₹${(amountInPaise / 100).toLocaleString('en-IN', {
        maximumFractionDigits: 2,
    })}`;
}

export default function CreateGiftScreen() {
    const router = useRouter();

    const [recipientName, setRecipientName] = useState('');
    const [recipientEmail, setRecipientEmail] = useState('');
    const [recipientPhone, setRecipientPhone] = useState('');
    const [personalNote, setPersonalNote] = useState('');
    const [couponCode, setCouponCode] = useState('');
    const [couponQuote, setCouponQuote] =
        useState<FirstGiftCouponQuote | null>(null);

    const [gift, setGift] = useState<Gift | null>(null);
    const [paidGift, setPaidGift] = useState<Gift | null>(null);
    const [reviewStep, setReviewStep] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [paying, setPaying] = useState(false);
    const [validatingCoupon, setValidatingCoupon] = useState(false);

    const handleApplyCoupon = async (requestedCode = couponCode) => {
        if (!gift) {
            Alert.alert('Gift not found', 'Please create your gift again.');
            return;
        }

        const code = requestedCode.trim();

        if (!code) {
            Alert.alert('Enter a coupon code', 'Please enter a coupon code to apply.');
            return;
        }

        try {
            setValidatingCoupon(true);
            setCouponCode(code);
            const quote = await validateFirstGiftCoupon(gift.id, code);
            setCouponCode(quote.code);
            setCouponQuote(quote);
        } catch (error) {
            console.error('Coupon validation error:', error);
            setCouponQuote(null);
            Alert.alert(
                'Coupon not applied',
                error instanceof Error
                    ? error.message
                    : 'This coupon could not be applied. Please try again.'
            );
        } finally {
            setValidatingCoupon(false);
        }
    };

    // STEP 1: Validate details and create the pending gift.
    const handleCreateGift = async () => {
        const name = recipientName.trim();
        const email = recipientEmail.trim().toLowerCase();
        const phone = recipientPhone.trim();

        if (!name || !email) {
            Alert.alert(
                'Missing information',
                'Please enter the recipient name and email.'
            );
            return;
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(email)) {
            Alert.alert('Invalid email', 'Please enter a valid email address.');
            return;
        }

        if (phone && !/^\+?[0-9\s-]{10,15}$/.test(phone)) {
            Alert.alert(
                'Invalid phone number',
                'Please enter a valid phone number.'
            );
            return;
        }

        try {
            setSubmitting(true);

            const result = await createGift({
                recipientName: name,
                recipientEmail: email,
                ...(phone ? { recipientPhone: phone } : {}),
                ...(personalNote.trim()
                    ? { personalNote: personalNote.trim() }
                    : {}),
            });

            setGift(result.gift);
            setReviewStep(true);
        } catch (error) {
            console.error('Create gift error:', error);

            Alert.alert(
                'Unable to create gift',
                error instanceof Error
                    ? error.message
                    : 'Something went wrong. Please try again.'
            );
        } finally {
            setSubmitting(false);
        }
    };

    // STEP 2: Create the Razorpay order and open native checkout.
    const handlePayment = async () => {
        if (!gift) {
            Alert.alert('Gift not found', 'Please create your gift again.');
            return;
        }

        try {
            setPaying(true);

            const orderResponse = await createRazorpayOrder(
                gift.id,
                couponQuote?.code
            );

            const paymentResult = await RazorpayCheckout.open({
                key: orderResponse.keyId,
                amount: orderResponse.order.amount,
                currency: orderResponse.order.currency,
                order_id: orderResponse.order.id,
                name: 'Our Stories',
                description: 'Our Stories Gift Subscription',
                prefill: {
                    email: '',
                    contact: '',
                },
                theme: {
                    color: '#7965F5',
                },
            });

            // STEP 3: Verify the payment with our backend.
            const paymentDetails: RazorpayPaymentDetails = {
                razorpay_payment_id: paymentResult.razorpay_payment_id,
                razorpay_order_id: paymentResult.razorpay_order_id,
                razorpay_signature: paymentResult.razorpay_signature,
            };

            const verification = await verifyRazorpayPayment(
                gift.id,
                paymentDetails
            );

            if (verification.paymentStatus !== 'CAPTURED') {
                throw new Error('Payment could not be verified. Please contact support.');
            }

            setPaidGift(verification.gift);
        } catch (error: unknown) {
            console.error('Razorpay payment error:', error);

            const message =
                error instanceof Error
                    ? error.message
                    : 'Payment could not be completed. Please try again.';

            Alert.alert(
                'Payment not completed',
                `${message}\n\nIf money was deducted, please do not pay again until the payment status has been checked.`
            );
        } finally {
            setPaying(false);
        }
    };
    if (!APP_LINK) {
        Alert.alert(
            'Invitation link unavailable',
            'Please configure EXPO_PUBLIC_APP_LINK in the mobile app environment.'
        );
        return;
    }

    const handleShareWhatsApp = async () => {
        if (!paidGift?.code) {
            Alert.alert(
                'Gift code unavailable',
                'Your payment was successful, but the gift code was not returned. Please contact support.'
            );
            return;
        }

        const name = paidGift.recipientName || 'there';
        const email = paidGift.recipientEmail || recipientEmail;
        const note = paidGift.personalNote || personalNote.trim();
        // const APP_LINK = process.env.EXPO_PUBLIC_APP_LINK;

        const message = `Hello ${name}! ❤️

You have received a special gift from Our Stories!

Someone who loves you has gifted you an opportunity to preserve your life stories, memories, and experiences in your own voice.

🎁 Your Gift Details:
Gift Code: ${paidGift.code}
Registered Email: ${email}

${note ? `💌 A personal message for you:\n"${note}"\n\n` : ''}To get started, visit:
${APP_LINK}

Use your gift code and registered email to activate your gift.

We can't wait for you to start preserving your beautiful stories!

With love,
Team Our Stories`;

        const phone = (paidGift.recipientPhone || recipientPhone)
            .replace(/\D/g, '');

        // Add India's country code when a 10-digit number is entered.
        const whatsappNumber =
            phone.length === 10 ? `91${phone}` : phone;

        const whatsappUrl = whatsappNumber
            ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`
            : `https://wa.me/?text=${encodeURIComponent(message)}`;

        try {
            await Linking.openURL(whatsappUrl);
        } catch (error) {
            Alert.alert(
                'Unable to open WhatsApp',
                'Please make sure WhatsApp is installed or try again.'
            );
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
            >
                <TouchableOpacity
                    onPress={() => {
                        if (paidGift || reviewStep) {
                            router.replace('/purchaser-dashboard');
                        } else {
                            router.back();
                        }
                    }}
                    style={styles.backButton}
                    disabled={submitting || paying}
                >
                    <Text style={styles.backText}>
                        {paidGift || reviewStep ? '‹ Dashboard' : '‹ Back'}
                    </Text>
                </TouchableOpacity>

                <Text style={styles.brand}>OUR STORIES</Text>

                {paidGift ? (
                    <>
                        <View style={styles.successCard}>
                            <Text style={styles.successIcon}>✓</Text>

                            <Text style={styles.successTitle}>
                                Your gift is ready!
                            </Text>

                            <Text style={styles.successDescription}>
                                Your payment was successful. Now share this special gift
                                with {paidGift.recipientName || 'your loved one'}.
                            </Text>

                            <View style={styles.giftCodeBox}>
                                <Text style={styles.label}>YOUR GIFT ACTIVATION CODE</Text>

                                <Text selectable style={styles.giftCode}>
                                    {paidGift.code || 'Unavailable'}
                                </Text>

                                <Text style={styles.note}>
                                    The recipient will need this code and their registered
                                    email address to activate the gift.
                                </Text>
                            </View>

                            <TouchableOpacity
                                style={styles.whatsappButton}
                                onPress={handleShareWhatsApp}
                            >
                                <Text style={styles.submitText}>
                                    Share Invitation on WhatsApp
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.dashboardButton}
                                onPress={() => router.replace('/purchaser-dashboard')}
                            >
                                <Text style={styles.dashboardButtonText}>
                                    Continue to Dashboard
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </>
                ) : !reviewStep ? (
                    <>
                        <Text style={styles.title}>Gift a Story</Text>
                        <Text style={styles.subtitle}>
                            Give someone you love the opportunity to preserve their life
                            stories and memories.
                        </Text>

                        <View style={styles.form}>
                            <Text style={styles.label}>Recipient's full name *</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter full name"
                                placeholderTextColor="#999"
                                value={recipientName}
                                onChangeText={setRecipientName}
                                autoCapitalize="words"
                                editable={!submitting}
                            />

                            <Text style={styles.label}>Recipient's email *</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="example@email.com"
                                placeholderTextColor="#999"
                                value={recipientEmail}
                                onChangeText={setRecipientEmail}
                                keyboardType="email-address"
                                autoCapitalize="none"
                                autoCorrect={false}
                                editable={!submitting}
                            />

                            <Text style={styles.label}>Mobile number (optional)</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="+91 9876543210"
                                placeholderTextColor="#999"
                                value={recipientPhone}
                                onChangeText={setRecipientPhone}
                                keyboardType="phone-pad"
                                editable={!submitting}
                            />

                            <Text style={styles.label}>Personal message (optional)</Text>
                            <TextInput
                                style={[styles.input, styles.textArea]}
                                placeholder="Write a heartfelt message..."
                                placeholderTextColor="#999"
                                value={personalNote}
                                onChangeText={setPersonalNote}
                                multiline
                                textAlignVertical="top"
                                maxLength={500}
                                editable={!submitting}
                            />

                            <Text style={styles.note}>
                                Your recipient will receive instructions to activate their gift.
                            </Text>

                            <TouchableOpacity
                                style={[
                                    styles.submitButton,
                                    submitting && styles.disabledButton,
                                ]}
                                onPress={handleCreateGift}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitText}>Review Gift</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </>
                ) : (
                    <>
                        <Text style={styles.title}>Review Your Gift</Text>
                        <Text style={styles.subtitle}>
                            Please check the recipient details before proceeding to payment.
                        </Text>

                        <View style={styles.form}>
                            <Text style={styles.label}>GIFT RECIPIENT</Text>
                            <Text style={styles.reviewValue}>{gift?.recipientName}</Text>

                            <Text style={styles.label}>EMAIL ADDRESS</Text>
                            <Text style={styles.reviewValue}>{gift?.recipientEmail}</Text>

                            {recipientPhone ? (
                                <>
                                    <Text style={styles.label}>MOBILE NUMBER</Text>
                                    <Text style={styles.reviewValue}>{recipientPhone}</Text>
                                </>
                            ) : null}

                            {personalNote.trim() ? (
                                <>
                                    <Text style={styles.label}>PERSONAL MESSAGE</Text>
                                    <Text style={styles.reviewValue}>
                                        {personalNote.trim()}
                                    </Text>
                                </>
                            ) : null}

                            <Text style={styles.label}>Coupon code</Text>
                            <View style={styles.couponRow}>
                                <TextInput
                                    style={[styles.input, styles.couponInput]}
                                    placeholder="Enter coupon code"
                                    placeholderTextColor="#999"
                                    value={couponCode}
                                    onChangeText={(value) => {
                                        setCouponCode(value);
                                        setCouponQuote(null);
                                    }}
                                    autoCapitalize="characters"
                                    autoCorrect={false}
                                    editable={!paying && !validatingCoupon}
                                />
                                <TouchableOpacity
                                    style={[
                                        styles.applyCouponButton,
                                        (paying || validatingCoupon) && styles.disabledButton,
                                    ]}
                                    onPress={() => handleApplyCoupon()}
                                    disabled={paying || validatingCoupon}
                                >
                                    {validatingCoupon ? (
                                        <ActivityIndicator color="#FFFFFF" />
                                    ) : (
                                        <Text style={styles.applyCouponText}>Apply</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                            {couponQuote ? (
                                <View style={styles.couponApplied}>
                                    <Text style={styles.couponAppliedText}>
                                        {couponQuote.code} applied — save{' '}
                                        {formatRupees(couponQuote.discountAmount)} on your first gift.
                                    </Text>
                                    <TouchableOpacity
                                        onPress={() => {
                                            setCouponQuote(null);
                                            setCouponCode('');
                                        }}
                                        disabled={paying}
                                    >
                                        <Text style={styles.removeCouponText}>Remove</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            {!couponQuote ? (
                                <View style={styles.firstGiftOffer}>
                                    <View style={styles.firstGiftOfferCopy}>
                                        <Text style={styles.firstGiftOfferTitle}>
                                            First gift? Save ₹{FIRST_GIFT_DISCOUNT_RUPEES}
                                        </Text>
                                        <Text style={styles.firstGiftOfferNote}>
                                            Use {FIRST_GIFT_COUPON} on your first purchase
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={[
                                            styles.firstGiftOfferButton,
                                            (paying || validatingCoupon) && styles.disabledButton,
                                        ]}
                                        onPress={() => handleApplyCoupon(FIRST_GIFT_COUPON)}
                                        disabled={paying || validatingCoupon}
                                    >
                                        {validatingCoupon ? (
                                            <ActivityIndicator color="#6D5DFB" />
                                        ) : (
                                            <Text style={styles.firstGiftOfferButtonText}>
                                                Apply
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            <View style={styles.priceSection}>
                                <Text style={styles.priceLabel}>Our Stories Gift</Text>
                                {couponQuote ? (
                                    <>
                                        <Text style={styles.priceBeforeDiscount}>
                                            {formatRupees(couponQuote.subtotalAmount)}
                                        </Text>
                                        <View style={styles.discountRow}>
                                            <Text style={styles.discountLabel}>
                                                {couponQuote.code} discount
                                            </Text>
                                            <Text style={styles.discountAmount}>
                                                -{formatRupees(couponQuote.discountAmount)}
                                            </Text>
                                        </View>
                                        <Text style={styles.price}>
                                            {formatRupees(couponQuote.totalAmount)}
                                        </Text>
                                    </>
                                ) : (
                                    <Text style={styles.price}>
                                        ₹{GIFT_PRICE.toLocaleString('en-IN')}
                                    </Text>
                                )}
                                <Text style={styles.note}>
                                    One-time gift payment
                                </Text>
                            </View>

                            <TouchableOpacity
                                style={[
                                    styles.submitButton,
                                    (paying || validatingCoupon) && styles.disabledButton,
                                ]}
                                onPress={handlePayment}
                                disabled={paying || validatingCoupon}
                            >
                                {paying ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitText}>
                                        Pay {couponQuote
                                            ? formatRupees(couponQuote.totalAmount)
                                            : `₹${GIFT_PRICE.toLocaleString('en-IN')}`}
                                    </Text>
                                )}
                            </TouchableOpacity>

                            <Text style={styles.secureNote}>
                                Secure payment powered by Razorpay.
                            </Text>
                        </View>
                    </>
                )}
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F7F7FB',
    },
    content: {
        padding: 24,
        paddingTop: 55,
        paddingBottom: 40,
    },
    backButton: {
        marginBottom: 28,
    },
    backText: {
        color: '#6D5DFB',
        fontSize: 17,
        fontWeight: '700',
    },
    brand: {
        color: '#6D5DFB',
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 2,
    },
    title: {
        color: '#202033',
        fontSize: 30,
        fontWeight: '800',
        marginTop: 10,
    },
    subtitle: {
        color: '#77778A',
        fontSize: 14,
        lineHeight: 22,
        marginTop: 10,
        marginBottom: 30,
    },
    form: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 20,
    },
    label: {
        color: '#282447',
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 9,
        marginTop: 17,
    },
    input: {
        backgroundColor: '#F7F7FB',
        borderWidth: 1,
        borderColor: '#E8E7F0',
        borderRadius: 11,
        paddingHorizontal: 14,
        paddingVertical: 14,
        fontSize: 15,
        color: '#202033',
    },
    textArea: {
        minHeight: 110,
    },
    note: {
        color: '#88889A',
        fontSize: 12,
        lineHeight: 19,
        marginTop: 17,
    },
    reviewValue: {
        color: '#202033',
        fontSize: 16,
        lineHeight: 23,
    },
    priceSection: {
        borderTopWidth: 1,
        borderTopColor: '#E8E7F0',
        marginTop: 25,
        paddingTop: 20,
    },
    priceLabel: {
        color: '#77778A',
        fontSize: 14,
        fontWeight: '600',
    },
    price: {
        color: '#202033',
        fontSize: 30,
        fontWeight: '800',
        marginTop: 8,
    },
    priceBeforeDiscount: {
        color: '#88889A',
        fontSize: 16,
        marginTop: 8,
        textDecorationLine: 'line-through',
    },
    couponRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    couponInput: {
        flex: 1,
    },
    applyCouponButton: {
        minWidth: 82,
        backgroundColor: '#7965F5',
        borderRadius: 11,
        paddingHorizontal: 16,
        paddingVertical: 15,
        alignItems: 'center',
    },
    applyCouponText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '800',
    },
    firstGiftOffer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F1EEFF',
        borderWidth: 1,
        borderColor: '#E1DCFF',
        borderRadius: 12,
        padding: 12,
        marginTop: 18,
    },
    firstGiftOfferCopy: {
        flex: 1,
        marginRight: 8,
    },
    firstGiftOfferTitle: {
        color: '#282447',
        fontSize: 13,
        fontWeight: '800',
    },
    firstGiftOfferNote: {
        color: '#77778A',
        fontSize: 11,
        marginTop: 4,
    },
    firstGiftOfferButton: {
        minWidth: 64,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: '#7965F5',
        paddingHorizontal: 12,
        paddingVertical: 8,
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    firstGiftOfferButtonText: {
        color: '#6D5DFB',
        fontSize: 13,
        fontWeight: '800',
    },
    couponApplied: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginTop: 10,
    },
    couponAppliedText: {
        flex: 1,
        color: '#20965A',
        fontSize: 12,
        lineHeight: 18,
    },
    removeCouponText: {
        color: '#6D5DFB',
        fontSize: 12,
        fontWeight: '700',
    },
    discountRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 12,
    },
    discountLabel: {
        color: '#20965A',
        fontSize: 14,
        fontWeight: '600',
    },
    discountAmount: {
        color: '#20965A',
        fontSize: 14,
        fontWeight: '700',
    },
    submitButton: {
        backgroundColor: '#7965F5',
        borderRadius: 12,
        paddingVertical: 17,
        alignItems: 'center',
        marginTop: 25,
    },
    disabledButton: {
        opacity: 0.6,
    },
    submitText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '800',
    },
    secureNote: {
        color: '#88889A',
        fontSize: 12,
        textAlign: 'center',
        marginTop: 15,
    },

    successCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        padding: 22,
        marginTop: 30,
        alignItems: 'center',
    },

    successIcon: {
        width: 68,
        height: 68,
        borderRadius: 34,
        backgroundColor: '#E7F8EF',
        color: '#20965A',
        textAlign: 'center',
        textAlignVertical: 'center',
        fontSize: 38,
        fontWeight: '800',
        overflow: 'hidden',
    },

    successTitle: {
        color: '#202033',
        fontSize: 26,
        fontWeight: '800',
        marginTop: 20,
        textAlign: 'center',
    },

    successDescription: {
        color: '#77778A',
        fontSize: 14,
        lineHeight: 22,
        textAlign: 'center',
        marginTop: 12,
    },

    giftCodeBox: {
        width: '100%',
        backgroundColor: '#F7F7FB',
        borderRadius: 14,
        padding: 18,
        marginTop: 25,
    },

    giftCode: {
        color: '#6D5DFB',
        fontSize: 19,
        fontWeight: '800',
        letterSpacing: 1,
        marginTop: 10,
    },

    whatsappButton: {
        width: '100%',
        backgroundColor: '#25D366',
        borderRadius: 12,
        paddingVertical: 17,
        alignItems: 'center',
        marginTop: 25,
    },

    dashboardButton: {
        width: '100%',
        borderWidth: 1,
        borderColor: '#7965F5',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 14,
    },

    dashboardButtonText: {
        color: '#7965F5',
        fontSize: 15,
        fontWeight: '800',
    },
});
