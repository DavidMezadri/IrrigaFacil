import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { useApp } from '../context/AppContext';
import { useMQTT } from '../context/MQTTContext';
import { Button } from './Button';
import { Card } from './Card';
import { theme } from '../styles/theme';
import { SensorRule } from '../types';

interface RulesListProps {
    onEdit: (rule?: SensorRule) => void;
}

export const describeRule = (rule: SensorRule): string =>
    `Desliga ${rule.target} quando ${rule.sensor}${rule.field === 'humidity' ? ' (umidade)' : ''} ` +
    `ficar ${rule.op === 'below' ? 'abaixo' : 'acima'} de ${rule.value}. Lê a cada ${rule.interval} s.`;

export const RulesList: React.FC<RulesListProps> = ({ onEdit }) => {
    const { state } = useApp();
    const { rules, requestRules, deleteRule, isConnected } = useMQTT();

    const refresh = () => requestRules().catch((e) => Alert.alert('Erro', `Falha ao pedir as condições: ${e}`));

    useEffect(() => {
        if (isConnected) refresh();
    }, [isConnected, state.selectedFarmId]);

    const handleDelete = (rule: SensorRule) => {
        Alert.alert('Excluir condição', describeRule(rule), [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Excluir',
                style: 'destructive',
                onPress: () => deleteRule(rule.ruleId).catch((e) => Alert.alert('Erro', `${e}`)),
            },
        ]);
    };

    return (
        <View style={styles.container}>
            <FlatList
                data={rules}
                keyExtractor={(item) => item.ruleId}
                contentContainerStyle={styles.list}
                renderItem={({ item }) => (
                    <Card style={styles.card}>
                        <Text style={styles.text}>{describeRule(item)}</Text>
                        {!item.enabled && <Text style={styles.muted}>Desativada</Text>}
                        <View style={styles.actions}>
                            <TouchableOpacity onPress={() => onEdit(item)}>
                                <Text style={styles.edit}>Editar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDelete(item)}>
                                <Text style={styles.delete}>Excluir</Text>
                            </TouchableOpacity>
                        </View>
                    </Card>
                )}
                ListEmptyComponent={<Text style={styles.muted}>Nenhuma condição recebida do mestre.</Text>}
            />
            <View style={styles.footer}>
                <Button title="Atualizar" variant="secondary" onPress={refresh} disabled={!isConnected} style={styles.button} />
                <Button title="➕ Nova Condição" onPress={() => onEdit()} disabled={!isConnected} />
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    list: { padding: theme.spacing.lg },
    card: { marginBottom: theme.spacing.md },
    text: { fontSize: theme.fontSize.md, color: theme.colors.text },
    muted: { fontSize: theme.fontSize.sm, color: theme.colors.textMuted, marginTop: theme.spacing.xs },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.spacing.lg, marginTop: theme.spacing.md },
    edit: { fontSize: theme.fontSize.sm, color: theme.colors.secondary },
    delete: { fontSize: theme.fontSize.sm, color: theme.colors.error },
    footer: { padding: theme.spacing.lg, borderTopWidth: 1, borderTopColor: theme.colors.border },
    button: { marginBottom: theme.spacing.sm },
});
