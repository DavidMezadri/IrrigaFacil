import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Switch, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Picker } from '@react-native-picker/picker';
import { useApp } from '../context/AppContext';
import { useMQTT } from '../context/MQTTContext';
import { Button } from '../components/Button';
import { theme } from '../styles/theme';
import { SensorRule } from '../types';

type Props = NativeStackScreenProps<any, 'RuleForm'>;

export const RuleFormScreen: React.FC<Props> = ({ navigation, route }) => {
    const { getSelectedFarm, getFarmSensors, getFarmPumps, getFarmSectors } = useApp();
    const { saveRule } = useMQTT();
    const existing = (route.params as { rule?: SensorRule } | undefined)?.rule;
    const farm = getSelectedFarm();

    const sensors = farm ? getFarmSensors(farm.id) : [];
    const targets = farm
        ? [
            ...getFarmPumps(farm.id).map((p) => ({ type: 'pump' as const, name: p.name, label: `Bomba: ${p.name}` })),
            ...getFarmSectors(farm.id).map((s) => ({ type: 'sector' as const, name: s.name, label: `Setor: ${s.name}` })),
        ]
        : [];

    const [sensor, setSensor] = useState(existing?.sensor ?? sensors[0]?.name ?? '');
    const [field, setField] = useState<SensorRule['field']>(existing?.field ?? 'value');
    const [op, setOp] = useState<SensorRule['op']>(existing?.op ?? 'below');
    const [value, setValue] = useState(existing ? String(existing.value) : '');
    const [targetKey, setTargetKey] = useState(
        existing ? `${existing.targetType}:${existing.target}` : targets[0] ? `${targets[0].type}:${targets[0].name}` : ''
    );
    const [interval, setIntervalText] = useState(String(existing?.interval ?? 30));
    const [enabled, setEnabled] = useState(existing?.enabled ?? true);

    const hardware = sensors.find((s) => s.name === sensor)?.hardware;
    const isDHT = hardware === 'dht11' || hardware === 'dht22';
    const unitHint = hardware === 'hcsr04'
        ? 'Distância em cm. Poço enchendo = distância diminuindo.'
        : isDHT
            ? 'Temperatura em °C ou umidade em %.'
            : 'Valor bruto do sensor (0 a 4095).';

    const handleSave = async () => {
        const target = targets.find((t) => `${t.type}:${t.name}` === targetKey);
        const limit = Number(value.replace(',', '.'));
        const seconds = Number(interval);

        if (!sensor || !target) {
            Alert.alert('Erro', 'Escolha o sensor e o equipamento.');
            return;
        }
        if (value.trim() === '' || Number.isNaN(limit)) {
            Alert.alert('Erro', 'Informe o valor limite.');
            return;
        }
        if (!Number.isInteger(seconds) || seconds < 10 || seconds > 3600) {
            Alert.alert('Erro', 'O intervalo vai de 10 a 3600 segundos.');
            return;
        }

        try {
            await saveRule(existing ? 'update' : 'create', {
                ruleId: existing?.ruleId ?? `r${Date.now().toString(36)}`,
                sensor,
                field: isDHT ? field : 'value',
                op,
                value: limit,
                target: target.name,
                targetType: target.type,
                interval: seconds,
                enabled,
            });
            navigation.goBack();
        } catch (e) {
            Alert.alert('Erro', `Falha ao enviar a condição: ${e}`);
        }
    };

    const picker = (selected: string, onChange: (v: string) => void, items: Array<{ label: string; value: string }>) => (
        <View style={styles.picker}>
            <Picker selectedValue={selected} onValueChange={(v) => onChange(String(v))} style={styles.pickerText} dropdownIconColor={theme.colors.text}>
                {items.map((i) => (
                    <Picker.Item key={i.value} label={i.label} value={i.value} />
                ))}
            </Picker>
        </View>
    );

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <Text style={styles.label}>Desligar</Text>
            {picker(targetKey, setTargetKey, targets.map((t) => ({ label: t.label, value: `${t.type}:${t.name}` })))}

            <Text style={styles.label}>Quando o sensor</Text>
            {picker(sensor, setSensor, sensors.map((s) => ({ label: `${s.name} (nó ${s.nodeId ?? 1})`, value: s.name })))}

            {isDHT && (
                <>
                    <Text style={styles.label}>Medida</Text>
                    {picker(field, (v) => setField(v as SensorRule['field']), [
                        { label: 'Temperatura', value: 'value' },
                        { label: 'Umidade', value: 'humidity' },
                    ])}
                </>
            )}

            <Text style={styles.label}>Ficar</Text>
            {picker(op, (v) => setOp(v as SensorRule['op']), [
                { label: 'Abaixo de', value: 'below' },
                { label: 'Acima de', value: 'above' },
            ])}
            <TextInput
                style={styles.input}
                value={value}
                onChangeText={setValue}
                keyboardType="numeric"
                placeholder="Valor limite"
                placeholderTextColor={theme.colors.textMuted}
            />
            <Text style={styles.hint}>{unitHint}</Text>

            <Text style={styles.label}>Ler a cada (segundos)</Text>
            <TextInput style={styles.input} value={interval} onChangeText={setIntervalText} keyboardType="number-pad" />

            <View style={styles.row}>
                <Text style={styles.label}>Ativa</Text>
                <Switch value={enabled} onValueChange={setEnabled} />
            </View>

            <Text style={styles.hint}>
                Desliga após 2 leituras seguidas na condição, ou 3 leituras sem resposta. Não religa sozinho.
                A condição começa a valer no próximo acionamento do equipamento.
            </Text>

            <Button title="Salvar" onPress={handleSave} />
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    content: { padding: theme.spacing.lg },
    label: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
    picker: { backgroundColor: theme.colors.backgroundLight, borderRadius: theme.borderRadius.md },
    pickerText: { color: theme.colors.text },
    input: {
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        color: theme.colors.text,
        marginTop: theme.spacing.xs,
    },
    hint: { fontSize: theme.fontSize.xs, color: theme.colors.textMuted, marginVertical: theme.spacing.sm },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.spacing.md },
});
