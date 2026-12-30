import React from 'react';
import { Alert, ViewStyle } from 'react-native';
import { Button } from './Button';
import { useMQTT } from '../context/MQTTContext';

export const RelayStateButton: React.FC<{ style?: ViewStyle }> = ({ style }) => {
    const { requestRelayState, stateStatus, isConnected } = useMQTT();

    const handlePress = async () => {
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

    const title = stateStatus === 'done'
        ? 'Status atualizado'
        : stateStatus === 'error'
            ? 'Sem resposta. Tentar de novo'
            : 'Status dos relés';

    return <Button title={title} onPress={handlePress} loading={stateStatus === 'pending'} style={style} />;
};
