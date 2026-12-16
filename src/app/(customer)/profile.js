import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Input, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { formatMobileDisplay } from '../../lib/phone';
export default function CustomerProfileScreen() {
    const { profile, updateProfile, signOut } = useAuth();
    const [fullName, setFullName] = useState(profile?.full_name ?? '');
    const [phone, setPhone] = useState(profile?.phone ?? '');
    const [address, setAddress] = useState(profile?.address ?? '');
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);
    useEffect(() => {
        if (profile) {
            setFullName(profile.full_name);
            setPhone(profile.phone ?? '');
            setAddress(profile.address ?? '');
        }
    }, [profile]);
    const handleSave = async () => {
        setFeedback(null);
        if (fullName.trim().length < 2) {
            setFeedback({ type: 'err', text: 'Full name must be at least 2 characters.' });
            return;
        }
        setSaving(true);
        const { error } = await updateProfile({
            full_name: fullName.trim(),
            phone: phone.trim() || null,
            address: address.trim() || null,
        });
        setSaving(false);
        if (error) {
            setFeedback({ type: 'err', text: error });
        }
        else {
            setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
        }
    };
    return (<Screen>
      <Card style={styles.headerCard}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={30} color={Colors.white}/>
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.name}>{profile?.full_name || 'Customer'}</Text>
          <Text style={styles.email}>{formatMobileDisplay(profile?.phone, profile?.email)}</Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>CUSTOMER</Text>
          </View>
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Account Details</Text>

        {feedback ? (<View style={[
                styles.banner,
                feedback.type === 'ok' ? styles.bannerOk : styles.bannerErr,
            ]}>
            <Text style={[
                styles.bannerText,
                feedback.type === 'ok' ? styles.bannerTextOk : styles.bannerTextErr,
            ]}>
              {feedback.text}
            </Text>
          </View>) : null}

        <Input label="Full Name" value={fullName} onChangeText={setFullName}/>
        <Input label="Phone Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+1 555 123 4567"/>
        <Input label="Address" value={address} onChangeText={setAddress} placeholder="123 Bluebird Ave, Apt 4B"/>

        <Button title="Save Changes" onPress={handleSave} loading={saving} icon="save-outline"/>
      </Card>

      <Button title="Sign Out" variant="outline" icon="log-out-outline" onPress={signOut}/>
    </Screen>);
}
const styles = StyleSheet.create({
    headerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
    },
    avatar: {
        width: 58,
        height: 58,
        borderRadius: 29,
        backgroundColor: Colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerInfo: {
        flex: 1,
        gap: 2,
    },
    name: {
        fontSize: 18,
        fontWeight: '800',
        color: Colors.text,
    },
    email: {
        fontSize: 13,
        color: Colors.textSecondary,
    },
    rolePill: {
        alignSelf: 'flex-start',
        backgroundColor: Colors.primaryLight,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: Radius.pill,
        marginTop: 4,
    },
    roleText: {
        fontSize: 10,
        fontWeight: '800',
        color: Colors.primary,
    },
    card: {
        gap: Spacing.md,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: Colors.text,
    },
    banner: {
        padding: Spacing.md,
        borderRadius: Radius.md,
    },
    bannerOk: {
        backgroundColor: Colors.successBg,
    },
    bannerErr: {
        backgroundColor: Colors.dangerBg,
    },
    bannerText: {
        fontSize: 13,
        fontWeight: '600',
    },
    bannerTextOk: {
        color: Colors.success,
    },
    bannerTextErr: {
        color: Colors.danger,
    },
});
