import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Input, Screen } from '../../components/ui';
import { Colors, Radius, Spacing } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { formatMobileDisplay } from '../../lib/phone';
export default function AdminAccountScreen() {
    const { profile, changePassword, signOut } = useAuth();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const handleChangePassword = async () => {
        setFeedback(null);
        if (!currentPassword) {
            setFeedback({ type: 'err', text: 'Please enter your current password.' });
            return;
        }
        if (newPassword.length < 6) {
            setFeedback({ type: 'err', text: 'New password must be at least 6 characters.' });
            return;
        }
        if (newPassword === currentPassword) {
            setFeedback({
                type: 'err',
                text: 'New password must be different from your current password.',
            });
            return;
        }
        if (newPassword !== confirmPassword) {
            setFeedback({ type: 'err', text: 'New passwords do not match.' });
            return;
        }
        setSaving(true);
        const { error } = await changePassword(currentPassword, newPassword);
        setSaving(false);
        if (error) {
            setFeedback({ type: 'err', text: error });
        }
        else {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setFeedback({ type: 'ok', text: 'Admin password updated successfully.' });
        }
    };
    return (<Screen>
      <Card style={styles.headerCard}>
        <View style={styles.avatar}>
          <Ionicons name="shield-checkmark" size={28} color={Colors.white}/>
        </View>
        <View style={styles.headerInfo}>
          <Text style={styles.name}>{profile?.full_name || 'Admin'}</Text>
          <Text style={styles.email}>{formatMobileDisplay(profile?.phone, profile?.email)}</Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>ADMIN</Text>
          </View>
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>Change Admin Password</Text>
        <Text style={styles.subtitle}>
          Verify your current password before setting a new password.
        </Text>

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

        <Input label="Current Password" placeholder="Enter current password" secureTextEntry value={currentPassword} onChangeText={setCurrentPassword}/>
        <Input label="New Password" placeholder="At least 6 characters" secureTextEntry value={newPassword} onChangeText={setNewPassword}/>
        <Input label="Confirm New Password" placeholder="Re-enter new password" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword}/>

        <Button title="Update Password" onPress={handleChangePassword} loading={saving} icon="key-outline"/>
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
    subtitle: {
        fontSize: 13,
        color: Colors.textSecondary,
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
