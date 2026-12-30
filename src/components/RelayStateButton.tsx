import React from 'react';
import { ActivityIndicator, Alert, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from './Button';
import { useMQTT } from '../context/MQTTContext';
import { theme } from '../styles/theme';

const useRelayStateRequest = () => {
    const { requestRelayState, stateStatus, isConnected } = useMQTT();

    const request = async () => {
        if (!isConnected) {
            Alert.alert('Sem conexão', 'Conecte-se ao broker MQTT antes de consultar.');
            return;
        }
        try {
            await requestRelayState();
        } catch (e) {
            Alert.alert('Erro', `Falha ao pedir o status: ${e}`);
        }
    };

    return { request, stateStatus };
};

export const RelayStateButton: React.FC<{ style?: ViewStyle }> = ({ style }) => {
    const { request, stateStatus } = useRelayStateRequest();

    const title = stateStatus === 'done'
        ? 'Status atualizado'
        : stateStatus === 'error'
            ? 'Sem resposta. Tentar de novo'
            : 'Status dos relés';

    return <Button title={title} onPress={request} loading={stateStatus === 'pending'} style={style} />;
};

/** Versão só com ícone, para o topo das telas de bombas e setores */
export const RelayStateIconButton: React.FC = () => {
    const { request, stateStatus } = useRelayStateRequest();

    return (
        <TouchableOpacity
            style={styles.iconButton}
            onPress={request}
            disabled={stateStatus === 'pending'}
            accessibilityLabel="Ler o status dos relés"
        >
            {stateStatus === 'pending' ? (
                <ActivityIndicator color={theme.colors.primary} />
            ) : (
                <MaterialCommunityIcons
                    name={stateStatus === 'done' ? 'check-circle-outline' : stateStatus === 'error' ? 'alert-circle-outline' : 'list-status'}
                    size={28}
                    color={stateStatus === 'done' ? theme.colors.success : stateStatus === 'error' ? theme.colors.error : theme.colors.text}
                />
            )}
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    iconButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.backgroundLight,
    },
});
