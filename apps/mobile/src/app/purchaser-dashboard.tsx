
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
    clearAuthSession,
    getCurrentUser,
    getPurchaserGifts,
    Gift,
} from '@/services/api';

export default function PurchaserDashboard() {
    const router = useRouter();

    const [email, setEmail] = useState('');
    const [gifts, setGifts] = useState<Gift[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadDashboard = useCallback(async () => {
        try {
            const [userResponse, giftsResponse] = await Promise.all([
                getCurrentUser(),
                getPurchaserGifts(),
            ]);

            setEmail(userResponse.email ?? '');
            setGifts(giftsResponse.gifts ?? []);
        } catch (error) {
            console.error('Purchaser dashboard error:', error);
            Alert.alert(
                'Unable to load dashboard',
                'Please check your connection and try again.'
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        void loadDashboard();
    }, [loadDashboard]);

    const handleRefresh = () => {
        setRefreshing(true);
        void loadDashboard();
    };

    const handleLogout = async () => {
        await clearAuthSession();
        router.replace('/login');
    };

    const getStatus = (status: Gift['status']) => {
        switch (status) {
            case 'PENDING_PAYMENT':
                return { label: 'Payment pending', color: '#B7791F' };
            case 'PAYMENT_FAILED':
                return { label: 'Payment failed', color: '#DC2626' };
            case 'PAID':
                return { label: 'Paid · Awaiting activation', color: '#2563EB' };
            case 'ACTIVATED':
                return { label: 'Activated', color: '#15803D' };
            case 'CANCELLED':
                return { label: 'Cancelled', color: '#6B7280' };
            case 'REFUNDED':
                return { label: 'Refunded', color: '#6B7280' };
            default:
                return { label: status, color: '#6B7280' };
        }
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#6D5DFB" />
                <Text style={styles.loadingText}>Loading your dashboard...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                    />
                }
            >
                <View style={styles.header}>
                    <View>
                        <Text style={styles.brand}>OUR STORIES</Text>
                        <Text style={styles.heading}>Your Dashboard</Text>
                        <Text style={styles.email}>{email}</Text>
                    </View>

                    <TouchableOpacity onPress={handleLogout}>
                        <Text style={styles.logout}>Logout</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.hero}>
                    <Text style={styles.heroTitle}>Give a gift that lasts forever.</Text>
                    <Text style={styles.heroDescription}>
                        Capture the stories, memories and life lessons of someone you love.
                    </Text>

                    <TouchableOpacity
                        style={styles.primaryButton}
                        onPress={() => router.push('/create-gift')}
                    >
                        <Text style={styles.primaryButtonText}>+ Gift a Story</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Your Gifts</Text>
                    <Text style={styles.giftCount}>{gifts.length} total</Text>
                </View>

                {gifts.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>No gifts yet</Text>
                        <Text style={styles.emptyDescription}>
                            Your gifts will appear here once you create them.
                        </Text>
                    </View>
                ) : (
                    gifts.map((gift) => {
                        const status = getStatus(gift.status);

                        return (
                            <View key={gift.id} style={styles.giftCard}>
                                <View style={styles.giftTop}>
                                    <Text style={styles.recipientName}>
                                        {gift.recipientName || 'Recipient'}
                                    </Text>
                                    <View
                                        style={[
                                            styles.statusBadge,
                                            { backgroundColor: `${status.color}18` },
                                        ]}
                                    >
                                        <Text style={[styles.statusText, { color: status.color }]}>
                                            {status.label}
                                        </Text>
                                    </View>
                                </View>

                                <Text style={styles.recipientEmail}>
                                    {gift.recipientEmail || 'No email provided'}
                                </Text>

                                <Text style={styles.date}>
                                    Created: {new Date(gift.createdAt).toLocaleDateString()}
                                </Text>
                            </View>
                        );
                    })
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F7F7FB',
    },
    content: {
        padding: 22,
        paddingTop: 60,
        paddingBottom: 40,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F7F7FB',
    },
    loadingText: {
        marginTop: 12,
        color: '#666',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 28,
    },
    brand: {
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 2,
        color: '#6D5DFB',
    },
    heading: {
        fontSize: 27,
        fontWeight: '800',
        color: '#202033',
        marginTop: 8,
    },
    email: {
        color: '#77778A',
        marginTop: 5,
        fontSize: 13,
    },
    logout: {
        color: '#DC2626',
        fontWeight: '700',
        padding: 8,
    },
    hero: {
        backgroundColor: '#282447',
        borderRadius: 22,
        padding: 23,
        marginBottom: 30,
    },
    heroTitle: {
        color: '#FFFFFF',
        fontSize: 24,
        lineHeight: 32,
        fontWeight: '800',
    },
    heroDescription: {
        color: '#D5D2E8',
        fontSize: 14,
        lineHeight: 22,
        marginTop: 10,
        marginBottom: 22,
    },
    primaryButton: {
        backgroundColor: '#8B7CFF',
        paddingVertical: 15,
        borderRadius: 12,
        alignItems: 'center',
    },
    primaryButtonText: {
        color: '#FFFFFF',
        fontWeight: '800',
        fontSize: 15,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 15,
    },
    sectionTitle: {
        color: '#202033',
        fontSize: 20,
        fontWeight: '800',
    },
    giftCount: {
        color: '#77778A',
        fontSize: 13,
    },
    emptyCard: {
        backgroundColor: '#FFFFFF',
        padding: 25,
        borderRadius: 16,
        alignItems: 'center',
    },
    emptyTitle: {
        color: '#25253A',
        fontSize: 17,
        fontWeight: '700',
    },
    emptyDescription: {
        color: '#858599',
        fontSize: 13,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 20,
    },
    giftCard: {
        backgroundColor: '#FFFFFF',
        padding: 18,
        borderRadius: 16,
        marginBottom: 13,
    },
    giftTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    recipientName: {
        color: '#25253A',
        fontSize: 17,
        fontWeight: '700',
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 20,
    },
    statusText: {
        fontSize: 11,
        fontWeight: '700',
    },
    recipientEmail: {
        color: '#77778A',
        fontSize: 13,
        marginTop: 8,
    },
    date: {
        color: '#9999A8',
        fontSize: 11,
        marginTop: 12,
    },
});
