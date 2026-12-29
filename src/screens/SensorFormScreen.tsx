import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Picker } from '@react-native-picker/picker';
import { useApp } from '../context/AppContext';
import { useMQTT } from '../context/MQTTContext';
import { Button } from '../components/Button';
import { theme } from '../styles/theme';
import { Sensor, SensorType, SensorHardware } from '../types';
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
    const [echoPin, setEchoPin] = useState(String(existingSensor?.echoPin ?? ''));
    const [hardware, setHardware] = useState<SensorHardware>(existingSensor?.hardware || 'analog');
    const [calibrationDry, setCalibrationDry] = useState(String(existingSensor?.calibrationDry ?? ''));
    const [calibrationWet, setCalibrationWet] = useState(String(existingSensor?.calibrationWet ?? ''));
    const [distanceMaxLevel, setDistanceMaxLevel] = useState(String(existingSensor?.distanceMaxLevel ?? ''));
    const [distanceMinLevel, setDistanceMinLevel] = useState(String(existingSensor?.distanceMinLevel ?? ''));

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
            Alert.alert('Erro', hardware === 'hcsr04' ? 'Informe o pino TRIGGER para criar o sensor' : 'Informe o pino GPIO para criar o sensor');
            return;
        }
        if (!isEditing && hardware === 'hcsr04' && !echoPin.trim()) {
            Alert.alert('Erro', 'Informe o pino ECHO do HC-SR04');
            return;
        }

        const topic = selectedFarm.mqttTopic;
        const farmName = selectedFarm.name;
        const parsedNodeId = nodeId.trim() !== '' ? Number(nodeId) : 1;
        const parsedGpioPin = gpioPin.trim() ? Number(gpioPin) : undefined;
        const parsedEchoPin = echoPin.trim() ? Number(echoPin) : undefined;
        const parsedCalibrationDry = calibrationDry.trim() ? Number(calibrationDry) : undefined;
        const parsedCalibrationWet = calibrationWet.trim() ? Number(calibrationWet) : undefined;
        const parsedDistanceMaxLevel = distanceMaxLevel.trim() ? Number(distanceMaxLevel) : undefined;
        const parsedDistanceMinLevel = distanceMinLevel.trim() ? Number(distanceMinLevel) : undefined;

        if (isEditing) {
            const sensor: Sensor = {
                ...existingSensor!,
                name: name.trim(),
                type,
                description: description.trim() || undefined,
                nodeId: parsedNodeId,
                gpioPin: parsedGpioPin,
                echoPin: parsedEchoPin,
                hardware,
                calibrationDry: parsedCalibrationDry,
                calibrationWet: parsedCalibrationWet,
                distanceMaxLevel: hardware === 'hcsr04' ? parsedDistanceMaxLevel : undefined,
                distanceMinLevel: hardware === 'hcsr04' ? parsedDistanceMinLevel : undefined,
                updatedAt: new Date().toISOString(),
            };

            dispatch({ type: 'UPDATE_SENSOR', payload: sensor });

            if (isConnected) {
                try {
                    await publishGpioCommand('update', 'sensor', existingSensor!.name, topic, farmName, {
                        nodeId: sensor.nodeId,
                        gpioPin: sensor.gpioPin,
                        echoPin: sensor.echoPin,
                        newName: sensor.name !== existingSensor?.name ? sensor.name : undefined,
                        sensorType: hardware,
                    });
                } catch (e) {
                    console.error('Erro ao publicar sensor:', e);
                }
            }

            navigation.goBack();
            return;
        }

        // Criação: DHT-11/DHT-22 são um único dispositivo físico que mede temperatura E umidade,
        // representado por UM sensor só (leitura traz os dois valores juntos).
        const isDHT = hardware === 'dht11' || hardware === 'dht22';
        const sensor: Sensor = {
            id: generateId(),
            farmId: selectedFarm.id,
            name: name.trim(),
            type: isDHT ? 'temperature' : hardware === 'hcsr04' ? 'distance' : hardware === 'hw103' ? 'soilMoisture' : type,
            description: description.trim() || undefined,
            nodeId: parsedNodeId,
            gpioPin: parsedGpioPin,
            echoPin: hardware === 'hcsr04' ? parsedEchoPin : undefined,
            hardware,
            calibrationDry: hardware === 'hw103' ? parsedCalibrationDry : undefined,
            calibrationWet: hardware === 'hw103' ? parsedCalibrationWet : undefined,
            distanceMaxLevel: hardware === 'hcsr04' ? parsedDistanceMaxLevel : undefined,
            distanceMinLevel: hardware === 'hcsr04' ? parsedDistanceMinLevel : undefined,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };

        dispatch({ type: 'ADD_SENSOR', payload: sensor });

        if (isConnected) {
            try {
                await publishGpioCommand('create', 'sensor', sensor.name, topic, farmName, {
                    nodeId: sensor.nodeId,
                    gpioPin: sensor.gpioPin,
                    echoPin: sensor.echoPin,
                    sensorType: hardware,
                });
            } catch (e) {
                console.error('Erro ao publicar sensor:', e);
            }
        }

        navigation.goBack();
    };

    const sensorTypes: SensorType[] = ['humidity', 'temperature', 'wind', 'rain', 'soilMoisture', 'pressure', 'custom'];

    const hardwareLabels: Record<SensorHardware, string> = {
        analog: 'Analógico (genérico)',
        dht11: 'DHT-11 (temperatura + umidade)',
        dht22: 'DHT-22 (temperatura + umidade)',
        hcsr04: 'HC-SR04 (distância ultrassônico)',
        hw103: 'HW-103 (higrômetro de solo)',
    };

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

            {isEditing ? (
                <>
                    <Text style={styles.label}>Hardware</Text>
                    <Text style={styles.topicInfo}>{hardwareLabels[hardware]} (não pode ser alterado — exclua e recrie para trocar)</Text>
                </>
            ) : (
                <>
                    <Text style={styles.label}>Hardware *</Text>
                    <View style={styles.pickerContainer}>
                        <Picker
                            selectedValue={hardware}
                            onValueChange={(value) => setHardware(value as SensorHardware)}
                            style={styles.picker}
                            dropdownIconColor={theme.colors.text}
                        >
                            <Picker.Item label={hardwareLabels.analog} value="analog" />
                            <Picker.Item label={hardwareLabels.dht11} value="dht11" />
                            <Picker.Item label={hardwareLabels.dht22} value="dht22" />
                            <Picker.Item label={hardwareLabels.hcsr04} value="hcsr04" />
                            <Picker.Item label={hardwareLabels.hw103} value="hw103" />
                        </Picker>
                    </View>
                </>
            )}

            {hardware === 'dht11' || hardware === 'dht22' ? (
                <Text style={styles.topicInfo}>
                    ℹ️ Este sensor lê temperatura e umidade juntos a cada leitura.
                </Text>
            ) : hardware === 'hcsr04' ? (
                <Text style={styles.topicInfo}>
                    ℹ️ Tipo definido automaticamente como "Distância".
                </Text>
            ) : hardware === 'hw103' ? (
                <Text style={styles.topicInfo}>
                    ℹ️ Tipo definido automaticamente como "Umidade do Solo".
                </Text>
            ) : (
                <>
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
                </>
            )}

            <Text style={styles.label}>Nó (Node ID) *</Text>
            <TextInput
                style={[styles.input, isEditing && styles.disabledInput]}
                value={nodeId}
                onChangeText={!isEditing ? setNodeId : undefined}
                placeholder="Ex: 0, 1, 2"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
                editable={!isEditing}
            />

            <Text style={styles.label}>{hardware === 'hcsr04' ? 'Pino TRIGGER *' : 'Pino GPIO *'}</Text>
            <TextInput
                style={styles.input}
                value={gpioPin}
                onChangeText={setGpioPin}
                placeholder="Ex: 4, 14, 32"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="numeric"
            />

            {hardware === 'hcsr04' && (
                <>
                    <Text style={styles.label}>Pino ECHO *</Text>
                    <TextInput
                        style={styles.input}
                        value={echoPin}
                        onChangeText={setEchoPin}
                        placeholder="Ex: 5, 15, 33"
                        placeholderTextColor={theme.colors.textMuted}
                        keyboardType="numeric"
                    />

                    <Text style={styles.label}>Distância — Nível Máximo (cm)</Text>
                    <TextInput
                        style={styles.input}
                        value={distanceMaxLevel}
                        onChangeText={setDistanceMaxLevel}
                        placeholder="Ex: 10 (poço cheio)"
                        placeholderTextColor={theme.colors.textMuted}
                        keyboardType="decimal-pad"
                    />

                    <Text style={styles.label}>Distância — Nível Mínimo (cm)</Text>
                    <TextInput
                        style={styles.input}
                        value={distanceMinLevel}
                        onChangeText={setDistanceMinLevel}
                        placeholder="Ex: 200 (poço vazio)"
                        placeholderTextColor={theme.colors.textMuted}
                        keyboardType="decimal-pad"
                    />

                    <Text style={styles.topicInfo}>ℹ️ Com esses valores, o app mostrará a porcentagem do poço automaticamente.</Text>
                </>
            )}

            {hardware === 'hw103' && (
                <>
                    <Text style={styles.label}>Calibração — valor seco (ADC = 0%)</Text>
                    <TextInput
                        style={styles.input}
                        value={calibrationDry}
                        onChangeText={setCalibrationDry}
                        placeholder="Ex: 4095 (sonda ao ar)"
                        placeholderTextColor={theme.colors.textMuted}
                        keyboardType="numeric"
                    />
                    <Text style={styles.label}>Calibração — valor molhado (ADC = 100%)</Text>
                    <TextInput
                        style={styles.input}
                        value={calibrationWet}
                        onChangeText={setCalibrationWet}
                        placeholder="Ex: 1865 (sonda na água)"
                        placeholderTextColor={theme.colors.textMuted}
                        keyboardType="numeric"
                    />
                    <Text style={styles.topicInfo}>ℹ️ Sem calibração, a leitura aparece crua (0-4095), não em %.</Text>
                </>
            )}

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
    disabledInput: {
        backgroundColor: theme.colors.textMuted,
        opacity: 0.5,
        color: theme.colors.textSecondary,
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
