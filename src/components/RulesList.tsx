import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Switch } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useMQTT } from '../context/MQTTContext';
import { Button } from './Button';
import { theme } from '../styles/theme';
import { SensorRule } from '../types';

interface RulesListProps {
    onEdit: (rule?: SensorRule) => void;
}

const formatInterval = (seconds: number): string =>
    seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`;

export const RulesList: React.FC<RulesListProps> = ({ onEdit }) => {
    const { state } = useApp();
    const { rules, requestRules, saveRule, deleteRule, isConnected } = useMQTT();

    const refresh = () => requestRules().catch((e) => Alert.alert('Erro', `Falha ao pedir as condições: ${e}`));

    useEffect(() => {
        if (isConnected) refresh();
    }, [isConnected, state.selectedFarmId]);

    const requireConnection = (): boolean => {
        if (!isConnected) Alert.alert('Sem conexão', 'Conecte ao broker MQTT antes de alterar uma condição.');
        return isConnected;
    };

    const unitOf = (rule: SensorRule): string => {
        if (rule.field === 'humidity') return ' %';
        const hardware = state.sensors.find((s) => s.name === rule.sensor && s.farmId === state.selectedFarmId)?.hardware;
        if (hardware === 'hcsr04') return ' cm';
        if (hardware === 'dht11' || hardware === 'dht22') return ' °C';
        return '';
    };

    const handleToggle = (rule: SensorRule) => {
        if (!requireConnection()) return;
        saveRule('update', { ...rule, enabled: !rule.enabled }).catch((e) => Alert.alert('Erro', `${e}`));
    };

    const handleDelete = (rule: SensorRule) => {
        if (!requireConnection()) return;
        Alert.alert('Confirmar Exclusão', `Deseja excluir a condição de "${rule.target}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Excluir',
                style: 'destructive',
                onPress: () => deleteRule(rule.ruleId).catch((e) => Alert.alert('Erro', `${e}`)),
            },
        ]);
    };

    const renderItem = ({ item }: { item: SensorRule }) => (
        <View style={styles.card}>
            <View style={styles.cardHeader}>
                <View style={styles.cardTitleRow}>
                    <MaterialCommunityIcons
                        name={item.targetType === 'pump' ? 'pump' : 'faucet'}
                        size={20}
                        color={item.enabled ? theme.colors.primary : theme.colors.textMuted}
                        style={styles.cardIcon}
                    />
                    <Text style={styles.cardTitle}>{item.target}</Text>
                </View>
                <Switch
                    value={item.enabled}
                    onValueChange={() => handleToggle(item)}
                    trackColor={{ false: theme.colors.border, true: theme.colors.primaryDark }}
                    thumbColor={item.enabled ? theme.colors.primary : theme.colors.textMuted}
                />
            </View>

            <View style={styles.cardBody}>
                <Text style={styles.caption}>
                    <MaterialCommunityIcons name="power" size={14} color={theme.colors.error} />
                    {'  '}Desliga quando
                </Text>
                <View style={styles.row}>
                    <MaterialCommunityIcons name="chart-box" size={14} color={theme.colors.secondary} />
                    <Text style={styles.rowText}>
                        {' '}{item.sensor}{item.field === 'humidity' ? ' (umidade)' : ''}
                    </Text>
                </View>
                <View style={styles.row}>
                    <MaterialCommunityIcons
                        name={item.op === 'below' ? 'arrow-down-bold' : 'arrow-up-bold'}
                        size={14}
                        color={theme.colors.warning}
                    />
                    <Text style={styles.rowText}>
                        {' '}{item.op === 'below' ? 'Abaixo de' : 'Acima de'}{' '}
                        <Text style={styles.limit}>{item.value}{unitOf(item)}</Text>
                    </Text>
                </View>
                <View style={styles.row}>
                    <MaterialCommunityIcons name="timer-outline" size={14} color={theme.colors.secondary} />
                    <Text style={styles.rowText}> Lê a cada {formatInterval(item.interval)}</Text>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <TouchableOpacity style={styles.actionButton} onPress={() => onEdit(item)}>
                    <MaterialCommunityIcons name="pencil" size={16} color={theme.colors.secondary} />
                    <Text style={[styles.actionButtonText, { color: theme.colors.secondary }]}> Editar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.actionButton} onPress={() => handleDelete(item)}>
                    <MaterialCommunityIcons name="trash-can-outline" size={16} color={theme.colors.error} />
                    <Text style={[styles.actionButtonText, { color: theme.colors.error }]}> Excluir</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <View style={styles.container}>
            <FlatList
                data={rules}
                keyExtractor={(item) => item.ruleId}
                renderItem={renderItem}
                refreshing={false}
                onRefresh={() => {
                    if (isConnected) refresh();
                }}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <MaterialCommunityIcons name="tune-variant" size={64} color={theme.colors.border} />
                        <Text style={styles.emptyText}>Nenhuma condição cadastrada</Text>
                        <Text style={styles.emptySubText}>Crie uma condição para desligar um equipamento pelo sensor</Text>
                    </View>
                }
                contentContainerStyle={styles.listContent}
            />

            <View style={styles.footer}>
                <Button
                    title="➕ Nova Condição"
                    onPress={() => {
                        if (requireConnection()) onEdit();
                    }}
                />
            </View>
        </View>
    );
};

// Mesmo visual dos cards de Automações (SchedulesScreen)
const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    listContent: {
        padding: theme.spacing.lg,
        paddingBottom: 100,
    },
    card: {
        backgroundColor: theme.colors.backgroundCard,
        borderRadius: theme.borderRadius.lg,
        marginBottom: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        overflow: 'hidden',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    cardIcon: {
        marginRight: theme.spacing.sm,
    },
    cardTitle: {
        fontSize: theme.fontSize.md,
        fontWeight: theme.fontWeight.semibold,
        color: theme.colors.text,
        flex: 1,
    },
    cardBody: {
        padding: theme.spacing.md,
        paddingBottom: theme.spacing.sm,
    },
    caption: {
        fontSize: theme.fontSize.xs,
        color: theme.colors.textMuted,
        marginBottom: theme.spacing.xs,
        fontWeight: theme.fontWeight.medium,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    rowText: {
        fontSize: theme.fontSize.sm,
        color: theme.colors.textSecondary,
    },
    limit: {
        color: theme.colors.text,
        fontWeight: theme.fontWeight.semibold,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        padding: theme.spacing.sm,
        gap: theme.spacing.md,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: theme.spacing.xs,
        paddingHorizontal: theme.spacing.sm,
    },
    actionButtonText: {
        fontSize: theme.fontSize.sm,
        fontWeight: theme.fontWeight.medium,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingTop: theme.spacing.xxl,
        paddingHorizontal: theme.spacing.xl,
    },
    emptyText: {
        fontSize: theme.fontSize.md,
        color: theme.colors.textMuted,
        fontWeight: theme.fontWeight.semibold,
        marginTop: theme.spacing.md,
    },
    emptySubText: {
        fontSize: theme.fontSize.sm,
        color: theme.colors.textMuted,
        textAlign: 'center',
        marginTop: theme.spacing.xs,
    },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: theme.spacing.lg,
        backgroundColor: theme.colors.background,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
    },
});
