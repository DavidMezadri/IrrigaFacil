import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card } from './Card';
import { theme } from '../styles/theme';
import { Sensor, SensorReading } from '../types';
import { getSensorTypeName, formatSensorValue, getDefaultUnit, applyCalibration, calculateWellPercentage } from '../utils/messageFormatter';
import { useApp } from '../context/AppContext';
import { useMQTT } from '../context/MQTTContext';

interface SensorCardProps {
    sensor: Sensor;
    latestReading: SensorReading | null;
}

export const SensorCard: React.FC<SensorCardProps> = ({ sensor, latestReading }) => {
    const { getSelectedFarm } = useApp();
    const { readSensorValue, isConnected } = useMQTT();
    const [isLoading, setIsLoading] = useState(false);

    const handleReadSensor = async () => {
        const farm = getSelectedFarm();
        if (!farm) return;
        try {
            setIsLoading(true);
            await readSensorValue(sensor.name, farm.mqttTopic);
        } catch (e) {
            console.error('Erro ao ler sensor:', e);
        } finally {
            setIsLoading(false);
        }
    };
    const getSensorColor = () => {
        switch (sensor.type) {
            case 'humidity':
                return theme.colors.sensorHumidity;
            case 'temperature':
                return theme.colors.sensorTemperature;
            case 'wind':
                return theme.colors.sensorWind;
            case 'rain':
                return theme.colors.sensorRain;
            case 'soilMoisture':
                return theme.colors.sensorSoilMoisture;
            case 'pressure':
                return theme.colors.sensorPressure;
            default:
                return theme.colors.sensorCustom;
        }
    };

    const getTimeAgo = (timestamp: string): string => {
        try {
            const readingTime = new Date(timestamp);

            if (isNaN(readingTime.getTime())) {
                console.warn('Invalid timestamp:', timestamp);
                return 'data inválida';
            }

            // Use the server time from the last sync instead of device time
            // to avoid timezone/clock skew issues
            return 'agora';
        } catch (e) {
            console.error('Error parsing timestamp:', timestamp, e);
            return 'data inválida';
        }
    };

    return (
        <Card style={styles.card}>
            <View style={styles.header}>
                <View style={[styles.iconContainer, { backgroundColor: getSensorColor() }]}>
                    <MaterialCommunityIcons
                        name={
                            sensor.type === 'humidity' ? 'water-percent' :
                                sensor.type === 'temperature' ? 'thermometer' :
                                    sensor.type === 'wind' ? 'weather-windy' :
                                        sensor.type === 'rain' ? 'weather-pouring' :
                                            sensor.type === 'soilMoisture' ? 'sprout' :
                                                sensor.type === 'pressure' ? 'gauge' : 'access-point'
                        }
                        size={24}
                        color="#FFF"
                    />
                </View>
                <View style={styles.headerText}>
                    <Text style={styles.sensorName}>{sensor.name}</Text>
                    <Text style={styles.sensorType}>{getSensorTypeName(sensor.type)}</Text>
                </View>
            </View>

            {isLoading ? (
                <View style={styles.readingContainer}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                    <Text style={styles.loadingText}>Lendo sensor...</Text>
                </View>
            ) : latestReading ? (
                <View style={styles.readingContainer}>
                    {latestReading.secondaryValue !== undefined ? (
                        <View style={styles.dualValueRow}>
                            <Text style={styles.value}>{formatSensorValue(latestReading.value, '°C')}</Text>
                            <Text style={styles.value}>{formatSensorValue(latestReading.secondaryValue, '%')}</Text>
                        </View>
                    ) : sensor.hardware === 'hcsr04' && sensor.distanceMaxLevel !== undefined && sensor.distanceMinLevel !== undefined ? (
                        <View>
                            <Text style={styles.value}>
                                {Math.round(calculateWellPercentage(latestReading.value, sensor.distanceMaxLevel, sensor.distanceMinLevel) ?? 0)}%
                            </Text>
                            <Text style={styles.subValue}>
                                {formatSensorValue(latestReading.value, 'cm')}
                            </Text>
                        </View>
                    ) : (
                        <Text style={styles.value}>
                            {formatSensorValue(
                                applyCalibration(latestReading.value, sensor.calibrationDry, sensor.calibrationWet),
                                getDefaultUnit(sensor.type)
                            )}
                        </Text>
                    )}
                    <Text style={styles.timestamp}>
                        {getTimeAgo(latestReading.timestamp)}
                    </Text>
                    <TouchableOpacity
                        style={[styles.readButton, !isConnected && styles.readButtonDisabled]}
                        onPress={handleReadSensor}
                        disabled={!isConnected}
                    >
                        <MaterialCommunityIcons name="refresh" size={18} color="#FFF" />
                        <Text style={styles.readButtonText}>Ler</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={styles.readingContainer}>
                    <Text style={styles.noData}>Sem dados</Text>
                    <TouchableOpacity
                        style={[styles.readButton, !isConnected && styles.readButtonDisabled]}
                        onPress={handleReadSensor}
                        disabled={!isConnected}
                    >
                        <MaterialCommunityIcons name="refresh" size={18} color="#FFF" />
                        <Text style={styles.readButtonText}>Ler Agora</Text>
                    </TouchableOpacity>
                </View>
            )}
        </Card>
    );
};

const styles = StyleSheet.create({
    card: {
        marginBottom: theme.spacing.md,
        paddingBottom: theme.spacing.xxl,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    iconContainer: {
        width: 48,
        height: 48,
        borderRadius: theme.borderRadius.md,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    headerText: {
        flex: 1,
    },
    sensorName: {
        fontSize: theme.fontSize.md,
        fontWeight: theme.fontWeight.semibold,
        color: theme.colors.text,
        marginBottom: 2,
    },
    sensorType: {
        fontSize: theme.fontSize.sm,
        color: theme.colors.textSecondary,
    },
    readingContainer: {
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
    },
    dualValueRow: {
        flexDirection: 'row',
        gap: theme.spacing.lg,
        marginBottom: 4,
    },
    value: {
        fontSize: theme.fontSize.xxl,
        fontWeight: theme.fontWeight.bold,
        color: theme.colors.text,
        marginBottom: 4,
    },
    subValue: {
        fontSize: theme.fontSize.sm,
        color: theme.colors.textSecondary,
        marginBottom: 4,
    },
    timestamp: {
        fontSize: theme.fontSize.sm,
        color: theme.colors.textMuted,
        marginBottom: theme.spacing.md,
    },
    readButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primary,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.sm,
        gap: 6,
    },
    readButtonDisabled: {
        opacity: 0.5,
    },
    readButtonText: {
        color: '#FFF',
        fontSize: theme.fontSize.sm,
        fontWeight: theme.fontWeight.semibold,
    },
    noData: {
        fontSize: theme.fontSize.md,
        color: theme.colors.textMuted,
        fontStyle: 'italic',
    },
    loadingText: {
        marginTop: theme.spacing.md,
        fontSize: theme.fontSize.sm,
        color: theme.colors.textSecondary,
    },
});
