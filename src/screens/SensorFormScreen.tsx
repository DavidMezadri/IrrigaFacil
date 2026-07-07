import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Picker } from '@react-native-picker/picker';
import { useApp } from '../context/AppContext';
import { useMQTT } from '../context/MQTTContext';
import { Button } from '../components/Button';
import { theme } from '../styles/theme';
import { Sensor, SensorType } from '../types';
import { generateId, getSensorTypeName } from '../utils/messageFormatter';

type Props = NativeStackScreenProps<any, 'SensorForm'>;

export const SensorFormScreen: React.FC<Props> = ({ navigation, route }) => {
    const { state, dispatch, getSelectedFarm } = useApp();
    const { isConnected, publishGpioCommand } = useMQTT();
    const { sensorId } = route.params || {};
    const isEditing = !!sensorId;
    const selectedFarm = getSelectedFarm();

    const existingSensor = isEditing ? state.sensors.find((s) => s.id === sensorId) : null;

    const [name, setName] = useState(existingSensor?.name || '');
    const [type, setType] = useState<SensorType>(existingSensor?.type || 'humidity');
    const [description, setDescription] = useState(existingSensor?.description || '');
    const [nodeId, setNodeId] = useState(String(existingSensor?.nodeId ?? 1));
    const [gpioPin, setGpioPin] = useState(String(existingSensor?.gpioPin ?? ''));

    const handleTypeChange = (newType: SensorType) => {
        setType(newType);
    };

    const handleSave = async () => {
        if (!isConnected) {
            Alert.alert('Sem conexão', 'Conecte ao broker MQTT antes de criar ou editar um sensor.');
            return;
        }
        if (!selectedFarm) {
            Alert.alert('Erro', 'Nenhuma fazenda selecionada');
            return;
        }

        if (!name.trim()) {
            Alert.alert('Erro', 'Preencha o nome do sensor');
            return;
        }
        if (!isEditing && !gpioPin.trim()) {
            Alert.alert('Erro', 'Informe o pino GPIO para criar o sensor');
            return;
        }

        const sensor: Sensor = {
            id: isEditing ? sensorId : generateId(),
            farmId: selectedFarm.id,
            name: name.trim(),
            type,
            description: description.trim() || undefined,
            nodeId: Number(nodeId) || 1,
            gpioPin: gpioPin.trim() ? Number(gpioPin) : undefined,
            createdAt: existingSensor?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };

        if (isEditing) {
            dispatch({ type: 'UPDATE_SENSOR', payload: sensor });
        } else {
            dispatch({ type: 'ADD_SENSOR', payload: sensor });
        }

        // Publish MQTT GPIO command
        if (isConnected) {
            try {
                const topic = selectedFarm.mqttTopic;
                const farmName = selectedFarm.name;
                if (isEditing) {
                    await publishGpioCommand('update', 'sensor', existingSensor!.name, topic, farmName, {
                        nodeId: sensor.nodeId,
                        gpioPin: sensor.gpioPin,
                        newName: sensor.name !== existingSensor?.name ? sensor.name : undefined,
                    });
                } else {
                    await publishGpioCommand('create', 'sensor', sensor.name, topic, farmName, {
                        nodeId: sensor.nodeId,
                        gpioPin: sensor.gpioPin,
                    });
                }
            } catch (e) {
                console.error('Erro ao publicar sensor:', e);
            }
        }

        navigation.goBack();
    };

    const sensorTypes: SensorType[] = ['humidity', 'temperature', 'wind', 'rain', 'soilMoisture', 'pressure', 'custom'];

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <Text style={styles.title}>{isEditing ? 'Editar Sensor' : 'Novo Sensor'}</Text>

            <Text style={styles.label}>Nome *</Text>
            <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Ex: Sensor de Umidade 1"
                placeholderTextColor={theme.colors.textMuted}
            />

            <Text style={styles.label}>Tipo *</Text>
            <View style={styles.pickerContainer}>
                <Picker
                    selectedValue={type}
                    onValueChange={(value) => handleTypeChange(value as SensorType)}
                    style={styles.picker}
                    dropdownIconColor={theme.colors.text}
                >
                    {sensorTypes.map((t) => (
                        <Picker.Item key={t} label={getSensorTypeName(t)} value={t} />
                    ))}
                </Picker>
            </View>

            <Text style={styles.label}>Nó (Node ID) *</Text>
            <TextInput
                style={styles.input}
                value={nodeId}
                onChangeText={setNodeId}
                placeholder="Ex: 0, 1, 2"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
            />

            <Text style={styles.label}>Pino GPIO *</Text>
            <TextInput
                style={styles.input}
                value={gpioPin}
                onChangeText={setGpioPin}
                placeholder="Ex: 4, 14, 32"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
            />

            <Text style={styles.label}>Descrição</Text>
            <TextInput
                style={styles.input}
                value={description}
                onChangeText={setDescription}
                placeholder="Ex: Sensor instalado no setor norte"
                placeholderTextColor={theme.colors.textMuted}
            />

            {selectedFarm && (
                <Text style={styles.topicInfo}>📡 Tópico MQTT da fazenda: {selectedFarm.mqttTopic}</Text>
            )}

            <View style={styles.buttonContainer}>
                <Button title={isEditing ? 'Salvar' : 'Criar'} onPress={handleSave} />
                <Button title="Cancelar" onPress={() => navigation.goBack()} variant="secondary" style={styles.cancelButton} />
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.background,
    },
    content: {
        padding: theme.spacing.lg,
    },
    title: {
        fontSize: theme.fontSize.xxl,
        fontWeight: theme.fontWeight.bold,
        color: theme.colors.text,
        marginBottom: theme.spacing.lg,
    },
    label: {
        fontSize: theme.fontSize.md,
        fontWeight: theme.fontWeight.medium,
        color: theme.colors.textSecondary,
        marginBottom: theme.spacing.sm,
        marginTop: theme.spacing.md,
    },
    input: {
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        fontSize: theme.fontSize.md,
        color: theme.colors.text,
    },
    pickerContainer: {
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderRadius: theme.borderRadius.md,
        overflow: 'hidden',
    },
    picker: {
        color: theme.colors.text,
    },
    buttonContainer: {
        marginTop: theme.spacing.xl,
    },
    cancelButton: {
        marginTop: theme.spacing.md,
    },
    topicInfo: {
        fontSize: theme.fontSize.sm,
        color: theme.colors.textMuted,
        marginTop: theme.spacing.lg,
        fontFamily: 'monospace',
    },
});
