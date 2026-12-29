import mqtt, { MqttClient } from 'mqtt';
import { MQTTConfig } from '../types';

export class MQTTService {
    private client: MqttClient | null = null;
    private config: MQTTConfig | null = null;
    private messageHandlers: Map<string, (topic: string, message: string) => void> = new Map();
    private connectionStatusCallback: ((connected: boolean) => void) | null = null;
    private pending: { key: string; promise: Promise<void> } | null = null;

    /**
     * Connect to MQTT broker
     */
    connect(config: MQTTConfig, onConnectionChange?: (connected: boolean) => void): Promise<void> {
        // Reuse an attempt already in progress for the same broker instead of killing it
        const key = JSON.stringify(config);
        if (this.pending?.key === key) {
            return this.pending.promise;
        }

        const promise = new Promise<void>((resolve, reject) => {
            try {
                this.config = config;
                this.connectionStatusCallback = onConnectionChange || null;

                // Disconnect existing connection if any
                if (this.client) {
                    this.disconnect();
                }

                // Build broker URL - simple format. Enforce WebSockets for React Native
                let brokerUrl = config.brokerUrl;
                if (!brokerUrl.includes('://')) {
                    brokerUrl = `ws://${brokerUrl}`;
                } else if (brokerUrl.startsWith('mqtt://')) {
                    brokerUrl = brokerUrl.replace('mqtt://', 'ws://');
                } else if (brokerUrl.startsWith('mqtts://')) {
                    brokerUrl = brokerUrl.replace('mqtts://', 'wss://');
                }

                let cleanUrl = brokerUrl;
                let path = '';

                // Extract path if it exists (e.g. from ws://broker.emqx.io/mqtt)
                const pathIndex = cleanUrl.indexOf('/', cleanUrl.indexOf('://') + 3);
                if (pathIndex !== -1) {
                    path = cleanUrl.substring(pathIndex);
                    cleanUrl = cleanUrl.substring(0, pathIndex);
                }

                // Many public brokers require the /mqtt path for WebSockets array
                if (!path && (cleanUrl.includes('hivemq.com') || cleanUrl.includes('mosquitto.org') || cleanUrl.includes('emqx.io'))) {
                    path = '/mqtt';
                }

                const fullUrl = `${cleanUrl}:${config.port}${path}`;

                // Sufixo único por tentativa: evita travar esperando CONNACK se a sessão
                // anterior com o mesmo clientId ainda não foi liberada pelo broker (reconexão rápida)
                const options: mqtt.IClientOptions = {
                    clientId: `${config.clientId}_${Date.now().toString(36)}`,
                    clean: true,
                    reconnectPeriod: 0, // Disable auto-reconnect to prevent infinite loop
                    connectTimeout: 30000, // public brokers can take more than 10 s
                };

                if (config.username) {
                    options.username = config.username;
                }

                if (config.password) {
                    options.password = config.password;
                }

                console.log('Connecting to MQTT broker:', fullUrl);
                console.log('MQTT options:', { ...options, password: options.password ? '***' : undefined });
                const client = mqtt.connect(fullUrl, options);
                this.client = client;

                // Events from a replaced client must not affect the current one
                const isCurrent = () => this.client === client;
                const notify = (connected: boolean) => {
                    if (isCurrent()) {
                        this.connectionStatusCallback?.(connected);
                    }
                };

                const fail = (error: Error) => {
                    clearTimeout(timeoutId);
                    if (isCurrent()) {
                        this.disconnect();
                    }
                    reject(error);
                };

                // Timeout if connection doesn't succeed within 30 seconds
                const timeoutId = setTimeout(() => {
                    const errorMsg = 'MQTT connection timeout. Ensure your broker supports WebSockets on the specified port.';
                    console.warn(errorMsg);
                    fail(new Error(errorMsg));
                }, 30000);

                client.on('connect', () => {
                    clearTimeout(timeoutId);
                    console.log('MQTT connected successfully');
                    notify(true);
                    resolve();
                });

                client.on('error', (error) => {
                    console.warn('MQTT connection error:', error?.message ?? error);
                    notify(false);
                    fail(error);
                });

                client.on('close', () => {
                    console.log('MQTT connection closed');
                    notify(false);
                    // No effect if the promise was already resolved
                    clearTimeout(timeoutId);
                    reject(new Error('MQTT connection closed'));
                });

                client.on('offline', () => {
                    console.log('MQTT client offline');
                    notify(false);
                });

                client.on('reconnect', () => {
                    console.log('MQTT reconnecting...');
                });

                // Message handler
                client.on('message', (topic, payload) => {
                    const message = payload.toString();
                    console.log('MQTT message received:', topic, message);

                    // Call all registered handlers
                    this.messageHandlers.forEach((handler) => {
                        handler(topic, message);
                    });
                });
            } catch (error) {
                console.warn('Error connecting to MQTT:', error);
                reject(error);
            }
        });

        this.pending = { key, promise };
        const clearPending = () => {
            if (this.pending?.promise === promise) {
                this.pending = null;
            }
        };
        promise.then(clearPending, clearPending);
        return promise;
    }

    /**
     * Disconnect from MQTT broker
     */
    disconnect(): void {
        this.pending = null;
        if (this.client) {
            console.log('Disconnecting from MQTT broker');
            this.client.end(true);
            this.client = null;
            if (this.connectionStatusCallback) {
                this.connectionStatusCallback(false);
            }
        }
    }

    /**
     * Publish message to topic
     */
    publish(topic: string, message: string): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this.client || !this.client.connected) {
                reject(new Error('MQTT client not connected'));
                return;
            }

            this.client.publish(topic, message, { qos: 1 }, (error) => {
                if (error) {
                    console.warn('Error publishing message:', error);
                    reject(error);
                } else {
                    console.log('Message published:', topic, message);
                    resolve();
                }
            });
        });
    }

    /**
     * Subscribe to topic
     */
    subscribe(topic: string): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this.client || !this.client.connected) {
                reject(new Error('MQTT client not connected'));
                return;
            }

            this.client.subscribe(topic, { qos: 1 }, (error) => {
                if (error) {
                    console.warn('Error subscribing to topic:', error);
                    reject(error);
                } else {
                    console.log('Subscribed to topic:', topic);
                    resolve();
                }
            });
        });
    }

    /**
     * Unsubscribe from topic
     */
    unsubscribe(topic: string): Promise<void> {
        return new Promise((resolve, reject) => {
            if (!this.client || !this.client.connected) {
                reject(new Error('MQTT client not connected'));
                return;
            }

            this.client.unsubscribe(topic, (error) => {
                if (error) {
                    console.warn('Error unsubscribing from topic:', error);
                    reject(error);
                } else {
                    console.log('Unsubscribed from topic:', topic);
                    resolve();
                }
            });
        });
    }

    /**
     * Register message handler
     */
    onMessage(handlerId: string, handler: (topic: string, message: string) => void): void {
        this.messageHandlers.set(handlerId, handler);
    }

    /**
     * Unregister message handler
     */
    offMessage(handlerId: string): void {
        this.messageHandlers.delete(handlerId);
    }

    /**
     * Check if connected
     */
    isConnected(): boolean {
        return this.client !== null && this.client.connected;
    }

    /**
     * Get current config
     */
    getConfig(): MQTTConfig | null {
        return this.config;
    }
}

// Singleton instance
export const mqttService = new MQTTService();
